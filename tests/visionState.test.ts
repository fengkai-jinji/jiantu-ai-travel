import {test} from 'node:test';
import assert from 'node:assert/strict';
import {visionState} from '../src/visionState.ts';
test('失败优先显示，旧结果不能掩盖错误',()=>{
 assert.equal(visionState({error:'连接失败',processing:false,running:true,count:3}).kind,'error');
});
test('区分等待、连接、处理、未检出与已有结果，不虚构进度',()=>{
 assert.equal(visionState({error:'',processing:false,running:false,count:null}).kind,'idle');
 assert.equal(visionState({error:'',processing:false,running:true,count:null}).kind,'connecting');
 assert.equal(visionState({error:'',processing:true,running:true,count:2}).kind,'processing');
 assert.equal(visionState({error:'',processing:false,running:false,count:0}).kind,'empty');
 assert.equal(visionState({error:'',processing:false,running:false,count:2}).kind,'result');
});
