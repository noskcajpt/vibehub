(()=>{"use strict";
const db=window.vibeSupabase;
const session=async()=>{const s=await window.vibeSession?.();return s?.user||null;};
const toast=t=>{let el=document.getElementById("toast");if(el){el.textContent=t;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2200);}else alert(t);};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
async function toggleBookmark(postId,button,user){
 const q=db.from("bookmarks");
 const {data,error}=await q.select("post_id").eq("user_id",user.id).eq("post_id",postId).maybeSingle();
 if(error)throw error;
 if(data){const r=await q.delete().eq("user_id",user.id).eq("post_id",postId);if(r.error)throw r.error;button.textContent="Guardar";button.dataset.saved="0";toast("Removido dos guardados.");}
 else{const r=await q.insert({user_id:user.id,post_id:postId});if(r.error)throw r.error;button.textContent="Guardado";button.dataset.saved="1";toast("Publicação guardada.");}
}
async function repost(postId,user,button){
 const {error}=await db.from("post_reposts").insert({user_id:user.id,post_id:postId});
 if(error&&error.code!=="23505")throw error;
 if(button){button.textContent="Repostado";button.dataset.reposted="1";}
 toast(error?"Já tinhas repostado esta publicação.":"Publicação repostada no teu perfil.");
}
async function report(postId,user){
 const reason=prompt("Motivo da denúncia: spam, assédio, discurso de ódio, conteúdo sexual, violência, fraude, menor em risco ou outro.");
 if(!reason)return;
 const allowed=["spam","harassment","hate","nudity","violence","fraud","underage","other"];
 const map={"spam":"spam","assédio":"harassment","assedio":"harassment","discurso de ódio":"hate","conteúdo sexual":"nudity","violência":"violence","fraude":"fraud","menor em risco":"underage","outro":"other"};
 const value=map[reason.trim().toLowerCase()]||reason.trim().toLowerCase();
 if(!allowed.includes(value)){toast("Escolhe um dos motivos indicados.");return;}
 const {error}=await db.from("content_reports").insert({reporter_id:user.id,target_type:"post",target_id:postId,reason:value});
 if(error)throw error;
 toast("Denúncia enviada à moderação.");
}
async function syncStates(root){
 const cards=[...root.querySelectorAll(".post-card[id^='post-']")].filter(card=>!card.dataset.socialStateReady);
 if(!cards.length)return;
 const user=await session();if(!user)return;
 const ids=cards.map(card=>card.id.slice(5));
 const [saved,reposted]=await Promise.all([
  db.from("bookmarks").select("post_id").eq("user_id",user.id).in("post_id",ids),
  db.from("post_reposts").select("post_id").eq("user_id",user.id).in("post_id",ids)
 ]);
 const savedIds=new Set((saved.data||[]).map(x=>String(x.post_id)));
 const repostedIds=new Set((reposted.data||[]).map(x=>String(x.post_id)));
 cards.forEach(card=>{
  card.dataset.socialStateReady="1";
  const save=card.querySelector('[data-action="save"]'),repost=card.querySelector('[data-action="repost"]');
  if(save&&savedIds.has(card.id.slice(5))){save.textContent="Guardado";save.dataset.saved="1";}
  if(repost&&repostedIds.has(card.id.slice(5))){repost.textContent="Repostado";repost.dataset.reposted="1";}
 });
}
function enhance(root=document){
 root.querySelectorAll(".post-card[id^='post-']").forEach(card=>{
  if(card.dataset.socialActionsReady)return;
  const row=card.querySelector(".actions,.vh-media-actions");if(!row)return;
  card.dataset.socialActionsReady="1";
  const group=document.createElement("span");group.className="vh-extra-social-actions";
  group.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-left:auto";
  group.innerHTML='<button type="button" class="vh-save-post" data-action="save" style="font-size:12px;padding:6px 8px">Guardar</button><button type="button" data-action="repost" style="font-size:12px;padding:6px 8px">Repostar</button><button type="button" data-action="report" style="font-size:12px;padding:6px 8px">Denunciar</button>';
  row.appendChild(group);
 });
 syncStates(root).catch(e=>console.warn("Estados sociais:",e));
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-action]");if(!b)return;
 const card=b.closest(".post-card");if(!card)return;
 e.preventDefault();e.stopPropagation();
 try{
  const user=await session();if(!user){if(typeof openModal==="function")openModal("login");return;}
  const id=card.id.slice(5),action=b.dataset.action;b.disabled=true;
  if(action==="save")await toggleBookmark(id,b,user);
  if(action==="repost"){if(b.dataset.reposted==="1"){toast("Já tinhas repostado esta publicação.");return;}await repost(id,user,b);}
  if(action==="report")await report(id,user);
 }catch(err){console.error("VibeHub social action:",err);toast("Não foi possível concluir. Tenta novamente.");}
 finally{b.disabled=false;}
});
const start=()=>{
 enhance();
 const feed=document.getElementById("feed");
 if(feed)new MutationObserver(()=>enhance(feed)).observe(feed,{childList:true,subtree:true});
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();