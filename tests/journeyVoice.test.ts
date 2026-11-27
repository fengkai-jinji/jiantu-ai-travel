import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseVoiceCommand} from '../src/voiceCommands.ts';
import {LatestSpeech} from '../src/speech.ts';
test('受限指令允许页面跳转、比较、朗读与停止',()=>{
 assert.deepEqual(parseVoiceCommand('请打开室内寻物。'),{kind:'navigate',page:'indoor'});
 assert.deepEqual(parseVoiceCommand('比较出行方案'),{kind:'trip',action:'compare'});
 assert.deepEqual(parseVoiceCommand('朗读当前方案'),{kind:'trip',action:'read-route'});
 assert.deepEqual(parseVoiceCommand('停止朗读'),{kind:'stop'});
 assert.equal(parseVoiceCommand('不要打开室内寻物'),null);
 assert.equal(parseVoiceCommand('打开室内寻物并拨打电话'),null);
 assert.equal(parseVoiceCommand('去附近吃饭'),null);
 for(const name of ['constructor','toString','__proto__'])assert.equal(parseVoiceCommand(name),null);
});
test('新播报打断旧播报，旧回调和停止后的回调失效',()=>{
 const pending:{text:string;done:()=>void}[]=[];let cancels=0,completed=0;
 const speech=new LatestSpeech({cancel(){cancels++;},play(text,done){pending.push({text,done});}});
 speech.say('第一条',()=>completed++);speech.say('第二条',()=>completed++);
 pending[0].done();assert.equal(completed,0);pending[1].done();assert.equal(completed,1);
 speech.say('第三条',()=>completed++);speech.stop();pending[2].done();assert.equal(completed,1);assert.ok(cancels>=4);
 speech.repeat();assert.equal(pending.at(-1)!.text,'第三条');
});
