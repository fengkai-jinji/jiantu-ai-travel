export type VisionStateInput={error:string;processing:boolean;running:boolean;count:number|null};
export function visionState({error,processing,running,count}:VisionStateInput){
  if(error)return {kind:'error',title:'识别未完成',step:1};
  if(processing)return {kind:'processing',title:'正在识别画面',step:1};
  if(count!==null)return count===0?{kind:'empty',title:'本次未检出目标',step:2}:{kind:'result',title:`已检出 ${count} 个目标`,step:2};
  if(running)return {kind:'connecting',title:'正在连接画面',step:0};
  return {kind:'idle',title:'等待输入画面',step:0};
}
