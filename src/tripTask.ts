import type {Place,Routes,Route} from './tripTypes';

export const TASK_KEY='jiantu-trip-task-v1';
export const CHECKLIST=['确认目的地开放时间与实际入口','核实沿途台阶、电梯及盲道情况','出发前检查天气和临时施工信息'];
export type SavedTask={version:1;savedAt:string;city:string;origin:Place|null;destination:Place|null;preferences:string[];timeChoice:string;departure:string;needs:string;checked:string[];selectedId:string;result:Routes|null};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max=4000):v is string=>typeof v==='string'&&v.length<=max;
const strings=(v:unknown,max=200):v is string[]=>Array.isArray(v)&&v.length<=max&&v.every(s=>text(s));
const number=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const nullableNumber=(v:unknown)=>v===null||number(v);
function place(v:unknown):v is Place|null{
  if(v===null)return true;
  if(!record(v)||!['id','name','address','location'].every(k=>text(v[k],500)))return false;
  const parts=(v.location as string).split(',');
  if(parts.length!==2||parts.some(p=>!p.trim()))return false;
  const [lng,lat]=parts.map(Number);return Number.isFinite(lng)&&Number.isFinite(lat)&&Math.abs(lng)<=180&&Math.abs(lat)<=90;
}
function route(v:unknown):v is Route{
  return record(v)&&text(v.id,80)&&text(v.mode,80)&&['distance','duration','walkingDistance'].every(k=>nullableNumber(v[k]))&&number(v.transfers)&&strings(v.steps)&&
    (v.legs===undefined||(Array.isArray(v.legs)&&v.legs.length<=100&&v.legs.every(l=>record(l)&&['kind','name','from','to'].every(k=>text(l[k])))))&&
    (v.geometry===undefined||(Array.isArray(v.geometry)&&v.geometry.length<=200&&v.geometry.every(g=>record(g)&&text(g.kind,20)&&Array.isArray(g.path)&&g.path.length<=6000&&g.path.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n))&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90))));
}
function routes(v:unknown):v is Routes|null{
  return v===null||(record(v)&&Array.isArray(v.routes)&&v.routes.length<=20&&v.routes.every(route)&&['source','queriedAt','notice','ranking','departure'].every(k=>text(v[k]))&&Number.isFinite(Date.parse(v.queriedAt as string))&&strings(v.warnings));
}
export function decodeTask(raw:string|null):SavedTask|null{
  if(!raw||raw.length>2_000_000)return null;
  try{
    const v:unknown=JSON.parse(raw);
    if(!record(v)||v.version!==1||!text(v.savedAt)||!Number.isFinite(Date.parse(v.savedAt))||!text(v.city,40)||!place(v.origin)||!place(v.destination)||!strings(v.preferences,4)||!v.preferences.every(p=>['少换乘','减少步行','优先地铁','关注台阶与电梯'].includes(p))||!['尽快出发','自定义时间'].includes(String(v.timeChoice))||!text(v.departure,40)||!text(v.needs,300)||!strings(v.checked,20)||!text(v.selectedId,80)||!routes(v.result))return null;
    if(v.result&&(!v.origin||!v.destination))return null;
    const checked=v.result?[...new Set(v.checked.filter(c=>CHECKLIST.includes(c)))]:[];
    const selectedId=v.result?(v.result.routes.find(r=>r.id===v.selectedId)?.id||v.result.routes[0]?.id||''):'';
    return {version:1,savedAt:v.savedAt,city:v.city,origin:v.origin,destination:v.destination,preferences:v.preferences,timeChoice:v.timeChoice as string,departure:v.departure,needs:v.needs,checked,selectedId,result:v.result};
  }catch{return null;}
}
export function loadTask():SavedTask|null{
  try{return decodeTask(localStorage.getItem(TASK_KEY));}catch{return null;}
}
export function saveTask(task:SavedTask,storage:Pick<Storage,'setItem'>):boolean{
  try{const raw=JSON.stringify(task);if(raw.length>2_000_000)return false;storage.setItem(TASK_KEY,raw);return true;}catch{return false;}
}
