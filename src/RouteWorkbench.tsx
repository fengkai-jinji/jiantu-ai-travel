import {useId,useRef,useState} from 'react';
import {Flip} from 'gsap/Flip';
import {gsap,useGSAP,useReducedMotion} from './motion';
import type {Routes,Route} from './tripTypes';
import {routeDecisionFacts} from './routeDecision';
import WorkbenchIcon,{modeIcon,stepIcon} from './WorkbenchIcon';
import {speech} from './speech';
gsap.registerPlugin(Flip);

function RideOverview({legs}:{legs:NonNullable<Route['legs']>}){
  return <div className="ride-overview"><h4>乘车概览</h4><ol className="ride-list">
    {legs.map((leg,index)=><li key={index} className="ride-item" data-kind={leg.kind}>
      <span className="ride-dot" aria-hidden="true"/><div><strong>{leg.name}</strong>
      <small>{leg.from} 上车 → {leg.to} 下车{index<legs.length-1&&' · 到站后换乘'}</small></div></li>)}
  </ol></div>;
}
/** 方案名按「＋」拆段，保证窄卡片里只在「＋」处换行，不会把「地铁」拆成两行。 */
function ModeLabel({mode}:{mode:string}){
  const parts=mode.split('＋');
  return <span className="route-choice-label">{parts.map((part,index)=><span className="mode-part" key={index}>{part}{index<parts.length-1?'＋':''}{index===parts.length-1?'方案':''}</span>)}</span>;
}
function RouteTimeline({steps}:{steps:string[]}){
  const [open,setOpen]=useState(false);const extraId=useId();
  function item(text:string,index:number){return <li key={index}><span className="timeline-node"><WorkbenchIcon name={stepIcon(text)}/></span><p>{text}</p></li>;}
  return <><ol className="route-timeline" aria-label="路线分段指引">{steps.slice(0,3).map(item)}</ol>{steps.length>3&&<><div className="timeline-extra" id={extraId} data-open={open} aria-hidden={!open}><div><ol className="route-timeline" start={4}>{steps.slice(3).map((text,index)=>item(text,index+3))}</ol></div></div><button className="timeline-toggle text-button" type="button" aria-expanded={open} aria-controls={extraId} onClick={()=>setOpen(value=>!value)}>{open?'收起路线详情':`展开全部 ${steps.length} 段路线`}<span aria-hidden="true">{open?'−':'＋'}</span></button></>}</>;
}

