import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root=process.cwd();
const mime={
  ".html":"text/html; charset=utf-8",
  ".js":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8",
  ".json":"application/json; charset=utf-8",
  ".svg":"image/svg+xml",
  ".png":"image/png",
  ".jpg":"image/jpeg",
  ".jpeg":"image/jpeg",
  ".webp":"image/webp"
};

const server=http.createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
    const relative=pathname==="/"?"index.html":pathname.replace(/^\/+/,"");
    let file=path.resolve(root,relative);
    if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end("Forbidden");return;}
    const stat=await fs.stat(file);
    if(stat.isDirectory())file=path.join(file,"index.html");
    const body=await fs.readFile(file);
    res.writeHead(200,{"content-type":mime[path.extname(file)]||"application/octet-stream","cache-control":"no-store"});
    res.end(body);
  }catch{
    res.writeHead(404);res.end("Not found");
  }
});

await new Promise(resolve=>server.listen(4173,"127.0.0.1",resolve));
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:1365,height:900}});
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("http://127.0.0.1:4173/index.html",{waitUntil:"domcontentloaded"});
  await page.locator("#guestGate").waitFor({state:"visible",timeout:15000});
  if(!(await page.locator("#guestGate").innerText()).includes("BEM-VINDO AO VIBEHUB"))
    throw new Error("A página inicial não apresentou o ecrã de boas-vindas.");

  await page.getByRole("button",{name:"Entrar"}).click();
  await page.locator("#loginEmail").waitFor({state:"visible",timeout:5000});
  const loginWidth=await page.locator("#modalCard").evaluate(el=>el.getBoundingClientRect().width);
  if(loginWidth>1365)throw new Error("A janela de login ultrapassa a largura do ecrã.");

  await page.keyboard.press("Escape");
  await page.locator("#modal").waitFor({state:"hidden",timeout:5000});
  await page.getByRole("button",{name:"Criar conta"}).click();
  await page.locator("#signupName").waitFor({state:"visible",timeout:5000});

  await page.setViewportSize({width:390,height:844});
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#guestGate").waitFor({state:"visible",timeout:15000});
  const mobile=await page.evaluate(()=>({
    viewport:window.innerWidth,
    document:document.documentElement.scrollWidth,
    guest:document.querySelector("#guestGate")?.getBoundingClientRect().width||0
  }));
  if(mobile.document>mobile.viewport+1)
    throw new Error("A página inicial tem scroll horizontal no telemóvel: "+JSON.stringify(mobile));
  if(mobile.guest>mobile.viewport+1)
    throw new Error("O ecrã de boas-vindas excede a largura do telemóvel.");

  if(errors.length)throw new Error("Erros JavaScript no navegador: "+errors.join(" | "));
  console.log("Browser smoke checks concluídos: início, login, registo e viewport móvel 390px.");
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
