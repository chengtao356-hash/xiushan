import {build} from "esbuild";
import {mkdir,cp,writeFile,readFile} from "node:fs/promises";

await mkdir("standalone",{recursive:true});
await cp("public","standalone",{recursive:true});
await build({
  stdin:{contents:'import {createRoot} from "react-dom/client"; import App from "./app/page"; import "./app/globals.css"; createRoot(document.getElementById("root")).render(<App/>);',resolveDir:process.cwd(),loader:"tsx"},
  jsx:"automatic",bundle:true,minify:true,target:"chrome100",
  define:{"process.env.NODE_ENV":'"production"'},outfile:"standalone/app.js"
});
await writeFile("standalone/index.html",`<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#ffffff"><link rel="icon" href="/favicon.svg"><link rel="apple-touch-icon" href="/icon192.png">
<link rel="manifest" href="/manifest.webmanifest"><title>修见 · AI 房屋修缮预览</title><link rel="stylesheet" href="/app.css">
</head><body><div id="root"></div><script src="/app.js" defer></script></body></html>`);
const licenses=await Promise.all(["react","react-dom","lucide-react","scheduler"].map(async key=>key+"\n"+await readFile("node_modules/"+key+"/LICENSE","utf8")));
await writeFile("standalone/NOTICE.txt",licenses.join("\n\n"));
