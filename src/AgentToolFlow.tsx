import {toolFlowNodes,type ToolEvent} from './toolFlow';
export default function AgentToolFlow({events}:{events:ToolEvent[]}){
  const nodes=toolFlowNodes(events);
  if(!nodes.length)return null;
  return <div className="agent-flow" aria-label="实际工具调用连线图">
    <div className="agent-flow-origin"><span aria-hidden="true">↗</span><strong>本次需求</strong></div>
    <ol>{nodes.map(node=><li key={node.id} data-state={node.state}><span className="agent-flow-line" aria-hidden="true"/><span className="agent-flow-point" aria-hidden="true"/><strong>{node.label}</strong><small>{node.state==='done'?'已返回':node.state==='active'?'执行中':'未完成'}</small></li>)}</ol>
  </div>;
}
