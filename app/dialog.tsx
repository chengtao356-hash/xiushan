import { useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, LoaderCircle, X } from "lucide-react";
import { normalise, type Photo } from "./media";
export function Dialog({title,children,close,wide=false}:{title:string;children:ReactNode;close:()=>void;wide?:boolean}){
  const el=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=el.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={el} className={wide?"wide":""} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===el.current)close()}}>
    <div className="dialogBody">
      <div className="dialogHead"><h2>{title}</h2><button className="icon" onClick={close} aria-label="关闭"><X/></button></div>
      {children}
    </div>
  </dialog>
}
export function Capture({accept,choose}:{accept:(p:Photo)=>void;choose:()=>void}){
  const video=useRef<HTMLVideoElement>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState("");
  useEffect(()=>{
    let stream:MediaStream|undefined,alive=true;
    async function init(){
      try{
        const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1440}}});
        if(!alive){media.getTracks().forEach(t=>t.stop());return}
        stream=media;video.current!.srcObject=media;await video.current!.play();
      }catch{if(alive)setError("未能打开相机。请检查相机权限，或从相册选择现场照片。")}
    }
    init();
    return ()=>{alive=false;stream?.getTracks().forEach(t=>t.stop())}
  },[]);
  function shoot(){
    const v=video.current!;
    try{accept(normalise(v,v.videoWidth,v.videoHeight))}catch{setError("拍摄失败，请重新打开相机。")}
  }
  return <div className="camera">
    {!ready&&!error&&<p><LoaderCircle className="spin"/> 正在打开相机…</p>}
    {error&&<p>{error}</p>}
    <video ref={video} muted playsInline autoPlay hidden={!ready||!!error} onCanPlay={()=>setReady(true)}/>
    <div className="dialogActions">
      <button className="secondary" onClick={choose}>选择照片</button>
      {!error&&<button disabled={!ready} className="primary" onClick={shoot}><Camera/>拍照</button>}
    </div>
  </div>
}
export function PhotoArt(){
  return <svg className="photoArt" viewBox="0 0 115 78" aria-hidden="true" fill="none">
    <path d="M10 59c9-14 22-3 32-14s14-18 31-16 33 16 32 28-15 13-42 14S1 74 10 59Z" fill="#dcefe7"/>
    <g transform="rotate(10 62 34)"><rect x="36" y="10" width="57" height="44" rx="7" fill="#b8dfd1" stroke="#69b39b" strokeWidth="1.6"/></g>
    <g transform="rotate(-8 50 40)"><rect x="20" y="14" width="62" height="48" rx="7" fill="#fff" stroke="#268c74" strokeWidth="2"/>
    <path d="M25 50 40 35a4 4 0 0 1 5.8 0L56 45l8-8a3 3 0 0 1 4.5 0L77 46v8q0 3-3 3H28q-3 0-3-3Z" fill="#8cceba"/>
    <path d="m44 57 18-19q3-3 6 0l9 9v7q0 3-3 3Z" fill="#3c9e86"/><circle cx="62" cy="27" r="5" fill="#f0c580"/></g>
    <circle cx="83" cy="55" r="15" fill="#08836a" stroke="#ecf8f3" strokeWidth="3"/>
    <path d="M83 48v14m-7-7h14" stroke="white" strokeWidth="2.6" strokeLinecap="round"/>
    <path d="m13 22 1.8 5 5.2 2-5.2 1.7L13 36l-1.8-5.3L6 29l5.2-2ZM96 7l1.4 4.6L102 13l-4.6 1.5L96 19l-1.5-4.5L90 13l4.5-1.4Z" fill="#4fb299"/>
  </svg>
}
