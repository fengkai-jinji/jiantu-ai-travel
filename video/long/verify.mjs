import {spawnSync} from 'node:child_process'
import {readdirSync,statSync,readFileSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const ff=require('../frames/tools/node_modules/@ffmpeg-installer/ffmpeg').path
const probe=require('../frames/tools/node_modules/@ffprobe-installer/ffprobe').path
const dir='video/out/分章讲解/'
function run(exe,args){
  const r=spawnSync(exe,args,{encoding:'utf8'})
  if(r.status!==0)throw Error(r.error||r.stderr)
  return r.stdout+r.stderr
}
let rows=[],sum=0
const clips=readdirSync(dir).filter(f=>f.endsWith('.mp4')).sort()
if(clips.length!==7)throw Error('应包含六章与一条合片')
for(const file of clips){
  const full=file.startsWith('见途')
  const m=JSON.parse(run(probe,['-loglevel','error','-show_entries','stream=codec_type,codec_name,r_frame_rate,width,height,pix_fmt,nb_frames,duration,sample_rate:chapter=start_time,end_time:chapter_tags=title','-of','json',dir+file]))
  const v=m.streams.find(s=>s.codec_type==='video')
  const a=m.streams.find(s=>s.codec_type==='audio')
  if(v.width!==1920||v.height!==1080||v.r_frame_rate!=='30/1'||v.pix_fmt!=='yuv420p'||v.codec_name!=='h264'||a?.codec_name!=='aac'||a.sample_rate!=48000||Math.abs(v.duration-a.duration)>.09)throw Error('规格错误 '+JSON.stringify(m))
  if(full){
    if(+v.nb_frames!==sum||v.duration<300||v.duration>360||m.chapters.length!==6)throw Error('合片帧数、时长或章节不符')
    m.chapters.forEach((pt,i)=>{if(Math.abs(+pt.start_time-rows.slice(0,i).reduce((x,r)=>x+r.frames/30,0))>.01)throw Error(pt.tags.title)})
  }else sum+=Number(v.nb_frames)
  const decode=run(ff,['-hide_banner','-nostats','-xerror','-i',dir+file,'-vf','scale=384:216,blackdetect=d=0.3:pic_th=0.997:pix_th=0.022,negate,blackdetect=d=0.3:pic_th=0.997:pix_th=0.022','-af','silencedetect=noise=-53dB:d=3','-f','null','-'])
  if(!decode.includes('frame=')||/black_start|invalid data|corrupt/i.test(decode))throw Error(file+' 存在异常画面')
  const row={file,frames:Number(v.nb_frames),seconds:Number(v.duration),soundSeconds:Number(a.duration),bytes:statSync(dir+file).size,silences:decode.split('\n').filter(s=>s.includes('silence_start')),chapters:m.chapters}
  rows.push(row)
  console.log(file,row.frames,row.seconds,row.soundSeconds,row.silences)
}
const subs=readFileSync(dir+'见途Jiantu-网页完整讲解.srt','utf8').trim().split(/\n\n/)
if(subs.length!==66)throw Error('字幕条数不符')
writeFileSync('video/out/logs/分章讲解校验.json',JSON.stringify(rows,null,2))
