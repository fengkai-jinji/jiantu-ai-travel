import { chromium } from '../frames/tools/node_modules/playwright-core/index.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root='video/frames', server='http://127.0.0.1:5180'
export async function capture(id,action){
  const ctx = await chromium.launchPersistentContext(resolve(root,id,'profile'),{
    channel:'chrome', headless:true, viewport:{width:1920,height:1080},deviceScaleFactor:1,
    reducedMotion:'no-preference',locale:'zh-CN',args:['--mute-audio','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']
  })
  const p=ctx.pages()[0] || await ctx.newPage()
  const c=await ctx.newCDPSession(p)
  const loc=s=>p.locator(s).first()
  const click=s=>loc(s).click()
  const visible=s=>loc(s).waitFor({state:'visible',timeout:20000})
  const errors=[]
  let stage='', data=[], marks={}, start=0
  const now=()=>Date.now()/1000
  const mark=k=>{marks[k]=now()-start}
  const hold=ms=>p.evaluate(ms=>new Promise(done=>{
    const t=performance.now()
    function frame(){performance.now()-t>=ms?done():requestAnimationFrame(frame)}
    requestAnimationFrame(frame)
  }),ms)
  function report(msg){ console.error(stage,msg);errors.push([stage,msg]) }
  p.on('pageerror',e=>report(e.message))
  p.on('response',r=>{ if(r.status()>=400)report(r.status()+' '+new URL(r.url()).pathname) })
  c.on('Page.screencastFrame',e=>{
    c.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(err=>report(err.message))
    if(!stage)return
    const t=(e.metadata.timestamp||now())-start
    if(data.length && t-data.at(-1)<.021)return
    writeFileSync(root+'/'+stage+'/'+String(data.length).padStart(6,'0')+'.jpg',Buffer.from(e.data,'base64'))
    data.push(t)
  })
  async function begin(id){
    mkdirSync(root+'/'+id,{recursive:true})
    stage=id;data=[];marks={};start=now()
    await c.send('Page.startScreencast',{format:'jpeg',quality:94,maxWidth:1920,maxHeight:1080,everyNthFrame:1})
    await hold(220)
  }
  async function end(){
    await c.send('Page.stopScreencast')
    const duration=now()-start
    if(!data.length)throw Error('没有视频帧 '+stage)
    writeFileSync(root+'/'+stage+'/take.json',JSON.stringify({duration,data,marks,errors}))
    console.log(stage, data.length, duration.toFixed(2),Object.fromEntries(Object.entries(marks).map(([k,v])=>[k,v.toFixed(2)])))
    stage=''
  }
  async function move(dest,ms) {
    await p.evaluate(([dest,ms])=>new Promise(done=>{
      const y=typeof dest==='string'? document.querySelector(dest).getBoundingClientRect().top+scrollY-103 : dest
      const sy=scrollY,t=performance.now()
      const tick=()=>{
        const u=Math.min(1,(performance.now()-t)/ms), pos=sy+(y-sy)*(u*u*(3-2*u))
        if(window.__jtLenis)window.__jtLenis.scrollTo(pos,{immediate:true})
        else window.scrollTo({top:pos,behavior:'instant'})
        if(u<1)requestAnimationFrame(tick);else done()
      }
      requestAnimationFrame(tick)
    }),[dest,ms])
  }
  async function go(id){
    mark('transition')
    await p.evaluate(id=>document.querySelector('#mainNav [data-goto="'+id+'"]').click(),id)
    await p.waitForFunction(id=>document.querySelector('#page-'+id).classList.contains('active')&&!window.pageTransitioning,id)
    mark('arrive')
  }
  
  async function load(){
    await p.goto(server+'/v3.html',{waitUntil:'domcontentloaded'})
    await p.waitForFunction(()=>window.gsap && window.__jtLenis && document.querySelector('#heroStage>canvas')?.width>10)
    await p.evaluate(async()=>{ await document.fonts.ready; if(document.querySelector('#voiceToggle').checked)document.querySelector('#voiceToggle').click() })
    await move(0,100)
    await hold(1600)
  }
  try{
    await load()
    await begin(id)
    await action({p,click,visible,loc,hold,mark,move,go})
    await end()
  }catch(err){
    console.error(id,err.message)
    await p.screenshot({path:root+'/'+id+'/failed.jpg'})
    if(stage&&data.length)await end()
    throw err
  }finally{await ctx.close()}
}

