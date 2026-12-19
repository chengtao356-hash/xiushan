"use client";
import {useEffect, useRef, useState} from "react";
import {
  Camera, Check, ChevronDown, CircleHelp, Download, FolderOpen, Image as PhotoIcon,
  Layers, LayoutDashboard, PaintRoller, Paintbrush, Scan, Sparkles, Trash2, X, RotateCcw,
  ShieldCheck, Bookmark, House, LoaderCircle, Images, Share2, CircleAlert, PanelsTopLeft, Building2,
  Replace, Plus, Columns2, Archive
} from "lucide-react";
import {Capture,Dialog,PhotoArt} from "./dialog";
import {Preview,Tip} from "./preview";
import {cases,demo,doRepair,exportFile,readFile,tones,type Photo,type Saved} from "./media";

declare global {
  interface Window { Xiujian?: { exportJpeg: (data:string,share:boolean)=>void } }
}
const scopes=[
  {id:"auto",label:"智能识别",icon:Scan},
  {id:"wall",label:"墙面",icon:PaintRoller},
  {id:"floor",label:"地面",icon:Layers},
  {id:"ceiling",label:"顶面",icon:PanelsTopLeft},
  {id:"front",label:"外墙",icon:Building2},
  {id:"brush",label:"局部涂抹",icon:Paintbrush}
];
type Modal="help"|"save"|"export"|"remove"|"camera"|"privacy"|"reset"|"import"|"share"|null;
type Version={scope:string;tone:number;demo:boolean};
const initial={scope:"auto",tone:0,demo:true};
export default function Home(){
  const [photo,setPhoto]=useState<Photo>(demo);
  const [scope,setScope]=useState("auto"),[tone,setTone]=useState(0);
  const [used,setUsed]=useState(false),[painting,setPainting]=useState(false);
  const [sample,setSample]=useState(true);
  const [version,setVersion]=useState<Version>(initial);
  const [modal,setModal]=useState<Modal>(null);
  const [full,setFull]=useState(false);
  const [native,setNative]=useState(false);
  const [gallery,setGallery]=useState(false),[drag,setDrag]=useState(false);
  const [records,setRecords]=useState<Saved[]>([]),[removing,setRemoving]=useState<Saved|null>(null);
  const [title,setTitle]=useState("");
  const [stage,setStage]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false),[file,setFile]=useState<File|null>(null);
  const [canShare,setCanShare]=useState(false),[sharedURL,setSharedURL]=useState("");
  const galleryInput=useRef<HTMLInputElement>(null),captureInput=useRef<HTMLInputElement>(null);
  const maskRef=useRef<HTMLCanvasElement>(null);
  const preview=useRef<HTMLElement>(null);
  const job=useRef<AbortController|null>(null);
  const lock=!!stage||busy;
  function fail(e:unknown){setError(e instanceof Error?e.message:"操作未完成，请重试。")}
  useEffect(()=>{
    setCanShare(!!navigator.canShare);setNative(!!window.Xiujian);
    return ()=>job.current?.abort();
  },[]);
  useEffect(()=>{
    if(!notice)return;
    const id=setTimeout(()=>setNotice(""),3200);return ()=>clearTimeout(id);
  },[notice]);
  useEffect(()=>{
    if(!full)return;
    const exit=(e:KeyboardEvent)=>{if(e.key==="Escape")setFull(false)};
    document.addEventListener("keydown",exit);
    document.body.style.overflow="hidden";
    return ()=>{document.removeEventListener("keydown",exit);document.body.style.overflow=""};
  },[full]);
  useEffect(()=>{
    if(!file){setSharedURL("");return}
    const url=URL.createObjectURL(file);setSharedURL(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  function close(){setModal(null);setError("");setFile(null)}
  function scrollPreview(){requestAnimationFrame(()=>preview.current?.scrollIntoView({block:"start",behavior:"smooth"}))}
  function switchScope(s:string){
    setError("");setScope(s);setPainting(s==="brush");
    if(s==="brush")scrollPreview();
  }
  function accept(p:Photo){
    close();setPhoto(p);setSample(false);setUsed(false);
    setPainting(scope==="brush");setGallery(false);
    scrollPreview();
  }
  async function upload(f?:File){
    if(!f||lock)return;
    close();setBusy(true);
    try{accept(await readFile(f))}catch(e){fail(e)}finally{setBusy(false)}
  }
  function camera(){
    if(/iPhone|iPad|Android|Mobile/i.test(navigator.userAgent)||!navigator.mediaDevices?.getUserMedia)
      captureInput.current?.click();
    else setModal("camera");
  }
  function choose(){galleryInput.current?.click()}
  function reset(){
    setPhoto(demo);setVersion(initial);setScope("auto");setTone(0);
    setSample(true);setPainting(false);setUsed(false);setGallery(false);close();
  }
  async function generate(useDemo=false){
    if(lock)return;
    if(sample&&!useDemo&&!painting){setModal("import");return}
    close();
    let mask:Uint8Array|null=null;
    if(scope==="brush"){
      if(!painting){setPainting(true);scrollPreview();return}
      if(!used||!maskRef.current){setError("请用手指或鼠标在照片上涂抹需要修补的区域。");scrollPreview();return}
      const a=maskRef.current.getContext("2d")!.getImageData(0,0,photo.w,photo.h).data;
      mask=new Uint8Array(photo.w*photo.h);
      for(let i=0;i<mask.length;i++)mask[i]=a[i*4+3];
    }
    const ctl=new AbortController();job.current=ctl;
    setStage("正在分析现场照片");scrollPreview();
    try{
      const result=await doRepair(photo,scope,tone,mask,setStage,ctl.signal);
      ctl.signal.throwIfAborted();
      setPhoto({...photo,after:result});setVersion({scope,tone,demo:sample});
      setPainting(false);setNotice("修缮效果已生成，可拖动滑块查看");
    }catch(e){if(!ctl.signal.aborted)fail(e)}
    finally{setStage("");job.current=null}
  }
  async function library(){
    if(lock)return;
    setError("");
    try{setRecords(await cases("list"));setGallery(true);window.scrollTo(0,0)}
    catch{setError("无法打开本机案例库，请允许浏览器储存数据。")}
  }
  function openSaved(r:Saved){
    setScope(r.scope);setTone(r.tone);setVersion({scope:r.scope,tone:r.tone,demo:r.demo});
    setPhoto({before:r.before,after:r.after,w:r.w,h:r.h});setSample(r.demo);
    setPainting(false);setGallery(false);setError("");scrollPreview();
  }
  function nameCase(){
    const date=new Date();
    setTitle((version.demo?"客厅墙面示例":scopes.find(s=>s.id===version.scope)?.label+"修缮")+" · "+(date.getMonth()+1)+"月"+date.getDate()+"日");
    setModal("save");
  }
  async function save(){
    if(!title.trim()||busy)return;
    setBusy(true);
    try{
      const r={...photo,...version,id:crypto.randomUUID(),title:title.trim(),created:Date.now()};
      setRecords(await cases("save",r));close();setNotice("已保存到「我的案例」");
    }catch{setError("保存失败，请检查本机储存空间或直接导出图片。")}finally{setBusy(false)}
  }
  async function remove(){
    if(!removing||busy)return;
    setBusy(true);
    try{setRecords(await cases("remove",removing.id));close();setNotice("已删除本机案例")}
    catch{setError("未能删除，请重试。")}finally{setBusy(false)}
  }
  async function makeExport(compare:boolean){
    setBusy(true);setError("");
    try{const f=await exportFile(photo,compare,version.demo);setFile(f);setModal("share")}
    catch(e){fail(e)}finally{setBusy(false)}
  }
  async function nativeExport(share:boolean){
    if(!file||!window.Xiujian)return;
    const reader=new FileReader();
    reader.onload=()=>window.Xiujian?.exportJpeg(String(reader.result).split(",")[1],share);
    reader.onerror=()=>setError("图片读取失败，请重新导出。");
    reader.readAsDataURL(file);
  }
  async function share(){
    if(!file)return;
    try{await navigator.share({files:[file],title:"修缮效果模拟"});close()}
    catch(e){if((e as Error).name!=="AbortError")setError("当前浏览器无法分享图片，请下载后分享。")}
  }
  const pickers=<>
    <button className="primary" onClick={camera} disabled={lock}><Camera/>现场拍照</button>
    <button className="secondary" onClick={choose} disabled={lock}><PhotoIcon/>选择照片</button>
  </>;
  const alert=error&&<div role="alert" className="alert"><CircleAlert size={19}/><span>{error}</span><button aria-label="关闭提示" onClick={()=>setError("")}><X size={16}/></button></div>;
  return <>
    <header><div className="shell topbar">
      <button className="brand" aria-label="修见工作台" onClick={()=>setGallery(false)}>
        <img src="/favicon.svg" alt=""/><b>修见</b><span>AI</span>
      </button>
      <nav>
        <button className={!gallery?"active":""} onClick={()=>setGallery(false)}><LayoutDashboard/>修缮工作台</button>
        <button className={gallery?"active":""} onClick={library} disabled={lock}><FolderOpen/>我的案例</button>
      </nav>
      <div className="utilities">
        <button onClick={()=>setModal("help")} aria-label="使用指南"><CircleHelp/><span>使用指南</span></button>
        <i/>
        <button onClick={()=>setModal("privacy")} className="privacy" aria-label="本机处理说明"><ShieldCheck/><span>本机处理</span></button>
      </div>
    </div></header>
    <input aria-label="上传现场照片" hidden type="file" ref={galleryInput} accept="image/*" onChange={e=>{upload(e.target.files?.[0]);e.target.value=""}}/>
    <input aria-label="相机拍摄" hidden type="file" ref={captureInput} capture="environment" accept="image/*" onChange={e=>{upload(e.target.files?.[0]);e.target.value=""}}/>
    <main className="shell">
      {gallery?<section className="library">
        <div className="libraryHead"><div><h1>我的案例</h1><p>仅保存在当前设备中</p></div>
          <button className="primary" onClick={()=>{setGallery(false);setModal("import")}}><Plus/>新建修缮</button></div>
        {!modal&&alert}
        {!records.length?<div className="empty">
          <div className="emptyIcon"><Archive/></div><h2>还没有保存的案例</h2><p>生成效果图后，点击「保存案例」就能在这里找到它。</p>
          <button className="secondary" onClick={()=>setGallery(false)}>返回工作台</button>
        </div>:<div className="cards">{records.map(r=><article key={r.id}>
          <button className="case" onClick={()=>openSaved(r)}>
            <div className="caseImage"><img src={r.after} alt="修缮后"/><img src={r.before} alt="修缮前"/></div>
            <h3>{r.title}</h3><p>{new Date(r.created).toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})} · {tones[r.tone].label}{r.demo?" · 示例":""}</p>
          </button>
          <button aria-label={"删除"+r.title} className="icon del" onClick={()=>{setRemoving(r);setModal("remove")}}><Trash2/></button>
        </article>)}</div>}
      </section>:<>
      <h1 className="sr">AI 房屋修缮工作台</h1>
      <div className="workspace">
        <section className={"panel preview"+(full?" full":"")} ref={preview}>
          <Preview key={photo.before===demo.before?"sample":photo.before.slice(-48)} {...{photo,sample,editing:painting,stage,maskRef,used,mark:setUsed,full,expand:setFull}} cancel={()=>job.current?.abort()}/>
          {!full&&!painting&&<div className="previewActions">
            <Tip ready={!!photo.after}/>
            {photo.after?<div className="row actions">
              <button className="secondary" onClick={nameCase} disabled={lock}><Bookmark/>保存案例</button>
              <button className="secondary" onClick={()=>setModal("export")} disabled={lock}><Download/>导出图片<ChevronDown size={15}/></button>
            </div>:<button className="secondary" onClick={()=>switchScope("brush")} disabled={lock}><Paintbrush/>涂抹修缮区域</button>}
          </div>}
          {!modal&&alert}
        </section>
        <section className="panel settings">
          <div className="panelHeading"><h2>修缮设置</h2>
            <button className="reset" disabled={lock} onClick={()=>{if(sample)reset();else setModal("reset")}}><RotateCcw size={16}/>重置</button>
          </div>
          <div className="formFields">
            <div onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)}
              onDrop={e=>{e.preventDefault();setDrag(false);upload(e.dataTransfer.files[0])}}
              className={"drop"+(drag?" drag":"")+(sample?"":" uploaded")}>
              {sample?<button className="uploadMain" onClick={choose} disabled={lock}>
                <PhotoArt/><strong>上传房屋现状照片</strong>
                <span>支持拖放图片，单张不超过 25 MB</span>
              </button>:<button className="uploadMain chosen" onClick={choose} disabled={lock}>
                <img src={photo.before} alt="现场照片"/><span><strong>现场照片</strong><small>{photo.w} × {photo.h} px</small></span><Replace size={19}/>
              </button>}
              <div className="pickers">{pickers}</div>
            </div>
            <fieldset disabled={lock}><legend>修缮部位</legend>
              <div className="options">
                {scopes.map(s=><button key={s.id} aria-pressed={scope===s.id} onClick={()=>switchScope(s.id)}><s.icon/>{s.label}{scope===s.id&&<i><Check size={11}/></i>}</button>)}
              </div>
            </fieldset>
            <fieldset disabled={lock}><legend>表面色调</legend>
              <div className="tones">{tones.map((t,i)=><button key={i} aria-pressed={tone===i} onClick={()=>setTone(i)}><span style={{backgroundColor:t.hex||undefined}}>{tone===i&&<Check size={16}/>}</span>{t.label}</button>)}</div>
            </fieldset>
            <div className="submitArea">
              <button className="primary generate" onClick={()=>generate()} disabled={lock}>{stage?<><LoaderCircle className="spin"/>正在生成…</>:<><Sparkles/>{!sample&&scope==="brush"&&!painting?"涂抹修缮区域":"生成修缮效果图"}</>}</button>
            </div>
          </div>
        </section>
      </div>
      <footer><ShieldCheck size={16}/>AI 模拟效果仅供方案沟通，实际效果以施工为准</footer>
      </>}
    </main>
    {notice&&<div role="status" className="toast"><Check size={18}/>{notice}</div>}
    {modal&&<Dialog close={close} wide={modal==="camera"||modal==="share"} title={({
      help:"使用指南",privacy:"本机处理",save:"保存案例",export:"导出图片",remove:"删除案例",camera:"现场拍照",reset:"重置工作台",import:"添加现场照片",share:"导出预览"
    })[modal]}>
      {modal==="help"&&<div className="guide">
        <h3><Camera/>拍摄现场</h3><p>正对受损表面拍摄，让墙面、地面或顶面尽可能占满画面。避开反光和遮挡，保留周围完好的区域。</p>
        <h3><Sparkles/>生成效果</h3><p>先试「智能识别」，或指定部位和色调。适合哑光墙面等纯色表面的裂纹、掉皮和污渍。木纹、瓷砖接缝或复杂纹理可能失真。</p>
        <h3><Paintbrush/>调整修补范围</h3><p>选「局部涂抹」，将破损处涂满，略微覆盖边缘，避开家具。未涂抹区域会保留原貌。每次生成都从原图开始。</p>
        <h3><Columns2/>展示给客户</h3><p>左右拖动分隔线，或点全屏查看。用「导出图片」保存对比图或单张效果图。预览不用于判断渗漏原因或结构安全。</p>
        {!native&&<><h3><House/>添加到手机主屏幕</h3><p>在手机浏览器的分享或菜单中选择「添加到主屏幕」，下次可直接打开工作台。</p></>}
      </div>}
      {modal==="privacy"&&<div className="guide">
        <h3><ShieldCheck/>照片留在当前设备</h3>
        <p>本机模型从照片的完好区域学习颜色与光照，模拟表面修补，无需上传照片或配置密钥。工作台示例为预先生成的 AI 图片。</p>
        <h3><FolderOpen/>案例只保存在本机</h3><p>仅点击「保存案例」后才会持久保存。清除应用或浏览器数据会删除案例，换设备后无法直接调取。请及时导出需要保留的图片。</p>
      </div>}
      {modal==="camera"&&<Capture accept={accept} choose={()=>{close();choose()}}/>}
      {modal==="import"&&<>
        <p>拍摄房屋现状，或从相册选择一张照片。</p>
        <div className="pickers modalPick">{pickers}</div>
        {sample&&<button className="link" onClick={()=>{if(scope==="brush"){close();setPainting(true);scrollPreview()}else generate(true)}}>用客厅示例试一试</button>}
      </>}
      {modal==="save"&&<form onSubmit={e=>{e.preventDefault();save()}}>
        <label className="name">案例名称<input autoFocus maxLength={48} value={title} onChange={e=>setTitle(e.target.value)} onFocus={e=>e.target.select()}/></label>
        <p>原图和效果图仅保存在当前设备中。</p>
        <div className="dialogActions"><button type="button" className="secondary" onClick={close}>取消</button><button type="submit" className="primary" disabled={!title.trim()||busy}>保存案例</button></div>
      </form>}
      {modal==="export"&&<>
        <button className="exportItem" disabled={busy} onClick={()=>makeExport(true)}><Images/><span><strong>修缮前后对比图</strong><small>完整保留原图和效果图，便于客户对照</small></span></button>
        <button className="exportItem" disabled={busy} onClick={()=>makeExport(false)}><PhotoIcon/><span><strong>单张效果图</strong><small>仅导出修缮后模拟效果</small></span></button>
        {busy&&<p>正在准备图片…</p>}
      </>}
      {modal==="share"&&file&&<><img className="exportPreview" src={sharedURL||undefined} alt="导出预览"/><p>{native?"保存到手机相册，或通过系统分享图片。":"可下载图片，手机上也可以长按图片保存。"}</p>
        <div className="dialogActions">
          {native?<><button className="secondary" onClick={()=>nativeExport(true)}><Share2/>分享</button>
          <button className="primary" onClick={()=>nativeExport(false)}><Download/>保存到相册</button></>:<>
          {canShare&&navigator.canShare({files:[file]})&&<button className="secondary" onClick={share}><Share2/>分享</button>}
          <a href={sharedURL} download={file.name} className="primary"><Download/>下载图片</a></>}
        </div>
      </>}
      {(modal==="remove"||modal==="reset")&&<>
        <p>{modal==="remove"?"将从本机删除「"+removing?.title+"」的原图和效果图，删除后无法恢复。":"将清除当前照片和未保存的效果图。已保存的案例会保留。"}</p>
        <div className="dialogActions"><button className="secondary" onClick={close}>取消</button><button disabled={busy} className="primary destructive" onClick={modal==="remove"?remove:reset}>{modal==="remove"?"删除":"重置"}</button></div>
      </>}
      {alert}
    </Dialog>}
  </>
}
