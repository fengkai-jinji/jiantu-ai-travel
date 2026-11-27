import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pilotRoute,pilotDistance,trackPath,pilotPlaces} from '../src/pilotRoute.ts';
test('试点保留全部实采点与未经独立复核标记',()=>{
 assert.equal(pilotRoute.points.length,143);assert.equal(pilotRoute.coordinateSystem,'GCJ-02');assert.equal(pilotRoute.surveyedDate,'2026-11-07');assert.equal(pilotRoute.independentlyReviewed,false);
 assert.ok(pilotDistance>100&&pilotDistance<10000);
 assert.equal(trackPath.split(' ').length,143);assert.doesNotMatch(trackPath,/NaN|Infinity/);
});
test('端点转换为高德经度在前格式，保持实采方向',()=>{
 const [start,end]=pilotPlaces;
 assert.equal(start.location,[...pilotRoute.points[0]].reverse().join(','));
 assert.equal(end.location,[...pilotRoute.points.at(-1)!].reverse().join(','));
 assert.notEqual(start.location,end.location);
});
