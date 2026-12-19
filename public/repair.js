// Self-supervised surface reconstruction. Each request learns its own colour
// field from intact samples. No weights or photo data leave this worker.
function restore({ pixels, width: w, height: h, mask, scope, colour }, progress = () => {}) {
  const src = new Uint8ClampedArray(pixels);
  const brush = mask && new Uint8Array(mask);
  const out = src.slice();
  const count = w*h, step = Math.max(1,Math.ceil(Math.max(w,h)/450));
  const W = Math.ceil(w/step), H = Math.ceil(h/step), N=W*H;
  const sat = x => Math.max(0,Math.min(1,x));
  const X = x => Math.min(W-1,Math.max(0,x));
  const Y = y => Math.min(H-1,Math.max(0,y));
  const point = (x,y) => X(x)+Y(y)*W;
  const rgb = [new Float32Array(N),new Float32Array(N),new Float32Array(N)];
  const light = new Float32Array(N), detail=new Float32Array(N), selected=new Uint8Array(N);
  const distance=(i,c)=>Math.abs(rgb[0][i]-c[0])*.3+Math.abs(rgb[1][i]-c[1])*.5+Math.abs(rgb[2][i]-c[2])*.2;
  let seed=1847;
  const random = () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  // Subsample only for estimation. Rendering retains the source resolution.
  for (let y=0;y<h;y+=step) for(let x=0;x<w;x+=step) {
    const i=x/step+y/step*W;
    let n=0;
    for(let j=y;j<Math.min(h,y+step);j++) for(let k=x;k<Math.min(w,x+step);k++) {
      const o=j*w+k;
      for(let c=0;c<3;c++) rgb[c][i]+=src[o*4+c];
      if(brush && brush[o]) selected[i]=1;
      n++;
    }
    for(const plane of rgb) plane[i]/=n;
    light[i]=rgb[0][i]*.299+rgb[1][i]*.587+rgb[2][i]*.114;
  }
  for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
    const i=x+y*W;
    detail[i]=(Math.abs(light[point(x-1,y)]-light[point(x+1,y)])+Math.abs(light[point(x,y-1)]-light[point(x,y+1)]))*.5;
  }
  const weight = new Float32Array(N), region = new Float32Array(N);
  const zone = (x,y) => {
    const v=y/H, u=x/W;
    if(scope==='floor') return sat((v-.48)*6);
    if(scope==='ceiling') return sat((.41-v)*8);
    if(scope==='wall') return sat((.84-v)*7)*sat((v+.04)*11);
    if(scope==='front') return .85;
    return (.95-.48*v)*(.65+.35*Math.sin(Math.PI*u));
  };
  // Estimate the most common low-texture finish on the target plane. For a
  // painted mask, only learn from the unmasked band around the brush strokes.
  let ring;
  if(brush){
    ring = new Uint16Array(N).fill(60000);
    for(let i=0;i<N;i++)ring[i]=selected[i]?0:Math.min(i%W?ring[i-1]:60000, i>=W?ring[i-W]:60000)+1;
    for(let i=N-1;i>=0;i--)ring[i]=Math.min(ring[i],(i%W<W-1?ring[i+1]:60000)+1,(i<N-W?ring[i+W]:60000)+1);
  }
  const hist = new Float64Array(32*32*32);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const i=x+W*y;
    if(brush && (selected[i] || ring[i]>21))continue;
    const s=brush?1/(1+ring[i]*.09):zone(x,y)*(.3+.7*sat((light[i]-30)/110));
    if(s<=0) continue;
    weight[i]=s/(1+.16*detail[i]);
    const r=rgb[0][i]>>3,g=rgb[1][i]>>3,b=rgb[2][i]>>3;
    hist[(r*32+g)*32+b]+=weight[i];
  }
  let max=0, centre=[];
  for(let i=0;i<hist.length;i++){
    if(!hist[i]) continue;
    const r=i>>10,g=(i>>5)&31,b=i&31;
    let score=0;
    for(let dr=Math.max(0,r-2);dr<=Math.min(31,r+2);dr++)
      for(let dg=Math.max(0,g-2);dg<=Math.min(31,g+2);dg++)
        for(let db=Math.max(0,b-2);db<=Math.min(31,b+2);db++)
          score+=hist[(dr*32+dg)*32+db]/(1+((dr-r)**2+(dg-g)**2+(db-b)**2)*.16);
    if(score>max){max=score;centre=[r*8+4,g*8+4,b*8+4]}
  }
  if(!centre.length) throw Error('请在涂抹区域周围留出一圈完好表面。');
  const samples=[];
  for(let i=0;i<N;i++) {
    const d=distance(i,centre);
    const clean=sat((35-d)/19)*sat((15-detail[i])/12);
    if(weight[i] && clean>.15 && random()<clean*weight[i]*1.8) samples.push(i);
    region[i]=clean;
  }
  if(samples.length<8) throw Error('周围可参考的区域太少，请缩小涂抹范围后重试。');
  progress('正在学习表面颜色和光照');
  // Fully connected tanh network, 6 -> 24 -> 3. Online stochastic gradient
  // descent with Huber loss limits the impact of stains and isolated shadows.
  const units=24, input=6;
  const a=new Float32Array(units*input), b=new Float32Array(units*3);
  const features=new Float32Array(input), z=new Float32Array(units), prediction=new Float32Array(3);
  for(let i=0;i<a.length;i++)a[i]=(random()-.5)*1.6;
  for(let i=0;i<b.length;i++)b[i]=(random()-.5)*.09;
  function predict(x,y) {
    features[0]=x; features[1]=y; features[2]=x*y;
    features[3]=x*x; features[4]=y*y; features[5]=1;
    prediction.fill(0);
    for(let j=0;j<units;j++){
      let value=0;
      for(let k=0;k<input;k++)value+=a[j*input+k]*features[k];
      const act=z[j]=Math.tanh(value);
      for(let c=0;c<3;c++)prediction[c]+=b[j*3+c]*act;
    }
  }
  const error=new Float32Array(3);
  for(let n=0;n<16500;n++){
    const i=samples[(random()*samples.length)|0];
    predict(2*(i%W)/W-1,2*Math.floor(i/W)/H-1);
    const eta=.011*(1-.96*n/16500);
    for(let c=0;c<3;c++) error[c]=eta*Math.max(-.42,Math.min(.42,prediction[c]-(rgb[c][i]-centre[c])/24));
    for(let j=0;j<units;j++){
      let dz=0;
      for(let c=0;c<3;c++){dz+=error[c]*b[3*j+c];b[3*j+c]-=error[c]*z[j]}
      dz*=1-z[j]*z[j];
      for(let k=0;k<input;k++)a[j*input+k]-=dz*features[k];
    }
  }
  const surface=rgb.map(()=>new Float32Array(N));
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    predict(2*x/W-1,2*y/H-1);
    for(let c=0;c<3;c++)surface[c][x+y*W]=centre[c]+24*prediction[c];
  }
  progress('正在重建受损区域');
  // Fast square neighbourhood means at three scales.
  function box(values,r) {
    const tmp=new Float32Array(N), result=new Float32Array(N);
    for(let y=0;y<H;y++) {
      let total=0;
      for(let x=-r;x<=r;x++)total+=values[point(x,y)];
      for(let x=0;x<W;x++){
        tmp[y*W+x]=total/(2*r+1);
        total+=values[point(x+r+1,y)]-values[point(x-r,y)];
      }
    }
    for(let x=0;x<W;x++) {
      let total=0;
      for(let y=-r;y<=r;y++)total+=tmp[point(x,y)];
      for(let y=0;y<H;y++){
        result[y*W+x]=total/(2*r+1);
        total+=tmp[point(x,y+r+1)]-tmp[point(x,y-r)];
      }
    }
    return result;
  }
  const near=box(region,4), mid=box(region,14), far=box(region,35);
  // Find prolonged horizontal boundaries below a wall (sofa backs, worktops,
  // baseboards). Do not extrapolate the wall finish onto furniture below it.
  let lower=H, strongest=.15;
  if(!brush && (scope==='auto'||scope==='wall')){
    for(let y=Math.floor(H*.43);y<H-4;y++){
      let edge=0;
      for(let x=0;x<W;x++){
        const i=x+y*W;
        const d=light[i-2*W]-light[i+W];
        edge+=sat((d-6)/12)*sat((far[i-7*W]-.06)*4);
      }
      if(edge/W>strongest){lower=y;strongest=edge/W}
    }
  }
  const object=new Float32Array(N);
  for(let i=0;i<N;i++){
    const delta=surface[1][i]-rgb[1][i];
    const green=rgb[1][i]-rgb[0][i]-(centre[1]-centre[0]);
    object[i]=Math.max(sat((delta-119)/18),sat((green-18)/14));
  }
  const block=box(object,3), largeBlock=box(object,8);
  const support=new Float32Array(N);
  for(let i=0;i<N;i++){
    const x=i%W,y=Math.floor(i/W),d=Math.abs(rgb[1][i]-surface[1][i]);
    const chroma=Math.abs((rgb[0][i]-rgb[2][i])-(surface[0][i]-surface[2][i]));
    if(brush) {support[i]=selected[i];continue}
    let envelope=Math.max(sat((near[i]-.18)*3.4),sat((mid[i]-.23)*4),sat((far[i]-.22)*5));
    // Recover thin cracks on either side of a smooth surface.
    const tied = Math.max(Math.min(near[point(x-5,y)],near[point(x+5,y)]),Math.min(near[point(x,y-5)],near[point(x,y+5)]));
    envelope=Math.max(envelope,sat((tied-.38)*3));
    const spatial=sat(zone(x,y)*3)*sat((lower-y)/2);
    const tonal=sat((125-d)/30)*sat((70-chroma)/20);
    const protect=sat((80-detail[i])/28);
    const guard=sat(1-block[i]*20)*sat(1-largeBlock[i]*11);
    const confidence=envelope*spatial*tonal*Math.max(protect,sat((tied-.45)*5))*guard;
    // Preserve large bright highlights. Remove darker blemishes surrounded by
    // intact plaster; ordinary local variation retains some original shading.
    const defect=sat((surface[1][i]-rgb[1][i]+1.5)/13+detail[i]/22+chroma/36);
    support[i]=confidence*(colour?1:Math.max(.28,defect));
  }
  const maskSoft=box(support,1);
  const residuals=[];
  for(let c=0;c<3;c++){
    const residual=new Float32Array(N), confidence=new Float32Array(N);
    for(let i=0;i<N;i++){
      const delta=rgb[c][i]-surface[c][i];
      confidence[i]=(brush ? 1-selected[i] : region[i]) * sat((36-Math.abs(delta))/20);
      residual[i]=delta*confidence[i];
    }
    const num=box(residual,5),den=box(confidence,5);
    for(let i=0;i<N;i++)num[i]/=(den[i]+.035);
    residuals.push(num);
  }
  function sample(v,i,right,down,diag,tx,ty) {
    return (v[i]*(1-tx)+v[right]*tx)*(1-ty)+(v[down]*(1-tx)+v[diag]*tx)*ty;
  }
  let changed=0;
  const mean=.299*centre[0]+.587*centre[1]+.114*centre[2];
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const p=x+y*w;
    if(brush && !brush[p])continue;
    const u=Math.max(0,(x+.5)/step-.5),v=Math.max(0,(y+.5)/step-.5),xx=u|0,yy=v|0;
    const i=point(xx,yy),right=point(xx+1,yy),down=point(xx,yy+1),diag=point(xx+1,yy+1);
    const interp = plane => sample(plane,i,right,down,diag,u-xx,v-yy);
    let alpha=brush?Math.min(1,brush[p]/215):Math.min(1,.6*support[i]+.65*interp(maskSoft));
    if(!brush){
      const delta=surface[1][i]-src[p*4+1];
      alpha*=sat((145-delta)/18)*sat((delta+43)/23)*sat((lower-v)/1.2);
      if(delta>23 && support[i]>.3 && block[i]<.01) alpha=Math.max(alpha,sat((140-delta)/22)*sat((lower-v)/1.2)*sat(support[i]*2));
    }
    if(alpha<.025)continue;
    const noise=(random()+random()-1)*3.3;
    let amount=0;
    for(let c=0;c<3;c++){
      const k=p*4+c;
      const base=interp(surface[c])+interp(residuals[c])*(brush?1:.64);
      const painted=colour ? base-centre[c]+colour[c]*(.48+.52*mean/232) : base;
      out[k]=src[k]*(1-alpha)+(painted+noise)*alpha;
      amount+=Math.abs(src[k]-out[k]);
    }
    if(amount>12)changed++;
  }
  if(!brush && changed<count*.0006)throw Error('未找到明显的受损区域。请选择「局部涂抹」，标出需要修补的地方。');
  return out;
}
if(typeof self!=='undefined' && typeof document==='undefined'){
  self.onmessage=({data})=>{
    try{
      const result=restore(data,stage=>self.postMessage({stage}));
      self.postMessage({result:result.buffer},[result.buffer]);
    }catch(e){self.postMessage({error:e.message || '生成失败，请重新选择照片。'})}
  };
}
export { restore };