export default function RouteWorkbench({result,selectedId,checkedCount,onSelect,onChecklist,onError}:{result:Routes;selectedId:string;checkedCount:number;onSelect:(id:string)=>void;onChecklist:()=>void;onError:(message:string)=>void}){
  const root=useRef<HTMLDivElement>(null),snapshot=useRef<Flip.FlipState|null>(null),transition=useRef<gsap.core.Timeline|null>(null);
  const reduced=useReducedMotion(),detailId=useId();
  const entrance=useRef<gsap.core.Tween|null>(null);
  const selected=result.routes.find(route=>route.id===selectedId)||result.routes[0];
  const selectedIndex=result.routes.findIndex(route=>route.id===selected?.id);
  const maxDuration=Math.max(1,...result.routes.map(route=>route.duration??0));
  const maxWalking=Math.max(1,...result.routes.map(route=>route.walkingDistance??0));
  useGSAP(()=>{if(!reduced)entrance.current=gsap.from('.route-choices>button',{y:16,opacity:.45,duration:.45,stagger:.06,ease:'power2.out'});},{scope:root,dependencies:[reduced],revertOnUpdate:true});
  useGSAP(()=>{
    if(reduced){snapshot.current=null;return;}
    if(snapshot.current){transition.current=Flip.from(snapshot.current,{targets:root.current!.querySelectorAll('.route-choices>button,.route-detail,.route-active-line'),duration:.5,ease:'power3.inOut',absolute:'.route-active-line',nested:true});snapshot.current=null;}
    gsap.from('.route-detail-title,.route-detail-metrics,.route-timeline>li',{y:10,opacity:.5,duration:.35,stagger:.035,ease:'power2.out'});
  },{scope:root,dependencies:[selectedId,reduced],revertOnUpdate:true});
  if(!selected)return <p className="caution">没有可展示的路线，请调整地点后重试。</p>;
  function speak(){
    if(!window.speechSynthesis){onError('浏览器不支持朗读，请阅读文字路线。');return;}
    speech.say(`以下是${selected.mode}方案，未核实无障碍设施。${selected.steps.join('。')}`,()=>{},()=>onError('语音暂不可用，请阅读文字路线。'));
  }
  return <div className="route-workbench" ref={root}>
    <section className="route-decision" aria-label="当前方案选择依据与待核实事项">
      <div className="route-decision-choice"><p className="eyebrow">当前选中 · 方案 {selectedIndex+1} / {result.routes.length}</p><h3>{selected.mode}，适合这次吗？</h3>{result.ranking&&<p className="route-decision-ranking">{result.ranking}</p>}<ul>{routeDecisionFacts(result.routes,selected,result.ranking).map(fact=><li key={fact}>{fact}</li>)}</ul></div>
      <div className="route-decision-check"><p className="eyebrow">出发前仍需核实</p><h3>路线之外，还有现场。</h3><p>台阶、电梯、盲道与临时障碍不在本次路线结果的核实范围内。</p><span>清单已勾选 {checkedCount} 项 · 仅作个人备忘</span><button type="button" onClick={onChecklist}>查看行前清单 <span aria-hidden="true">↗</span></button></div>
    </section>
    <p className="route-compare-caption">同批方案对比 <span>短条表示耗时或步行量更少</span></p>
    <div className="route-choices" role="group" aria-label="选择路线方案">{result.routes.map((route,index)=><button type="button" key={route.id} aria-pressed={selected.id===route.id} aria-expanded={selected.id===route.id} aria-controls={detailId} onClick={()=>{if(selected.id===route.id)return;speech.stop();entrance.current?.progress(1);transition.current?.progress(1);snapshot.current=!reduced?Flip.getState(root.current!.querySelectorAll('.route-choices>button,.route-detail,.route-active-line')):null;onSelect(route.id);}}>
      <span className="route-choice-mode"><WorkbenchIcon name={modeIcon(route.mode)}/><ModeLabel mode={route.mode}/><span className="route-selected-mark" aria-hidden="true"><WorkbenchIcon name="check"/></span></span>
      <strong>{route.duration===null?'耗时未知':<>{Math.ceil(route.duration/60)}<small> 分钟</small></>}</strong>
      <span>{route.walkingDistance===null?'步行距离未知':`步行 ${route.walkingDistance} 米`}</span>
      <span className="route-compare-meters" aria-hidden="true">
        {route.duration!==null&&<span><i>耗时</i><b><em style={{width:`${route.duration/maxDuration*100}%`}}/></b></span>}
        {route.walkingDistance!==null&&<span><i>步行</i><b><em style={{width:`${route.walkingDistance/maxWalking*100}%`}}/></b></span>}
      </span>
      <span className="route-choice-rank">{index===0?'按当前偏好排第 1':route.id}</span>
      {selected.id===route.id&&<><span className="route-choice-expanded">当前展开 · 分段指引见下方</span><span className="route-active-line" data-flip-id="route-active-line" aria-hidden="true"/></>}
    </button>)}</div>
    <article id={detailId} className="route-detail" data-spotlight aria-label="选中方案详情">
      <div className="route-detail-title"><div><p className="route-id">{selected.id}</p><h3>{selected.mode}出行指引</h3></div><span className="route-detail-symbol"><WorkbenchIcon name={modeIcon(selected.mode)}/></span></div>
      <div className="route-detail-metrics"><div><strong>{selected.duration===null?'耗时未知':<>{Math.ceil(selected.duration/60)} 分钟</>}</strong><span>预计耗时</span></div><div><strong>{selected.distance===null?'—':<>{(selected.distance/1000).toFixed(2)} 公里</>}</strong><span>总距离</span></div><div><strong>{selected.walkingDistance===null?'—':<>{selected.walkingDistance} 米</>}</strong><span>步行距离</span></div>{selected.mode!=='步行'&&<div><strong>{selected.transfers} 次</strong><span>换乘</span></div>}</div>
      {selected.legs&&selected.legs.length>0&&<RideOverview legs={selected.legs}/>}
      <RouteTimeline key={selected.id} steps={selected.steps}/>
      <div className="route-audio"><button className="button secondary route-speak" type="button" onClick={speak}><WorkbenchIcon name="voice"/>朗读当前方案</button><button className="text-button" type="button" onClick={()=>speech.stop()}>停止朗读</button></div>
    </article>
  </div>;
}
