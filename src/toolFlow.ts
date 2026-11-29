export type ToolEvent={id:string;name:string;status:string};
const names:Record<string,string>={search_places:'搜索准确地点',search_nearby:'查询周边地点',compare_routes:'比较出行路线',lookup_knowledge:'检索知识资料'};
export function toolFlowNodes(events:ToolEvent[]){
  return events.map(event=>({
    id:event.id,
    label:names[event.name]||'未识别工具',
    state:!names[event.name]?'incomplete' as const:event.status==='完成'?'done' as const:event.status==='处理中'?'active' as const:'incomplete' as const,
  }));
}
