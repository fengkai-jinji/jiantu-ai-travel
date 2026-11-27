import {useEffect,useRef,useState,type FormEvent} from 'react';
import {parseVoiceCommand} from './voiceCommands';
import {speech} from './speech';
import WorkbenchIcon from './WorkbenchIcon';
import './journey.css';

type Recognition={lang:string;continuous:boolean;interimResults:boolean;maxAlternatives:number;start:()=>void;abort:()=>void;onresult:((event:{results:ArrayLike<{isFinal:boolean;[key:number]:{transcript:string}}>})=>void)|null;onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null};
type RecognitionConstructor=new()=>Recognition;
const examples=['打开出行助手','打开室内寻物','打开环境感知','朗读当前方案','朗读清单','停止朗读'];
export default function VoiceControls({page}:{page:string}){
  const [input,setInput]=useState(''),[message,setMessage]=useState('输入一句指令，或手动开启一次语音识别。'),[listening,setListening]=useState(false);
  const active=useRef<Recognition|null>(null),generation=useRef(0),timeout=useRef<ReturnType<typeof setTimeout>|null>(null);
  function stopListening(){generation.current++;if(timeout.current)clearTimeout(timeout.current);active.current?.abort();active.current=null;setListening(false);}
  useEffect(()=>{
    const hidden=()=>{if(document.hidden){stopListening();speech.stop();}};
    document.addEventListener('visibilitychange',hidden);
    return()=>{stopListening();speech.stop();document.removeEventListener('visibilitychange',hidden);};
  },[page]);
  function execute(text:string){
    stopListening();const command=parseVoiceCommand(text);
    if(!command){setMessage('没有执行操作。请使用下方指令；地点和周边需求可在出行助手中提问。');return;}
    if(command.kind==='navigate'){
      speech.stop();location.hash=command.page;setMessage(`已执行：${text}`);return;
    }
    if(command.kind==='stop'){speech.stop();setMessage('已停止朗读。');return;}
    if(command.kind==='repeat'){setMessage(speech.repeat()?'已重复最近一次手动播报。':'还没有可重复的手动播报。');return;}
    if(page!=='trip'){setMessage('请先打开出行助手，再比较方案或朗读结果。');return;}
    window.dispatchEvent(new CustomEvent('jiantu:command',{detail:command}));setMessage(`已执行指令：${text}。结果请查看出行页面的状态提示。`);
  }
  function listen(){
    if(listening){stopListening();setMessage('已取消聆听，没有执行新操作。');return;}
    const browser=window as Window&{SpeechRecognition?:RecognitionConstructor;webkitSpeechRecognition?:RecognitionConstructor};
    const Constructor=browser.SpeechRecognition||browser.webkitSpeechRecognition;
    if(!Constructor){setMessage('此浏览器不支持语音识别，可在下方输入同样的指令。');return;}
    stopListening();speech.stop();const token=generation.current,recognition=new Constructor();active.current=recognition;
    recognition.lang='zh-CN';recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;
    recognition.onresult=event=>{
      if(token!==generation.current||document.hidden)return;
      const result=event.results[0];if(!result?.isFinal)return;
      const text=result[0].transcript;setInput(text);execute(text);
    };
    recognition.onerror=event=>{
      if(token!==generation.current)return;
      stopListening();setMessage(event.error==='not-allowed'?'未获得麦克风权限，请改用文字指令。':'语音识别未完成，请重试或改用文字指令。');
    };
    recognition.onend=()=>{if(token===generation.current){stopListening();setMessage('聆听已结束。没有收到完整指令时不会执行操作。');}};
    try{
      recognition.start();setListening(true);setMessage('正在聆听一次指令，可再次点击取消。');
      timeout.current=setTimeout(()=>{if(token===generation.current){stopListening();setMessage('聆听超时，已取消；可以使用文字指令。');}},20000);
    }catch{stopListening();setMessage('无法开启语音识别，请使用文字指令。');}
  }
  function submit(event:FormEvent){event.preventDefault();execute(input);}
  return <details className="voice-panel"><summary><WorkbenchIcon name="voice"/><span>语音与快捷指令</span><small>说一句，也可以打字</small></summary><div className="voice-body">
    <p className="fine">点击“开始聆听”才启用麦克风。音频可能由浏览器服务商处理，兼容性与联网情况因浏览器而异；本站不保存录音。</p>
    <form onSubmit={submit} className="voice-form"><label htmlFor="voice-command">操作指令</label><div><input id="voice-command" className="field" value={input} onChange={event=>setInput(event.target.value)} maxLength={80} placeholder="例如：打开室内寻物"/><button type="submit" className="button" disabled={!input.trim()}>执行</button><button type="button" className="button secondary" aria-pressed={listening} onClick={listen}>{listening?'取消聆听':'开始聆听'}</button></div></form>
    <p role="status" className="voice-status">{message}</p><div className="voice-examples" aria-label="可执行的快捷指令">{examples.map(text=><button key={text} type="button" className="text-button" onClick={()=>{setInput(text);execute(text);}}>{text}</button>)}</div><p className="fine">其他支持的指令：返回首页、打开无障碍问答、比较出行方案、重复播报。仅执行这些受限操作，不把任意文字当作命令。</p>
  </div></details>;
}
