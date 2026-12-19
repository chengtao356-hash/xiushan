import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { ChevronsLeftRight, ChevronLeft, ChevronRight, Columns2, Sparkles, Maximize2, Minimize2, Undo2, Trash2, Paintbrush, LoaderCircle, X, ZoomIn } from "lucide-react";
import { type Photo } from "./media";

type Props = {
 photo:Photo; sample:boolean; editing:boolean; stage:string; cancel:()=>void;
 maskRef:RefObject<HTMLCanvasElement|null>; used:boolean; mark:(v:boolean)=>void;
 full:boolean; expand:(v:boolean)=>void;
};
type Point={x:number;y:number};
type Stroke={points:Point[];size:number};
export function Preview({photo,sample,editing,stage,cancel,maskRef,used,mark,full,expand}:Props){
  const [mode,setMode]=useState("compare");
  const [position,setPosition]=useState(50);
  const [size,setSize]=useState(9);
  const strokes=useRef<Stroke[]>([]);
  const painting=useRef<number|null>(null);
  const frame=useRef<HTMLDivElement>(null);
  const [bounds,setBounds]=useState({w:0,h:0});
  const ready=Boolean(photo.after)&&!editing;
  const split=ready&&mode==="compare";
  useEffect(()=>{
    setMode("compare");setPosition(50);
  },[photo.before,photo.after,stage]);
  useEffect(()=>{
    if(!editing){strokes.current=[];mark(false)}
  },[editing,mark,photo.before]);
  useEffect(()=>{
    const el=frame.current!;
    const ro=new ResizeObserver(()=>{
      setBounds({w:el.clientWidth,h:el.clientHeight});
    });
    ro.observe(el);return ()=>ro.disconnect();
  },[]);
  const scale=Math.min(bounds.w/photo.w,bounds.h/photo.h);
  const dims=scale?{width:Math.round(photo.w*scale),height:Math.round(photo.h*scale)}:{width:"100%",aspectRatio:photo.w/photo.h};
  function paint(s:Stroke,from:number){
    const ctx=maskRef.current?.getContext("2d");if(!ctx)return;
    ctx.lineCap="round";ctx.lineJoin="round";ctx.lineWidth=s.size;
    ctx.strokeStyle=ctx.fillStyle="#00bf95";
    const p=s.points[from];
    ctx.beginPath();
    if(s.points.length===1){
      ctx.arc(p.x,p.y,s.size/2,0,2*Math.PI);ctx.fill();
    } else {
      ctx.moveTo(p.x,p.y);
      for(let i=from+1;i<s.points.length;i++)ctx.lineTo(s.points[i].x,s.points[i].y);
      ctx.stroke();
    }
  }
  function point(e:PointerEvent<HTMLCanvasElement>){
    const r=e.currentTarget.getBoundingClientRect();
    return {x:(e.clientX-r.x)*photo.w/r.width,y:(e.clientY-r.y)*photo.h/r.height};
  }
  function start(e:PointerEvent<HTMLCanvasElement>){
    if(painting.current!==null||stage)return;
    e.currentTarget.setPointerCapture(e.pointerId);painting.current=e.pointerId;
    const s={points:[point(e)],size:Math.max(photo.w,photo.h)*size/100};
    strokes.current.push(s);paint(s,0);mark(true);
  }
  function move(e:PointerEvent<HTMLCanvasElement>){
    if(painting.current!==e.pointerId||stage)return;
    const s=strokes.current.at(-1);
    if(s){s.points.push(point(e));paint(s,s.points.length-2)}
  }
  function clear(all:boolean){
    painting.current=null;
    const ctx=maskRef.current?.getContext("2d");if(!ctx)return;
    ctx.clearRect(0,0,photo.w,photo.h);
    if(all)strokes.current=[];else strokes.current.pop();
    strokes.current.forEach(s=>paint(s,0));mark(strokes.current.length>0);
  }
  return <>
    <div className="panelHeading previewHead">
      <div className="row"><h2>效果预览</h2>{sample&&<span className="sampleTag">示例</span>}</div>
      <div className="row previewTools">
        {ready?<div className="segment" aria-label="预览方式">
          {[["compare","对比"],["before","原图"],["after","效果图"]].map(([key,label])=>
            <button key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}>{key==="compare"&&<Columns2 size={16}/>}{label}</button>)}
        </div>:<span className="minor">{editing?"涂抹需要修缮的位置":"现场原图"}</span>}
        <button className="icon expand" aria-label={full?"退出全屏":"全屏预览"} title={full?"退出全屏":"全屏预览"} onClick={()=>expand(!full)}>{full?<Minimize2/>:<Maximize2/>}</button>
      </div>
    </div>
    <div ref={frame} className={'frame'+(sample&&!full&&!editing?' example':'')} style={{"--ratio":photo.w/photo.h} as React.CSSProperties}>
      <div className="stage" style={{...dims,"--pos":position+"%"} as React.CSSProperties & {"--pos":string}}>
        <img draggable={false} src={ready&&mode!=="before"?photo.after:photo.before} alt={ready&&mode!=="before"?"修缮模拟效果":"修缮前的房屋"}/>
        {split&&<img draggable={false} src={photo.before} className="original" alt="修缮前的房屋"/>}
        {!editing&&(!ready||mode!=="after")&&(!split||position>13)&&<div className="label before">修缮前</div>}
        {ready&&mode!=="before"&&(!split||position<84)&&<div className="label after"><Sparkles size={15}/>修缮后</div>}
        {split&&<>
          <div className="divider"><span><ChevronLeft/><ChevronRight/></span></div>
          <input className="compareRange" aria-label="拖动查看修缮前后" aria-valuetext={"原图 "+position+"%"} type="range" min="0" max="100" value={position} onChange={e=>setPosition(+e.target.value)}/>
        </>}
        {editing&&<canvas ref={maskRef} width={photo.w} height={photo.h} className="brush" aria-label="涂抹修缮区域" onPointerDown={start} onPointerMove={move} onLostPointerCapture={()=>painting.current=null}/>}
        {ready&&full&&<span className="fullNote">AI 模拟效果 · 仅供参考</span>}
      </div>
      {stage&&<div className="busy"><LoaderCircle className="spin" size={36}/><strong>{stage}</strong><button onClick={cancel}><X size={16}/>取消</button></div>}
    </div>
    {editing&&<div className="brushTools row">
      <label><Paintbrush size={18}/>笔刷<input type="range" min={1} max={24} value={size} onChange={e=>setSize(+e.target.value)}/></label>
      <button onClick={()=>clear(false)} disabled={!used||!!stage}><Undo2 size={17}/>撤销</button>
      <button onClick={()=>clear(true)} disabled={!used||!!stage}><Trash2 size={17}/>清空</button>
    </div>}
    {full&&<button className="exitFull" onClick={()=>expand(false)}>{editing?"完成涂抹":"退出全屏"}</button>}
  </>
}
export function Tip({ready}:{ready:boolean}){
  return <span className="hint">{ready?<><ChevronsLeftRight size={18}/>拖动滑块对比修缮前后</>:<><ZoomIn size={17}/>可全屏查看照片细节</>}</span>
}
