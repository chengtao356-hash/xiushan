import assert from 'node:assert/strict';
import { restore } from '../public/repair.js';
const width=460,height=320;
const pixels = new Uint8ClampedArray(width*height*4);
const mask = new Uint8Array(width*height);
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const p=y*width+x;
  const crack = Math.abs(x-Math.round(180+Math.sin(y/19)*9))<3 && y>40 && y<220;
  const v=crack?135:202+Math.round(x*.06);
  pixels.set([v+8,v+3,v,255],4*p);
  mask[p]=Math.abs(x-180)<19&&y>33&&y<230?255:0;
}
for(const guided of [true,false]) {
  const out=restore({pixels,width,height,scope:'auto',mask:guided?mask:null});
  let initial=0,repaired=0;
  for(let i=0;i<mask.length;i++){
    if(pixels[i*4]<150){ initial+=Math.abs(221-pixels[i*4]);repaired+=Math.abs(221-out[i*4]) }
    if(guided && !mask[i])for(let j=0;j<4;j++)assert.equal(out[i*4+j],pixels[i*4+j]);
    assert.equal(out[i*4+3],255);
  }
  console.log({guided,initial,repaired});
  assert.ok(repaired<initial*.55);
}
