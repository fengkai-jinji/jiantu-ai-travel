import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeTask,saveTask,TASK_KEY,CHECKLIST,type SavedTask} from '../src/tripTask.ts';

const task:SavedTask={version:1,savedAt:'2026-11-27T08:00:00.000Z',city:'南京',origin:{id:'a',name:'起点',address:'',location:'118.75,31.96'},destination:{id:'b',name:'终点',address:'',location:'118.76,31.97'},preferences:['少换乘'],timeChoice:'尽快出发',departure:'',needs:'少走路',checked:[CHECKLIST[0]],selectedId:'R2',result:{source:'高德',queriedAt:'2026-11-27T07:00:00.000Z',notice:'待核实',warnings:[],ranking:'',departure:'',routes:[{id:'R2',mode:'步行',distance:1200,duration:900,walkingDistance:1200,transfers:0,steps:['到达终点']}]}};
test('任务往返保留地点、所选路线、清单和原始查询时间',()=>{assert.deepEqual(decodeTask(JSON.stringify(task)),task);});
test('损坏、未知版本、越界坐标和无效路线均不恢复',()=>{
 for(const text of ['{','null','{}',JSON.stringify({...task,version:2}),JSON.stringify({...task,origin:{...task.origin,location:'999,NaN'}}),JSON.stringify({...task,result:{...task.result,routes:[{id:'bad'}]}})])assert.equal(decodeTask(text),null);
});
test('只恢复本次清单中的勾选，选中方案必须属于结果',()=>{
 const restored=decodeTask(JSON.stringify({...task,checked:['未知项目',CHECKLIST[0],CHECKLIST[0]],selectedId:'missing'}))!;
 assert.deepEqual(restored.checked,[CHECKLIST[0]]);assert.equal(restored.selectedId,'R2');
});
test('没有结果时不保留过期勾选与选中方案',()=>{
 const restored=decodeTask(JSON.stringify({...task,result:null}))!;
 assert.deepEqual(restored.checked,[]);assert.equal(restored.selectedId,'');
});
test('存储配额或权限失败返回false，正常保存使用版本化键',()=>{
 assert.equal(saveTask(task,{setItem(){throw new Error('quota');}}),false);
 let key='',value='';assert.equal(saveTask(task,{setItem(k,v){key=k;value=v;}}),true);
 assert.equal(key,TASK_KEY);assert.deepEqual(decodeTask(value),task);
});
