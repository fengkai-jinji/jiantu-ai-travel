type SpeechPort={cancel:()=>void;play:(text:string,done:()=>void,fail:()=>void)=>void};
/** 最新手动请求优先；取消时使旧音频回调失效。自动危险提示仍由室外模块调度。 */
export class LatestSpeech{
  private generation=0;
  private last='';
  private port:SpeechPort;
  constructor(port:SpeechPort){this.port=port;}
  say(text:string,onDone=()=>{},onError=()=>{}){
    this.stop();if(!text.trim())return;
    this.last=text;const token=this.generation;
    this.port.play(text,()=>{if(token===this.generation)onDone();},()=>{if(token===this.generation)onError();});
  }
  stop(){this.generation++;this.port.cancel();}
  repeat(){if(!this.last)return false;this.say(this.last);return true;}
}
export const speech=new LatestSpeech({
  cancel(){if(typeof window!=='undefined')window.speechSynthesis?.cancel();},
  play(text,done,fail){
    if(typeof window==='undefined'||!window.speechSynthesis){fail();return;}
    const utterance=new SpeechSynthesisUtterance(text);utterance.lang='zh-CN';utterance.rate=.95;
    utterance.onend=done;utterance.onerror=event=>{if(!['canceled','interrupted'].includes(event.error))fail();};
    window.speechSynthesis.speak(utterance);
  },
});
