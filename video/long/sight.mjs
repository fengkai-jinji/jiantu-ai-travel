import { capture } from './capture.mjs'

await capture('sightplus', async ({p,click,visible,loc,hold,mark,move,go})=>{
  let scope
  async function begin(page){
    scope='#page-'+page+' '
    mark(page+'Transition')
    await go(page)
    await visible(scope+'.lv-space[data-ready=true] canvas')
    mark(page+'Intro')
    await hold(1650)
    mark(page+'Scroll')
    await move(scope+'.lv-controls',1250)
    mark(page+'Ready')
    await hold(1850)
  }
  async function upload(file,id){
    const label=loc(scope+'.lv-controls label')
    mark(id+'Hover')
    await label.hover()
    await hold(630)
    mark(id+'Upload')
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),label.click()])
    await chooser.setFiles(file)
    await visible(scope+'.live-vision[data-state=result] .lv-overlay .lv-box')
    await loc(scope+'img.lv-media').evaluate(im=>im.decode())
  }
  async function result(id,expected){
    await visible(scope+'.lv-results li')
    const rows=await p.locator(scope+'.lv-results li').allTextContents()
    const title=await loc(scope+'.lv-panel h2').textContent()
    console.log(id,title,rows)
    if(!title.includes(expected))throw Error(id+' 识别结果不符 '+title)
    await hold(430)
    mark(id+'Result')
    console.log(id,await loc(scope+'.live-vision').evaluate(el=>{
      return [...el.querySelectorAll('.lv-targets,.lv-tab-photo,.lv-media-frame,.lv-box,.lv-panel h2,.lv-results')].map(node=>{
        const {x,y,right,bottom}=node.getBoundingClientRect()
        return [node.className,...[x,y,right,bottom].map(Math.round)]
      })
    }))
  }

  await begin('env')
  for(const [i,id] of [[1,'front'],[2,'focus'],[0,'orbit']]){
    mark(id)
    await click(scope+'.lv-space-views [data-view="'+i+'"]')
    await hold(2120)
  }
  await upload('便携推理包/demo/pick_media/obstacle.jpg','street')
  await result('street','车辆')
  await hold(5300)
  mark('space')
  await click(scope+'.lv-tab-space')
  await visible(scope+'.lv-space canvas')
  await hold(3050)
  mark('photo')
  await click(scope+'.lv-tab-photo')
  await visible(scope+'.lv-overlay .lv-box')
  await hold(3290)
  await upload('便携推理包/demo/pick_media/person.jpg','person')
  await result('person','行人')
  await hold(5150)

  await begin('indoor')
  mark('roomFocus')
  await click(scope+'.lv-space-views [data-view="2"]')
  await hold(2660)
  await upload('public/photos/home-indoor.jpg','bottle')
  await result('bottle','找到了瓶／杯')
  await hold(1320)
  mark('objectScroll')
  await move(scope+'.lv-targets',900)
  mark('bottleFull')
  await hold(4100)
  for(const [id,name] of [['chair','椅子'],['door','门']]){
    mark(id+'Select')
    await click(scope+'.lv-targets [data-target="'+id+'"]')
    await result(id,'找到了'+name)
    await hold(5680)
  }
  mark('indoorEnd')
})
