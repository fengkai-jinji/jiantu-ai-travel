import { readFileSync,writeFileSync,mkdirSync } from 'node:fs'
import { spawn,spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { chromium } from './frames/tools/node_modules/playwright-core/index.mjs'
const require=createRequire(import.meta.url)
const ff=require('./frames/tools/node_modules/@ffmpeg-installer/ffmpeg').path
const probe=require('./frames/tools/node_modules/@ffprobe-installer/ffprobe').path
const preview=process.argv.includes('--preview')
const shots=JSON.parse(readFileSync('video/shots.json')).slice(0,preview?3:undefined)
const root='video/frames', out='video/out',fps=30
mkdirSync(out,{recursive:true})
const name=preview?'preview-30s':'jiantu-promo-1080p'
async function subtitles(){
  const ctx=await chromium.launchPersistentContext(resolve(root,'type-profile'),{
    channel:'chrome',headless:true,viewport:{width:1920,height:1080},deviceScaleFactor:1
  })
  try{
    const page=ctx.pages()[0]
    for(const {id,caption} of shots){
      if(!caption)continue
      const [,,no,label,line]=caption
      await page.setContent('<style>body{margin:0;color:#fffdf4;font-family:"Noto Serif SC",SimSun,serif}'+
        'aside{position:absolute;inset:0;background:radial-gradient(ellipse 1220px 440px at 8% 103%,rgba(6,36,29,.99) 12%,rgba(6,36,29,.83) 46%,rgba(6,36,29,.29) 75%,transparent 99%)}'+
        'div{position:absolute;left:102px;bottom:71px;text-shadow:0 1px 8px #082b2690}'+
        'p{margin:0 0 12px 3px;color:#ffe8ac;font:500 25px/1.3 "Microsoft YaHei",sans-serif;letter-spacing:4px;display:flex;align-items:center}'+
        'i{height:2px;width:62px;background:#ebc16e;position:relative;margin-right:22px}i:after{content:"";position:absolute;right:-3px;top:-4px;width:10px;height:10px;border-radius:50%;background:#ffd583}'+
        'b{font-size:49px;line-height:1.32;letter-spacing:1.5px;font-weight:600}</style><aside></aside><div><p><i></i>'+[no,label].filter(Boolean).join('　')+'</p><b>'+line+'</b></div>')
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:root+'/'+id+'-type.png',omitBackground:true})
    }
  }finally{await ctx.close()}
}
function run(bin,args){
  const r=spawnSync(bin,args,{encoding:'utf8'})
  if(r.status!==0)throw Error(r.error||r.stderr)
  return r.stdout
}
// 把动作标记映射到成片时刻，接口等待时长可变。转场保留原速。
function timeline(shot){
  if(!shot.edit)return n=>n
  const {data,marks,duration,errors}=JSON.parse(readFileSync(root+'/'+shot.id+'/take.json'))
  if(errors.length)throw Error(JSON.stringify(errors))
  marks.end=duration
  function time(v){
    if(typeof v==='number')return v
    const [,k,d]=v.match(/^([a-zA-Z]+)([+-][0-9.]+)?$/)
    if(marks[k]===undefined)throw Error(shot.id+' 缺少 '+k)
    return marks[k]+Number(d||0)
  }
  const edit=shot.edit.map(([t,s])=>[t,time(s)])
  let i=0,j=1
  return n=>{
    let t=n/fps
    while(j<edit.length-1&&t>=edit[j][0])j++
    const [a,u]=edit[j-1],[b,v]=edit[j]
    const target=u+(v-u)*(t-a)/(b-a)
    // 静止时 Chrome 不发帧，沿用已显示的画面，不能提前显示下一次响应。
    while(i+1<data.length&&data[i+1]<=target)i++
    return i
  }
}
// 在实录的每一帧做亚像素取景，余弦缓动避免整数裁切抖动。
function camera(keys){
  if(!keys)return 'null'
  function side(axis,max){
    const val=k=>k[axis]+(max?k[3]*(axis===1?1:9/16):0)
    let f=String(val(keys[0]))
    keys.slice(1).forEach((k,i)=>{
      const diff=val(k)-val(keys[i])
      if(diff)f+='+'+diff/2+'*(1-cos(PI*clip((in-'+Math.round(keys[i][0]*fps)+')/'+Math.round((k[0]-keys[i][0])*fps)+',0,1)))'
    })
    return "'"+f+"'"
  }
  const L=side(1,false),R=side(1,true),T=side(2,false),B=side(2,true)
  return 'perspective=x0='+L+':y0='+T+':x1='+R+':y1='+T+':x2='+L+':y2='+B+':x3='+R+':y3='+B+':eval=frame:interpolation='+(preview?'linear':'cubic')
}
async function encode(s){
  const frame=timeline(s)
  const count=s.seconds*fps
  const args=['-y','-nostdin','-loglevel','error','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0']
  let filter='[0:v]format=yuv420p,'+camera(s.camera)+'[screen]'
  if(s.caption&&!preview){
    const [from,to]=s.caption
    args.push('-framerate','30','-i',root+'/'+s.id+'-type.png')
    filter+=";[1:v]format=rgba,crop=1420:464:0:616,loop=loop=-1:size=1:start=0,setpts=N/(30*TB),fade=in:st="+from+":d=0.38:alpha=1,fade=out:st="+(to-.34)+":d=0.34:alpha=1[type]"+
      ";[screen][type]overlay=0:'616+24*pow(1-clip((t-"+from+")/0.48,0,1),3)':shortest=1[final]"
  }
  args.push('-filter_complex',filter,'-map',s.caption&&!preview?'[final]':'[screen]','-frames:v',String(count),'-an','-c:v','libx264','-threads','8','-preset',preview?'veryfast':'slow','-crf',preview?'22':'20','-r','30','-pix_fmt','yuv420p',root+'/'+s.id+'.mp4')
  const video=spawn(ff,args,{stdio:['pipe','ignore','inherit']})
  const exit=once(video,'close')
  let prev=-1,buf
  for(let n=0;n<count;n++){
    const idx=frame(n)
    if(idx!==prev)buf=readFileSync(root+'/'+s.id+'/'+String(idx).padStart(6,'0')+'.jpg')
    prev=idx
    if(!video.stdin.write(buf))await once(video.stdin,'drain')
  }
  video.stdin.end()
  const [status]=await exit
  if(status!==0)throw Error('编码失败 '+s.id+' '+status)
  console.log(s.id,count)
}
if(!preview)await subtitles()
for(const s of shots)await encode(s)
writeFileSync(root+'/playlist.txt',shots.map(s=>"file '"+s.id+".mp4'").join('\n'))
const movie=out+'/'+name+'.mp4'
run(ff,['-y','-loglevel','error','-f','concat','-safe','0','-i',root+'/playlist.txt','-c','copy','-movflags','+faststart',movie])
const info=JSON.parse(run(probe,['-v','error','-show_entries','stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_frames,duration','-of','json',movie])).streams[0]
console.log(info)
const len=shots.reduce((a,b)=>a+b.seconds,0)
if(info.nb_frames!=len*fps||info.width!==1920||info.height!==1080||info.r_frame_rate!=='30/1'||info.pix_fmt!=='yuv420p'||info.codec_name!=='h264')throw Error('视频参数异常')
run(ff,['-loglevel','error','-y','-i',movie,'-vf',"select='eq(mod(n,150),75)',scale=448:252,tile=3x"+Math.ceil(len/15)+':padding=4:margin=4:color=0x16372f','-frames:v','1','-q:v','2',out+'/'+(preview?'preview':'contact-sheet')+'.jpg'])
