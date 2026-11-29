import {useState,type ReactNode} from 'react';
export default function ImageCompare({image,width,height,children}:{image:string;width:number;height:number;children:ReactNode}){
  const [open,setOpen]=useState(false),[value,setValue]=useState(50);
  const src=image.startsWith('data:')?image:`data:image/jpeg;base64,${image}`;
  return <div className="image-compare">
    <div className="compare-stage" style={{aspectRatio:`${width} / ${height}`,maxWidth:`min(100%, calc(640px * ${width} / ${height}))`}}>
      <div className="compare-after">{children}</div>
      {open&&<><img className="compare-before" src={src} alt="同一张照片的原图" style={{clipPath:`inset(0 ${100-value}% 0 0)`}}/><span className="compare-divider" aria-hidden="true" style={{left:`${value}%`}}/><span className="compare-label before" aria-hidden="true">原图</span><span className="compare-label after" aria-hidden="true">识别结果</span></>}
    </div>
    <div className="compare-controls"><button type="button" className="text-button" aria-pressed={open} onClick={()=>setOpen(current=>!current)}>{open?'关闭原图对比':'原图／结果对比'}</button>{open&&<input type="range" min="0" max="100" value={value} onChange={event=>setValue(Number(event.target.value))} aria-label="原图显示比例"/>}</div>
  </div>;
}
