const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
fs.mkdirSync("work",{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:910},permissions:["camera"],acceptDownloads:true});
    p.setDefaultTimeout(8000);
    const errors=[];
    p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
    p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,240))});
    p.on('request',r=>{if(r.method()==='POST')console.log('POST',r.url())});
    const select=t=>p.getByRole("button",{name:t,exact:true});
    const shot=async n=>{await p.waitForTimeout(250);await p.screenshot({path:"work/"+n+".png",fullPage:true})};
    // Exercise the exact offline distribution without external HTTP access.
    if(!process.env.TEST_URL && fs.existsSync("standalone/index.html")){
      await p.route("**/*",async route=>{
        const url=new URL(route.request().url());
        if(url.origin!=="https://appassets.androidplatform.net")return route.abort();
        const name=url.pathname==="/"?"index.html":url.pathname.slice(1);
        if(!/^[a-z0-9_.-]+$/i.test(name))return route.abort();
        return route.fulfill({path:path.resolve("standalone",name)});
      });
    }
    const address=process.env.TEST_URL||(fs.existsSync("standalone/index.html")?"https://appassets.androidplatform.net/":"http://127.0.0.1:4317/");
    await p.goto(address,{waitUntil:"networkidle",timeout:45000});
    await shot("desktop");
    await p.setViewportSize({width:390,height:844});
    await shot('mobile');
    await p.setViewportSize({width:1280,height:800});
    await shot('laptop');
    await select("全屏预览").click();await shot("full");await p.keyboard.press("Escape");
    await select("局部涂抹").click();
    await p.locator("canvas").click({position:{x:95,y:100}});
    await select("生成修缮效果图").click();
    await p.locator(".compareRange").waitFor();
    await select("重置").click();
    await select("现场拍照").click();await select("拍照").click();
    await p.locator(".chosen").waitFor();console.log("camera OK");
    await p.locator('input[type=file]').first().setInputFiles(path.resolve("public/before.webp"));
    await p.getByText('1536 × 1024 px').waitFor();
    await select("生成修缮效果图").click();
    await p.locator(".compareRange").waitFor({timeout:18000});await shot("result");
    const slider=p.locator(".compareRange");
    await slider.focus();await slider.press("ArrowRight");assert.equal(await slider.inputValue(),"51");
    await select("局部涂抹").click();
    const bounds=await p.locator('canvas').boundingBox();
    async function draw(){await p.mouse.move(bounds.x+bounds.width*.21,bounds.y+bounds.height*.3);await p.mouse.down();await p.mouse.move(bounds.x+bounds.width*.44,bounds.y+bounds.height*.4,{steps:16});await p.mouse.up()}
    await draw();await select("撤销").click();assert.equal(await select("撤销").isDisabled(),true);
    await draw();await shot("brush");
    await select("生成修缮效果图").click();await slider.waitFor();await shot("masked");
    await select("保存案例").click();await p.locator("dialog input").fill("现场 · 测试");
    await p.locator("dialog button[type=submit]").click();await p.locator("dialog").waitFor({state:"hidden"});
    await p.reload({waitUntil:"networkidle"});await select("我的案例").click();await p.getByText("现场 · 测试").click();
    await select("导出图片").click();await p.getByText("修缮前后对比图").click();await p.locator("dialog img").waitFor();
    const dl=p.waitForEvent("download");await p.getByRole("link",{name:"下载图片"}).click();await (await dl).saveAs("work/export.jpg");assert.ok(fs.statSync("work/export.jpg").size>100000);
    await select("关闭").click();await select("我的案例").click();await select("删除现场 · 测试").click();await select("删除").click();
    await p.getByText("还没有保存的案例").waitFor();
    await select("返回工作台").click();await select("重置").click();await select("重置").last().click();
    await p.setViewportSize({width:375,height:820});
    await p.locator('input[type=file]').first().setInputFiles({name:'photo.jpg',mimeType:'image/jpeg',buffer:await require('sharp')('public/before.webp').rotate(90).jpeg().toBuffer()});
    await p.locator(".chosen").waitFor();await shot('portrait');
    await select('墙面').click();await select('米白').click();await select('生成修缮效果图').click();await slider.waitFor();await shot('portrait-result');
    for(let width of [320,375,412,670,768,920,1024,1366]){
      await p.setViewportSize({width,height:812});const extra=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.equal(extra,0,'extra width '+width);
    }
    assert.deepEqual(errors,[]);
    console.log("Auto, brush, before/after, save, reload, delete, export, mobile portrait and responsiveness OK");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
