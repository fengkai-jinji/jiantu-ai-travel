export type VoiceCommand={kind:'navigate';page:'home'|'trip'|'vision'|'indoor'|'knowledge'}|{kind:'trip';action:'compare'|'read-route'|'read-checklist'}|{kind:'stop'}|{kind:'repeat'};
const commands:Record<string,VoiceCommand>={
  '返回首页':{kind:'navigate',page:'home'},'打开首页':{kind:'navigate',page:'home'},
  '打开出行助手':{kind:'navigate',page:'trip'},'继续出行':{kind:'navigate',page:'trip'},
  '打开环境感知':{kind:'navigate',page:'vision'},'打开室外识别':{kind:'navigate',page:'vision'},
  '打开室内寻物':{kind:'navigate',page:'indoor'},'打开无障碍问答':{kind:'navigate',page:'knowledge'},
  '比较出行方案':{kind:'trip',action:'compare'},'查询路线':{kind:'trip',action:'compare'},
  '朗读当前方案':{kind:'trip',action:'read-route'},'朗读路线':{kind:'trip',action:'read-route'},
  '朗读清单':{kind:'trip',action:'read-checklist'},'停止朗读':{kind:'stop'},'停止播报':{kind:'stop'},
  '重复播报':{kind:'repeat'},
};
export function parseVoiceCommand(input:string):VoiceCommand|null{
  const normalized=input.trim().replace(/[，。！？、,.!?\s]/g,'').replace(/^请/,'');
  return Object.hasOwn(commands,normalized)?commands[normalized]:null;
}
