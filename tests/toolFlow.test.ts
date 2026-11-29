import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toolFlowNodes} from '../src/toolFlow.ts';
test('无事件时不制造工具节点，同一工具多次调用保持独立记录',()=>{
 assert.deepEqual(toolFlowNodes([]),[]);
 const nodes=toolFlowNodes([{id:'a',name:'search_nearby',status:'完成'},{id:'b',name:'search_nearby',status:'处理中'}]);
 assert.equal(nodes.length,2);assert.equal(nodes[0].state,'done');assert.equal(nodes[1].state,'active');assert.equal(nodes[0].label,'查询周边地点');
});
test('未知状态、取消、失败和不明工具不误标成成功',()=>{
 for(const status of ['未完成','失败','拒绝','取消','unknown'])assert.equal(toolFlowNodes([{id:'a',name:'compare_routes',status}])[0].state,'incomplete');
 assert.equal(toolFlowNodes([{id:'a',name:'not_allowed',status:'完成'}])[0].label,'未识别工具');
 assert.equal(toolFlowNodes([{id:'a',name:'not_allowed',status:'完成'}])[0].state,'incomplete');
});
