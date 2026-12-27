import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {createCanvas,loadImage,GlobalFonts}=require('../frames/tools/node_modules/@napi-rs/canvas')
GlobalFonts.registerFromPath('public/visuals/Fraunces-Italic-Variable.ttf','Jiantu')
const serif='"Noto Serif SC","SimSun"',sans='"Microsoft YaHei"',en='Jiantu'
const jade='#123f33',white='#fffdf3',honey='#efbd68'
const clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>(1-Math.cos(Math.PI*clamp(x)))/2
const mix=(a,b,k)=>a+(b-a)*k
const stages=['首页','出行','街面','室内','问答','总结']
const out=createCanvas(1920,1080)
const c=out.getContext('2d')
const media={}, imgs=new Map()
function text(s,x,y,size,col,f=sans,weight=400,align='left',max=1800){
  c.font=Math.round(weight/100)*100+' '+size+'px '+f;c.textAlign=align;c.textBaseline='middle'
  c.fillStyle=col;c.fillText(s,x,y,max)
}
function dot(x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
}
function rule(x,y,l,h,col){
  c.fillStyle=col;c.fillRect(x,y,l,h)
}
function backdrop(light){
  const b=createCanvas(1920,1080),ctx=b.getContext('2d')
  let g=ctx.createLinearGradient(0,0,1640,1270)
  g.addColorStop(0,light?'#faf9f2':'#164b3e')
  g.addColorStop(.72,light?'#f4f0df':'#092f28')
  g.addColorStop(1,light?'#e5eedf':'#164433')
  ctx.fillStyle=g;ctx.fillRect(0,0,1920,1080)
  ctx.lineWidth=1.4;ctx.strokeStyle=light?'#335b4312':'#c1e4c525'
  for(let i=0;i<43;i++){
    ctx.beginPath()
    ctx.moveTo(980+28*i,1160)
    ctx.bezierCurveTo(1560+i*21,800,1160+i*11,210,2110,330-i*15)
    ctx.stroke()
    ctx.beginPath();ctx.moveTo(-100,370+i*15)
    ctx.bezierCurveTo(140-i*2,640+i*7,-110+i*4,850+i*15,720-i*12,1190)
    ctx.stroke()
  }
  return b
}
const paper=backdrop(true),pine=backdrop(false)
function header(ch,pct,light){
  const ink=light?jade:white,faint=light?'#4e715f':'#b6d1c1', accent=light?'#ab5b16':honey
  c.beginPath();c.moveTo(87,50);c.bezierCurveTo(94,24,111,57,122,26);c.lineWidth=4;c.strokeStyle=ink;c.stroke()
  dot(87,50,5,ink);dot(122,26,5,accent)
  text('见途',143,37,32,ink,serif,700);text('Jiantu',220,39,30,ink,en)
  rule(333,25,1.3,30,faint)
  text(String(ch.num).padStart(2,'0')+'   '+ch.heading,360,40,25,ink,sans,600)
  for(let j=0;j<6;j++){
    const x=1205+j*109, selected=j+1===ch.num
    text(stages[j],x,39,22,selected?ink:faint,sans,selected?700:400)
    if(selected){rule(x-20,59,83,3,light?'#d0c8ae':'#6d8479');rule(x-20,59,83*pct,3,accent)}
  }
}
async function frame(id,t){
  let meta=media[id]
  if(!meta){
    if(id==='intro'||id==='outro') meta={data:Array.from({length:id==='intro'?120:150},(_,i)=>i/30)}
    else meta=JSON.parse(readFileSync('video/frames/'+id+'/take.json'))
    media[id]=meta
  }
  let a=0,b=meta.data.length
  while(a+1<b){let m=(a+b)>>1;if(meta.data[m]<=t)a=m;else b=m}
  const path='video/frames/'+id+'/'+String(a).padStart(6,'0')+'.jpg'
  if(!imgs.has(path)){
    if(imgs.size>=6)imgs.delete(imgs.keys().next().value)
    imgs.set(path,await loadImage(readFileSync(path)))
  }
  return imgs.get(path)
}
function viewport(img,rect,target,r=15){
  const [x,y,w,h]=target, sw=rect[2],sh=sw*h/w
  const sx=Math.max(0,Math.min(1920-sw,rect[0])), sy=Math.max(0,Math.min(1080-sh,rect[1]))
  c.save()
  if(r){c.beginPath();c.roundRect(x,y,w,h,r);c.clip()}
  c.drawImage(img,sx,sy,sw,sh,x,y,w,h)
  c.restore()
  return ([px,py])=>[x+(px-sx)*w/sw,y+(py-sy)*h/sh]
}
function ring([x,y],t){
  if(t<0||t>1||x<155||x>1765||y<98||y>974)return
  c.save()
  c.globalAlpha=Math.sin(t*Math.PI)**.55
  c.beginPath();c.arc(x,y,14+t*40,0,Math.PI*2);c.strokeStyle='#a4510b';c.lineWidth=4;c.stroke()
  c.strokeStyle='#ffe59d';c.lineWidth=2;c.stroke();c.restore()
}
function sideTitle(s,ch,dt){
  const k=ease(dt/.54)
  c.save();c.globalAlpha=.42+.58*k;c.translate(0,23*(1-k))
  const label=s.key?'页面转场    /    '+String(s.key).padStart(2,'0')+'   —   05':ch.sub
  text(label,102,308,29,'#526e5b',sans,500)
  const rows=s.title.split('\n')
  rows.forEach((line,j)=>text(line,98,463+(j-(rows.length-1)/2)*116,94,jade,serif,710,'left',585))
  const y=rows.length>1?624:584
  rule(105,y,510,1.4,'#bdc7b4');const x=ease(dt/1.25)*202
  rule(105,y-1,x,3,jade);dot(105+x,y,7,'#be741d')
  text(s.note,102,y+74,s.key?43:33,jade,s.key?serif:sans,s.key?600:400,'left',603)
  c.restore()
}
const moves=[
 ['travel',.23,1.7,'展开地图'],['env',.23,1.92,'光圈开合'],
 ['indoor',.23,1.6,'推门入室'],['qa',.23,1.88,'翻开一页'],['back',4.55,1.51,'路线点亮']
]
const peaks=[1.09,1.72,.739,1.16,5.283]
async function sequence(t){
  text('五个页面，五种转场',960,243,82,white,serif,650,'center')
  const x=150+1620*ease(t*.98)
  rule(150,677,1620,2,'#608373');rule(150,676,x-150,4,honey)
  for(let i=0;i<5;i++){
    const [id,a,d,title]=moves[i]
    const u=clamp((t-.055*i)/.71)
    const src=await frame(id,mix(a+d*.12,peaks[i],ease(u)))
    const left=63+i*362
    const off=(1-ease((t-.035*i)*5))*72
    viewport(src,[0,0,1920],[left,402+off,344,193.5],10)
    dot(left+172,677,9,x>left+172?honey:'#89ae92')
    text(title,left+172,757,34,white,serif,600,'center')
  }
}
export async function draw(ch,seg,n,caption){
  const s=seg.shot, dt=n/30,t=n/Math.max(1,seg.count-1), pct=(seg.at+n)/ch.frames
  c.globalAlpha=1
  if(s.montage){
    c.drawImage(pine,0,0);header(ch,pct,false);await sequence(t)
  }else{
    let time=mix(s.a,s.b,t)
    if(s.key){
      const hero=peaks[s.key-1]
      time=t<.63?mix(s.a,hero,1-(1-t/.63)**1.45):mix(hero,s.b,((t-.63)/.37)**1.55)
    }
    const img=await frame(s.id,time)
    const rect=s.start.map((x,i)=>mix(x,s.stop[i],ease(t)))
    if(s.brand||s.native){
      c.drawImage(img,0,0,1920,1080)
    }else if(s.title){
      c.drawImage(paper,0,0);header(ch,pct,true)
      const h=s.key||s.id==='tripplus'&&s.a<20?618.75:780
      const w=1100,y=532-h/2+25*(1-ease(dt/.62))
      c.save();c.shadowColor='#12372c34';c.shadowBlur=28;c.shadowOffsetY=15
      c.fillStyle=white;c.beginPath();c.roundRect(750,y,w,h,21);c.fill();c.restore()
      viewport(img,rect,[750,y,w,h],21)
      sideTitle(s,ch,dt)
    }else{
      c.drawImage(pine,0,0);header(ch,pct,false)
      const convert=viewport(img,rect,[152,81,1616,909],12)
      if(s.point)ring(convert(s.point), (t-.24)*2.26)
    }
  }
  if(caption){
    const ink=s.title||s.brand?jade:white
    text(caption,960,1033,39,ink,sans,550,'center',1690)
  }
  return out
}
