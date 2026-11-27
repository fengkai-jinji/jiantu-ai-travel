import {useId} from 'react';
import {pilotRoute,pilotDistance,trackPath,trackPoints,pilotPlaces} from './pilotRoute';
import type {Place} from './tripTypes';
import './journey.css';
export default function PilotRoute({onUse}:{onUse:(start:Place,end:Place)=>void}){
  const id=useId();const start=trackPoints[0],end=trackPoints.at(-1)!;
  return <section className="pilot-route" aria-labelledby={id}>
    <div className="pilot-copy"><p className="eyebrow">从真实路段开始 / 路线试点</p><h2 id={id}>一段走过的路，<br/>一份可核对的准备。</h2><p>{pilotRoute.originName}<br/>至 {pilotRoute.destinationName}</p>
      <dl className="pilot-facts"><div><dt>轨迹长度</dt><dd>{(pilotDistance/1000).toFixed(2)} 公里</dd></div><div><dt>采集日期</dt><dd>{pilotRoute.surveyedDate}</dd></div><div><dt>采样点</dt><dd>{pilotRoute.points.length} 个</dd></div></dl>
      <button type="button" className="button" onClick={()=>onUse(pilotPlaces[0],pilotPlaces[1])}>用这两个地点准备出行 ↗</button>
      <p className="fine">只填入实采端点，不自动联网。点击“比较出行方案”后查询高德；高德路线与实采轨迹分别提供，不等同。</p>
    </div>
    <div className="pilot-map"><span className="pilot-review">实采资料 · 待独立复核</span><svg viewBox="0 0 600 340" role="img" aria-label="实采轨迹形状示意，按真实经纬度绘制，不含道路底图，不用于实时导航">
      <defs><pattern id={`${id}-grid`} width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="currentColor" strokeWidth=".5"/></pattern></defs>
      <rect width="600" height="340" fill={`url(#${id}-grid)`} opacity=".13"/>
      <polyline points={trackPath} fill="none" stroke="#d4e2cd" strokeWidth="16" strokeLinejoin="round" strokeLinecap="round"/>
      <polyline className="pilot-track" points={trackPath} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round"/>
      <circle cx={start[0]} cy={start[1]} r="9" fill="currentColor"/><circle cx={start[0]} cy={start[1]} r="3" fill="#fff"/>
      <circle cx={end[0]} cy={end[1]} r="9" fill="#e8bd66" stroke="currentColor" strokeWidth="2"/>
    </svg><div className="pilot-caption"><span>● 起点 → ◉ 终点</span><span>GCJ-02 · 轨迹示意</span></div>
      <p className="fine">来源：{pilotRoute.source}。原资料记载“{pilotRoute.coverage}”，尚未独立复核；路况、施工与设施状态可能变化，出发前仍需确认。本页不据此保证无障碍可达。</p>
    </div>
  </section>;
}
