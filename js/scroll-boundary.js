(()=>{
 const root=document.documentElement;
 let queued=false;
 function update(){
  queued=false;
  const viewport=window.innerHeight||root.clientHeight;
  const pageHeight=Math.max(root.scrollHeight,document.body?.scrollHeight||0);
  root.classList.toggle("vh-no-page-scroll",pageHeight<=viewport+2);
 }
 function schedule(){
  if(queued)return;
  queued=true;
  requestAnimationFrame(update);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",schedule,{once:true});
 else schedule();
 window.addEventListener("load",schedule,{once:true});
 window.addEventListener("resize",schedule,{passive:true});
 window.addEventListener("orientationchange",schedule,{passive:true});
 if("MutationObserver"in window){
  const observer=new MutationObserver(schedule);
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,characterData:true});
 }
 if("ResizeObserver"in window){
  const observer=new ResizeObserver(schedule);
  if(document.body)observer.observe(document.body);
  observer.observe(root);
 }
})();