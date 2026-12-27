import { chromium } from './frames/tools/node_modules/playwright-core/index.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderBrand } from './brand.mjs'

const root = 'video/frames', server = 'http://127.0.0.1:5180'
const preview = process.argv.includes('--preview')
const only = process.argv.find(a => a.startsWith('--only='))?.split('=')[1]?.split(',')
for (const api of ['trip-api','outdoor-api','api']) {
  const res = await fetch(server+'/'+api+'/status')
  if (!res.ok) throw Error(api+' '+res.status)
  if (api==='trip-api') {
    const {configured,kbConfigured} = await res.json()
    console.log('地图、知识库配置',configured,kbConfigured)
  }
}
const ctx = await chromium.launchPersistentContext(resolve(root,'profile'),{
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
  writeFileSync(root+'/'+stage+'/'+String(data.length).padStart(6,'0')+'.jpg',Buffer.from(e.data,'base64'))
  data.push(t)
})
async function begin(id){
  mkdirSync(root+'/'+id,{recursive:true})
  stage=id;data=[];marks={};start=now()
  await c.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1920,maxHeight:1080,everyNthFrame:1})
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
async function home(){
  await hold(1450)
  mark('push')
  await move(1310,6500)
  await p.waitForFunction(()=>window.__jtPinP>.95&&getComputedStyle(document.querySelector('#heroStage>canvas')).visibility==='visible')
  mark('city')
  await hold(1450)
  await move('#indexSheet .section',1550)
  mark('index')
  await hold(2000)
}
async function travel(){
  await go('travel')
  await hold(950)
  for (const [id,word] of [['from','三江学院'],['to','南京南站']]){
    const input='#'+id+'Input'
    await click(input)
    await loc(input).pressSequentially(word,{delay:155})
    await visible('#'+id+'Cands .cand-item')
    mark(id)
    await hold(490)
    console.log(id,(await loc('#'+id+'Cands .cand-item').textContent()).slice(0,70))
    await click('#'+id+'Cands .cand-item')
    await visible('#'+id+'Chip.show')
    await hold(380)
  }
  mark('submit')
  await click('#routeForm button[type=submit]')
  await visible('#travelResult:not([hidden]) #planList .plan-card.selected')
  mark('results')
  await move('#planList',1050)
  mark('detail')
  await hold(2700)
  const other='#planList .plan-card:not(.selected)'
  await visible(other)
  await loc(other).evaluate(b=>b.click())
  mark('switch')
  await hold(850)
  await move('#planList',630)
  await hold(2600)
}
async function load(){
  await p.goto(server+'/v3.html',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.gsap && window.__jtLenis && document.querySelector('#heroStage>canvas')?.width>10)
  await p.evaluate(async()=>{ await document.fonts.ready; if(document.querySelector('#voiceToggle').checked)document.querySelector('#voiceToggle').click() })
  await move(0,100)
  await hold(1600)
}
async function vision(id){
  const indoor=id==='indoor', sel='#page-'+id+' '
  await go(id)
  await visible(sel+'.lv-space[data-ready=true] canvas')
  await hold(1100)
  await move(sel+'.lv-controls',1030)
  mark('stage')
  await hold(970)
  if(indoor)await click(sel+'.lv-targets [data-target="chair"]')
  else await click(sel+'.lv-space-views [data-view="1"]')
  await hold(1160)
  await click(sel+'.lv-space-views [data-view="2"]')
  mark('focus')
  await hold(2050)
  mark('upload')
  await loc(sel+'.lv-controls input[type=file]').setInputFiles(indoor?'public/photos/home-indoor.jpg':'便携推理包/demo/pick_media/puddle_near.jpg')
  await visible(sel+'.live-vision[data-state="result"] .lv-overlay .lv-box')
  await visible(sel+'.lv-results li')
  await loc(sel+'img.lv-media').evaluate(im=>im.decode())
  const title=await loc(sel+'.lv-panel h2').textContent()
  console.log(id,title,await loc(sel+'.lv-results li').textContent())
  if(!title.includes(indoor?'椅子':'水坑'))throw Error('实际检出与分镜不符 '+title)
  mark('detected')
  await hold(1200)
  await move(sel+'.lv-grid',890)
  mark('summary')
  await hold(3550)
}
async function qa(){
  await go('qa')
  await hold(1250)
  await click('#topicList [data-topic="陪同出行"]')
  await hold(1120)
  await click('#topicList [data-topic="设施与公共交通"]')
  await hold(1560)
  mark('ask')
  console.log(await loc('#qaInput').inputValue())
  await click('#qaForm button[type=submit]')
  await loc('#qaSources .source-card').waitFor({state:'visible',timeout:38000})
  const title=await loc('#qaAnswer h3').textContent()
  console.log(title,await loc('#qaSources h2').textContent())
  if(title!=='基于资料的回答')throw Error('知识库未生成综合回答')
  mark('answer')
  await hold(1550)
  await move(298,1020)
  mark('sources')
  await hold(2900)
}
async function back(){
  await move(0,750)
  await click('#settingsBtn')
  await visible('#settingsPanel')
  mark('settings')
  await hold(1510)
  await click('#settingsPanel .switch')
  await p.waitForFunction(()=>document.querySelector('#voiceToggle').checked)
  mark('voice')
  await hold(1470)
  await p.keyboard.press('Escape')
  await loc('#settingsPanel').waitFor({state:'hidden'})
  await hold(500)
  await go('home')
  await hold(1800)
}
async function scenes(){
  await move('.preview-shell',1550)
  await visible('#replayPreview')
  await hold(1350)
  mark('replay')
  await loc('#replayPreview').evaluate(b=>b.click())
  await hold(3350)
  mark('turn')
  await move('#sceneGrid',1790)
  await visible('#sceneGrid img')
  await p.evaluate(()=>Promise.all([...document.querySelectorAll('#sceneGrid img')].map(i=>i.decode())))
  mark('photos')
  await hold(900)
  await loc('#sceneGrid .scene-card').hover()
  await hold(1770)
}
const shots={home,travel,env:()=>vision('env'),indoor:()=>vision('indoor'),qa,back,scenes}
try{
  if(!only){
    await renderBrand(ctx)
    if(!preview)await renderBrand(ctx,true)
    await p.bringToFront()
  }
  await load()
  if(only?.[0]==='back'){ await go('qa'); await hold(1250) }
  for (const [id,fn] of Object.entries(shots)){
    if(only&&!only.includes(id))continue
    if(preview&&!['home','travel'].includes(id))continue
    await begin(id)
    await fn()
    await end()
  }
  if(errors.length)throw Error('录制存在网络或脚本异常，请检查输出')
}catch(e){
  console.error('录制失败',stage,e.message)
  await p.screenshot({path:root+'/failed.jpg',quality:88})
  if(stage&&data.length)await end()
  throw e
}finally{await ctx.close()}
