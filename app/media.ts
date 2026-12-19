export const tones = [
  {label:"保留原色",hex:"",rgb:null},
  {label:"净白",hex:"#fafaf7",rgb:[246,246,242]},
  {label:"米白",hex:"#eadcc6",rgb:[241,228,206]},
  {label:"浅灰",hex:"#c9cfce",rgb:[202,208,209]},
  {label:"暖灰",hex:"#c4b7a7",rgb:[203,192,178]},
] as const;

export interface Photo { before:string; after:string; w:number; h:number }
export type Saved = Photo & { id:string; title:string; created:number; scope:string; tone:number; demo:boolean };
export const demo:Photo={before:"/before.webp",after:"/after.webp",w:1536,h:1024};

export function image(src:string) {
  return new Promise<HTMLImageElement>((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>reject(Error("无法读取照片。请选用 JPG、PNG 或 WebP 格式。"));
    img.src=src;
  });
}
export function canvas(w:number,h:number){
  const el=document.createElement("canvas");el.width=w;el.height=h;
  const context=el.getContext("2d");
  if(!context)throw Error("当前浏览器无法处理图片，请换用系统浏览器。");
  return context;
}
export function normalise(source:CanvasImageSource,width:number,height:number):Photo {
  if(!width||!height)throw Error("未能读取画面，请重新拍照。");
  const ratio=Math.min(1,1920/Math.max(width,height));
  const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
  if(Math.min(w,h)<60)throw Error("图片太小或过窄，请用完整照片。");
  const ctx=canvas(w,h);
  ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);
  ctx.drawImage(source,0,0,w,h);
  return {before:ctx.canvas.toDataURL("image/jpeg",.94),after:"",w,h};
}
export async function readFile(file:File) {
  if(file.size>25*1024*1024) throw Error("照片超过 25 MB，请选择较小的图片。");
  if(!/\.(?:jpe?g|heic|heif|webp|png|avif|bmp)$/i.test(file.name)&&!/^image\/(?:jpeg|png|webp|heic|heif|avif|bmp)$/.test(file.type))
    throw Error("请选择一张 JPG、PNG 或 WebP 照片。");
  const url=URL.createObjectURL(file);
  try{const img=await image(url);return normalise(img,img.naturalWidth,img.naturalHeight)}
  finally{URL.revokeObjectURL(url)}
}
export async function doRepair(photo:Photo,scope:string,tone:number,mask:Uint8Array|null,
  onStage:(s:string)=>void,signal:AbortSignal){
  const img=await image(photo.before);
  if(signal.aborted)throw signal.reason;
  const {w,h}=photo,ctx=canvas(w,h);
  ctx.drawImage(img,0,0,w,h);
  const input=ctx.getImageData(0,0,w,h);
  const worker=new Worker("/repair.js",{type:"module"});
  try {
    const pixels=await new Promise<ArrayBuffer>((resolve,reject)=>{
      signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
      worker.onerror=()=>reject(Error("本机模型加载失败，请刷新页面后再试。"));
      worker.onmessage=({data})=>{
        if(data.stage) return onStage(data.stage);
        if(data.error)reject(Error(data.error));else resolve(data.result);
      };
      worker.postMessage({width:w,height:h,pixels:input.data.buffer,mask:mask?.buffer,scope,colour:tones[tone].rgb},[input.data.buffer]);
    });
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels),w,h),0,0);
    return ctx.canvas.toDataURL("image/jpeg",.95);
  }finally{worker.terminate()}
}

function openDB(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open("xiujian-local",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("cases",{keyPath:"id"});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
export async function cases(action:"list"|"save"|"remove",value?:Saved|string){
  const db=await openDB();
  try {
    return await new Promise<Saved[]>((resolve,reject)=>{
      const tx=db.transaction("cases",action==="list"?"readonly":"readwrite");
      const store=tx.objectStore("cases");
      if(action==="save")store.put(value);
      if(action==="remove")store.delete(value as string);
      const res=store.getAll();
      tx.oncomplete=()=>resolve((res.result as Saved[]).sort((a,b)=>b.created-a.created));
      tx.onabort=tx.onerror=()=>reject(tx.error);
    });
  }finally{db.close()}
}

export async function exportFile(photo:Photo,compare:boolean,isDemo:boolean){
  const original=await image(photo.before),result=await image(photo.after);
  const horizontal=photo.h>=photo.w*.95;
  const columns=compare&&horizontal?2:1,rows=compare&&!horizontal?2:1;
  const w=Math.round(Math.min(1680,Math.max(1024,photo.w),1920*photo.w/photo.h)),h=Math.round(w*photo.h/photo.w);
  const gap=compare?8:0,width=w*columns+(columns-1)*gap;
  const font=Math.round(Math.max(19,width/45)),footer=font*3;
  const height=h*rows+(rows-1)*gap;
  const ctx=canvas(width,height+footer);
  ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height+footer);
  function draw(img:HTMLImageElement,x:number,y:number,label:string,after:boolean){
    ctx.drawImage(img,x,y,w,h);
    ctx.font="bold "+font+"px sans-serif";
    ctx.fillStyle=after?"rgba(0,100,82,.94)":"rgba(25,32,29,.76)";
    const margin=font*.8;
    ctx.beginPath();
    const badge=ctx.measureText(label).width+font*1.35;
    if(ctx.roundRect)ctx.roundRect(x+margin,y+margin,badge,font*1.95,font*.4);
    else ctx.rect(x+margin,y+margin,badge,font*1.95);
    ctx.fill();
    ctx.fillStyle="#fff";ctx.textBaseline="middle";ctx.fillText(label,x+margin+font*.67,y+margin+font);
  }
  if(compare)draw(original,0,0,isDemo?"修缮前 · 示例":"修缮前",false);
  draw(result,(columns-1)*(w+gap),(rows-1)*(h+gap),"修缮后 · AI 模拟",true);
  ctx.fillStyle="#106957";ctx.font="bold "+font*1.13+"px sans-serif";
  ctx.fillText("修见",font,height+footer/2);
  ctx.font=font*.87+"px sans-serif";ctx.fillStyle="#565f60";ctx.textAlign="right";
  ctx.fillText((isDemo?"示例图片 · ":"")+"AI 模拟效果仅供参考，实际效果以施工为准",width-font,height+footer/2);
  const blob=await new Promise<Blob>((resolve,reject)=>ctx.canvas.toBlob(b=>b?resolve(b):reject(Error("图片导出失败，请重试。")),"image/jpeg",.94));
  return new File([blob],"修见-"+(compare?"修缮前后对比":"修缮效果模拟")+"-"+Date.now()+".jpg",{type:blob.type});
}
