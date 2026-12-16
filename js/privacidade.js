(()=>{
"use strict";
const db=window.vibeSupabase,$=id=>document.getElementById(id);
let user=null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const name=p=>p?.display_name||p?.name||p?.username||"Utilizador";
const avatar=p=>p?.avatar_url?'<img class="vh-privacy-avatar" src="'+esc(p.avatar_url)+'" alt="">':'<span class="vh-privacy-avatar">'+esc(name(p).trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V")+'</span>';
function renderList(id,rows,profiles,type){
 const box=$(id),map=new Map((profiles||[]).map(p=>[String(p.id),p]));
 if(!rows.length){box.innerHTML='<p class="vh-privacy-empty">Não tens contas '+(type==="block"?"bloqueadas":"silenciadas")+'.</p>';return;}
 box.innerHTML=rows.map(row=>{
  const target=String(type==="block"?row.blocked_id:row.muted_id),p=map.get(target)||{};
  const action=type==="block"?"Desbloquear":"Retirar silêncio";
  return '<div class="vh-privacy-person">'+avatar(p)+'<div class="vh-privacy-meta"><strong>'+esc(name(p))+'</strong><small>'+(p.username?"@"+esc(String(p.username).replace(/^@/,"")):"Conta VibeHub")+'</small></div><button class="vh-privacy-action" type="button" data-remove-type="'+type+'" data-remove-id="'+esc(target)+'">'+action+'</button></div>';
 }).join("");
}
async function load(){
 const status=$("privacyStatus");
 try{
  const session=await window.vibeSession();user=session?.user||null;
  if(!user){status.textContent="Inicia sessão para gerir as tuas listas.";return;}
  const [b,m]=await Promise.all([
   db.from("user_blocks").select("blocked_id").eq("blocker_id",user.id),
   db.from("user_mutes").select("muted_id").eq("muter_id",user.id)
  ]);
  if(b.error)throw b.error;if(m.error)throw m.error;
  const blocked=b.data||[],muted=m.data||[];
  const ids=[...new Set([...blocked.map(x=>String(x.blocked_id)),...muted.map(x=>String(x.muted_id))])];
  let profiles=[];
  if(ids.length){const p=await db.from("profiles").select("id,display_name,name,username,avatar_url").in("id",ids);if(p.error)throw p.error;profiles=p.data||[];}
  renderList("blockedList",blocked,profiles,"block");renderList("mutedList",muted,profiles,"mute");
  status.textContent="As alterações são guardadas automaticamente.";
 }catch(e){console.warn("Privacidade:",e);status.textContent="Não foi possível carregar as listas. Atualiza a página e tenta novamente.";}
}
document.addEventListener("click",async event=>{
 const button=event.target.closest("[data-remove-type]");if(!button||!user)return;
 const type=button.dataset.removeType,id=button.dataset.removeId;
 button.disabled=true;button.textContent="A atualizar…";
 try{
  const result=type==="block"
   ?await db.from("user_blocks").delete().eq("blocker_id",user.id).eq("blocked_id",id)
   :await db.from("user_mutes").delete().eq("muter_id",user.id).eq("muted_id",id);
  if(result.error)throw result.error;
  await load();
 }catch(e){console.warn("Atualizar privacidade:",e);button.disabled=false;button.textContent=type==="block"?"Desbloquear":"Retirar silêncio";$("privacyStatus").textContent="Não foi possível concluir. Tenta novamente.";}
});
if(db)load();else $("privacyStatus").textContent="Não foi possível ligar ao serviço.";
})();