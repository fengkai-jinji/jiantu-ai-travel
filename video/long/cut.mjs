import {chapters} from './story.mjs'
import {draw} from './design.mjs'
import {readFileSync as read, writeFileSync as write, mkdirSync as mkdir} from 'node:fs'
import {once} from 'node:events'
import {spawn,spawnSync} from 'node:child_process'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const ff=require('../frames/tools/node_modules/@ffmpeg-installer/ffmpeg').path
const cache='video/frames/long',dir='video/out/分章讲解',final='见途Jiantu-网页完整讲解'
mkdir(cache,{recursive:true});mkdir(dir,{recursive:true})
const txt=read('video/long/旁白.txt','utf8').trim().split(/\r?\n\s*\r?\n/)
const pad=x=>String(x).padStart(2,'0')
const clock=n=>[Math.floor(n/108000),Math.floor(n/1800)%60,Math.floor(n/30)%60].map(pad).join(':')
const srt=n=>clock(n)+','+String(Math.round(n%30*1000/30)).padStart(3,'0')
function run(args){
  const res=spawnSync(ff,['-loglevel','error','-y',...args],{encoding:'utf8'})
  if(res.status!==0)throw Error(res.error||res.stderr)
}
let line=0,total=0,allSubs=[],meta=';FFMETADATA1\ntitle=见途 Jiantu · 一趟出行，五个页面\nartist=菁核团队\n'
for(const [i,ch] of chapters.entries()){
  ch.num=i+1;ch.name=pad(i+1)+'-'+ch.heading;ch.at=total;ch.frames=0;ch.plan=[]
  const words=txt[i].trim().split(/\r?\n/)
  if(words.length!==ch.shots.length)throw Error(ch.heading+' 镜头行数不匹配')
  function add(shot,count,caption=''){
    ch.plan.push({at:ch.frames,shot,count,caption,line})
    ch.frames+=count
  }
  if(ch.entry)add(ch.entry,Math.round(ch.entry.sec*30))
  const wav=[]
  for(const [j,phrase] of words.entries()){
    ++line
    const pcm=read('video/frames/voice/'+String(line).padStart(3,'0')+'.wav')
    if(pcm.readUInt32LE(24)!==24000||pcm.readUInt16LE(22)!==1||pcm.toString('ascii',36,40)!=='data')throw Error('音频格式 '+line)
    const frames=Math.max(Math.ceil((pcm.length-44)/1600)+6,line===66?150:0)
    const caption=phrase.replace(/。$/,'').replace('七百一十一米','711 米')
    const at=ch.frames
    const shots=[].concat(ch.shots[j])
    const split=Math.floor(frames*(line===13?.42:.5))
    shots.forEach((shot,k)=>add(shot,shots.length===1?frames:k?frames-split:split,caption))
    const until=at+frames-(line===66?21:2)
    wav.push([at+2,pcm.subarray(44)])
    allSubs.push(line+'\n'+srt(total+at)+' --> '+srt(total+until)+'\n'+phrase)
    if(process.env.LIST)console.log(line,clock(ch.at+at),phrase)
  }
  const sound=Buffer.alloc(ch.frames*1600)
  for(const [at,s] of wav)s.copy(sound,at*1600)
  write(cache+'/'+ch.num+'.pcm',sound)
  total+=ch.frames
  meta+='[CHAPTER]\nTIMEBASE=1/30\nSTART='+ch.at+'\nEND='+total+'\ntitle='+ch.name+'\n'
}
if(total<300*30||total>360*30)throw Error('时长超出范围 '+total/30)
const idx=chapters.map(c=>clock(c.at)+'   '+c.name+'   '+c.sub)
console.log(idx.join('\n'),'\n总长',total/30,total)
write(cache+'/chapters.txt',meta)
write(dir+'/分章目录.txt',idx.join('\r\n')+'\r\n')
write(dir+'/'+final+'.srt',allSubs.join('\n\n')+'\n')
function caption(seg,k){return seg.shot.id==='outro'&&k>124?'':seg.caption}
async function sheet(ch){
  for(const s of ch.plan){
    const k=Math.round(s.count*.63)
    const canvas=await draw(ch,s,k,caption(s,k))
    write(cache+'/'+ch.num+'-'+String(s.at).padStart(5,'0')+'.jpg',canvas.encodeSync('jpeg',91))
  }
}
async function encode(ch){
  const dest=cache+'/'+ch.num
  const enc=spawn(ff,['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','1920x1080','-framerate','30','-i','pipe:0','-an','-vf','format=yuv420p,setsar=1','-c:v','libx264','-preset','veryfast','-threads','7','-crf','17','-g','60','-pix_fmt','yuv420p',dest+'.mp4'],{stdio:['pipe','ignore','inherit']})
  const done=once(enc,'close'),start=Date.now()
  for(const s of ch.plan){
    for(let n=0;n<s.count;n++){
      const canvas=await draw(ch,s,n,caption(s,n))
      if(!enc.stdin.write(Buffer.from(canvas.data())))await once(enc.stdin,'drain')
      if(n%100===0&&global.gc)global.gc()
    }
  }
  enc.stdin.end()
  const [code]=await done
  if(code!==0)throw Error('编码失败 '+ch.heading)
  mux(dest+'.mp4',dest+'.pcm',dir+'/'+ch.name+'.mp4')
  console.log(ch.name,ch.frames,'完成于',Math.round((Date.now()-start)/1000),'秒')
}
function mux(footage,audio,file,whole=false){
  const input=whole?['-f','concat','-safe','0','-i',footage]:['-i',footage]
  const tags=whole?['-i',cache+'/chapters.txt','-map_metadata','2','-map_chapters','2']:[]
  run([...input,'-f','s16le','-ar','24000','-ac','1','-i',audio,...tags,'-map','0:v:0','-map','1:a:0','-c:v','copy','-af','highpass=f=65,loudnorm=I=-16:TP=-2:LRA=7','-ar','48000','-c:a','aac','-b:a','128k','-metadata:s:a:0','language=zho','-movflags','+faststart',file])
}
function finish(){
  write(cache+'/list.txt',chapters.map(c=>"file '"+c.num+".mp4'").join('\n'))
  write(cache+'/all.pcm',Buffer.concat(chapters.map(c=>read(cache+'/'+c.num+'.pcm'))))
  mux(cache+'/list.txt',cache+'/all.pcm',dir+'/'+final+'.mp4',true)
}
async function storyboard(){
  const {createCanvas,loadImage}=require('../frames/tools/node_modules/@napi-rs/canvas')
  const page=createCanvas(2160,2136),ctx=page.getContext('2d')
  ctx.fillStyle='#faf8ee';ctx.fillRect(0,0,page.width,page.height)
  function label(str,x,y,size,color='#123f33'){
    ctx.fillStyle=color;ctx.font=size+'px "Microsoft YaHei"';ctx.fillText(str,x,y)
  }
  label('见途  Jiantu    /    一趟出行，五个页面',48,75,44)
  label('菁核团队      05:47     ·     1920 × 1080',1640,75,26)
  const points=[
    [5,17,26,34,40],[49.8,54.92,56.82,61.07,63.4],[85,99,116,130,147],
    [161,175,184,193,204],[217,224,230,235,243],[262,273,282,301,311],[319,325,333,339,345]
  ]
  const select=points.flat().map(s=>'eq(n,'+Math.round(s*30)+')').join('+')
  run(['-i',dir+'/'+final+'.mp4','-vf',"select='"+select+"',scale=400:225:flags=lanczos,tile=5x7",'-frames:v','1',cache+'/grid.png'])
  const grid=await loadImage(cache+'/grid.png')
  const rows=idx.slice()
  rows.splice(1,0,'00:00:41   首页转场     展开地图、光圈开合、推门入室、翻开一页、路线点亮')
  rows.forEach((row,i)=>{
    const y=108+286*i
    label(row.slice(3,8),48,y+33,26,'#997034')
    label(row.slice(11).replace('-', '    '),155,y+33,27)
    for(let j=0;j<5;++j)ctx.drawImage(grid,j*400,i*225,400,225,48+j*416,y+49,400,225)
  })
  write(dir+'/全片分镜.jpg',page.toBuffer('image/jpeg',95))
}
const [op='all',nums='123456']=process.argv.slice(2)
for(const ch of chapters){
  if(!nums.includes(ch.num))continue
  if(op==='proof')await sheet(ch)
  if(op==='all'||op==='encode')await encode(ch)
}
if(op==='all'||op==='finish')finish()
if(['all','finish','board'].includes(op))await storyboard()
