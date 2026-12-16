import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root=process.cwd();
const errors=[];
const htmlFiles=fs.readdirSync(root).filter(name=>name.endsWith(".html"));
const jsFiles=fs.readdirSync(path.join(root,"js")).filter(name=>name.endsWith(".js"));
const cssFiles=fs.readdirSync(path.join(root,"css")).filter(name=>name.endsWith(".css"));

if(!htmlFiles.includes("index.html")) errors.push("Página principal index.html em falta.");

for(const file of htmlFiles){
  const source=fs.readFileSync(path.join(root,file),"utf8");
  if(!/<meta\s+name=["']viewport["']\s+content=["'][^"']*width=device-width/i.test(source))
    errors.push(file+": meta viewport responsiva em falta.");
  const ids=[...source.matchAll(/\bid=["']([^"']+)["']/g)].map(match=>match[1]);
  const duplicates=[...new Set(ids.filter((id,index)=>ids.indexOf(id)!==index))];
  if(duplicates.length) errors.push(file+": IDs duplicados: "+duplicates.join(", "));
  const refs=[...source.matchAll(/(?:src|href)=["']([^"']+)["']/gi)].map(match=>match[1]);
  for(const ref of refs){
    if(!ref || /^(https?:|data:|mailto:|tel:|javascript:|#|\/\/)/i.test(ref)) continue;
    const clean=decodeURIComponent(ref.split(/[?#]/)[0]);
    if(!clean) continue;
    const target=path.resolve(path.dirname(path.join(root,file)),clean);
    if(!target.startsWith(root+path.sep) && target!==root){errors.push(file+": referência fora do projeto: "+ref);continue;}
    if(!fs.existsSync(target)) errors.push(file+": recurso local em falta: "+ref);
  }
}

for(const file of jsFiles){
  const source=fs.readFileSync(path.join(root,"js",file),"utf8");
  try{new vm.Script(file==="mensagens.js"?"(async()=>{\n"+source+"\n})()":source,{filename:"js/"+file});}
  catch(error){errors.push("JavaScript inválido em "+file+": "+(error.stack||error.message));}
}
for(const file of cssFiles){
  const source=fs.readFileSync(path.join(root,"css",file),"utf8");
  const clean=source.replace(/\/\*[\s\S]*?\*\//g,"").replace(/(["'])(?:\\.|(?!\1)[^\\])*?\1/g,"");
  let depth=0;
  for(const char of clean){
    if(char==="{") depth++;
    if(char==="}") depth--;
    if(depth<0) break;
  }
  if(depth!==0) errors.push("Chavetas CSS desequilibradas em "+file+".");
}

const main=fs.readFileSync(path.join(root,"index.html"),"utf8");
for(const id of ["guestGate","storiesBar","feed","modal","modalCard"])
  if(!main.includes('id="'+id+'"') && !main.includes("id='"+id+"'")) errors.push("index.html: componente principal em falta: "+id);

if(errors.length){
  console.error("VibeHub smoke checks falharam:");
  for(const error of errors) console.error(" - "+error);
  process.exitCode=1;
}else{
  console.log("VibeHub smoke checks concluídos.");
  console.log(htmlFiles.length+" páginas HTML, "+jsFiles.length+" ficheiros JavaScript e "+cssFiles.length+" folhas CSS verificados.");
}
