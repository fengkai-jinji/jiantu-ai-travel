import {test} from 'node:test';
import assert from 'node:assert/strict';
import {routeDecisionFacts} from '../src/routeDecision.ts';
import type {Route} from '../src/tripTypes.ts';

const walking:Route={id:'R1',mode:'步行',distance:900,duration:900,walkingDistance:900,transfers:0,steps:[]};
const metro:Route={id:'R2',mode:'地铁',distance:2400,duration:720,walkingDistance:400,transfers:1,steps:[]};
const bus:Route={id:'R3',mode:'公交',distance:2500,duration:1000,walkingDistance:200,transfers:0,steps:[]};

test('选择依据只比较同批已知数据，并说明地铁偏好',()=>{
  assert.deepEqual(routeDecisionFacts([walking,metro,bus],metro,'优先地铁；按步行距离、换乘次数、耗时排序'),[
    '本方案含地铁，符合“优先地铁”偏好',
    '比同批已知最短步行方案多 200 米',
  ]);
});

test('缺失距离时不宣称本方案步行更少',()=>{
  assert.deepEqual(routeDecisionFacts([walking,{...metro,walkingDistance:null}],{...metro,walkingDistance:null},'按步行距离、换乘次数、耗时排序'),[
    '本方案未提供步行距离，无法比较',
  ]);
});

test('少换乘与无偏好时使用相应排序指标',()=>{
  assert.deepEqual(routeDecisionFacts([walking,metro,bus],metro,'按换乘次数、耗时排序'),['比同批最少换乘方案多 1 次']);
  assert.deepEqual(routeDecisionFacts([walking,metro,bus],metro,'按换乘次数、耗时、步行距离排序'),['比同批最少换乘方案多 1 次']);
  assert.deepEqual(routeDecisionFacts([walking,metro,bus],metro,'按估算耗时排序'),['在已知耗时的方案中，本方案预计耗时最短']);
  assert.deepEqual(routeDecisionFacts([walking,metro,bus],metro,''),['排序依据未提供，请核对各方案数据']);
});
