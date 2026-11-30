import {visionState,type VisionStateInput} from './visionState';
export default function VisionStateStrip(props:VisionStateInput&{demo?:boolean}){
  const state=visionState(props);
  return <div className="perception-state" data-state={props.demo?'demo':state.kind}>
    <div><span className="perception-state-dot" aria-hidden="true"/><strong>{props.demo?'演示场景 · 模拟数据':state.title}</strong><p>{props.demo?'用于查看交互效果，不能作为真实识别结果。':props.error?'可重新选择照片；若持续失败，请检查本地识别服务。':state.kind==='empty'?'可以调整取景后重试；未检出不代表没有目标。':'画面与文字同步呈现，提示依据可以展开查看。'}</p></div>
    <ol aria-label="识别操作步骤">{['输入画面','识别目标','查看反馈'].map((label,index)=><li key={label} className={state.kind!=='error'&&index<state.step?'is-complete':''} aria-current={index===state.step?'step':undefined}><span>{String(index+1).padStart(2,'0')}</span>{label}</li>)}</ol>
  </div>;
}
