(()=>{"use strict";
const db=window.vibeSupabase,$=id=>document.getElementById(id);
const say=(t,bad=false)=>{const e=$("socialSettingsMessage");if(e){e.textContent=t;e.style.color=bad?"#ff8c97":"";}};
let user=null;
const prefs=["likes","comments","follows","messages","mentions"];
async function session(){const s=await window.vibeSession?.();user=s?.user||null;if(!user)throw new Error("Inicia sessão para gerir estas definições.");}
function checked(id){return !!$(id)?.checked;}
async function loadLists(table,owner,containerId,label){const box=$(containerId);box.textContent="A carregar…";const {data,error}=await db.from(table).select(owner==="blocker_id"?"blocked_id":"muted_id").eq(owner,user.id).order("created_at",{ascending:false});if(error)throw error;const ids=(data||[]).map(x=>x[owner==="blocker_id"?"blocked_id":"muted_id"]);if(!ids.length){box.textContent="Não tens contas "+label+".";return;}const p=await db.from("profiles").select("id,username,display_name,name").in("id",ids);if(p.error)throw p.error;box.innerHTML=(p.data||[]).map(x=>{const id=String(x.id);const name=x.display_name||x.name||x.username||"Utilizador";return '<div class="event-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px"><span>'+escapeHtml(name)+' · @'+escapeHtml(x.username||"")+'</span><button class="btn ghost" type="button" data-remove="'+id+'" data-table="'+table+'">'+(table==="user_blocks"?"Desbloquear":"Deixar de silenciar")+'</button></div>';}).join("");}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function load(){try{if(!db)throw new Error("Serviço indisponível.");await session();const {data,error}=await db.from("account_settings").select("*").eq("user_id",user.id).maybeSingle();if(error)throw error;const x=data||{};$("privacyMode").checked=!!x.is_private;$("dmPermission").value=x.dm_permission||"following";$("commentPermission").value=x.comment_permission||"everyone";const n=x.notification_preferences||{};prefs.forEach(k=>{const el=$("notify_"+k);if(el)el.checked=n[k]!==false;});await Promise.all([loadLists("user_blocks","blocker_id","blockedList","bloqueadas"),loadLists("user_mutes","muter_id","mutedList","silenciadas")]);say("");}catch(e){say(e.message||"Não foi possível carregar as definições.",true);}}
$("socialSettingsForm").addEventListener("submit",async e=>{e.preventDefault();try{await session();const current={};prefs.forEach(k=>current[k]=checked("notify_"+k));const payload={user_id:user.id,is_private:checked("privacyMode"),dm_permission:$("dmPermission").value,comment_permission:$("commentPermission").value,notification_preferences:current,updated_at:new Date().toISOString()};const {error}=await db.from("account_settings").upsert(payload,{onConflict:"user_id"});if(error)throw error;say("Preferências guardadas.");}catch(e){say(e.message||"Não foi possível guardar.",true);}});
document.addEventListener("click",async e=>{const b=e.target.closest("[data-remove][data-table]");if(!b)return;try{const table=b.dataset.table,owner=table==="user_blocks"?"blocker_id":"muter_id",target=table==="user_blocks"?"blocked_id":"muted_id";const {error}=await db.from(table).delete().eq(owner,user.id).eq(target,b.dataset.remove);if(error)throw error;await loadLists(table,owner,table==="user_blocks"?"blockedList":"mutedList",table==="user_blocks"?"bloqueadas":"silenciadas");say("Lista atualizada.");}catch(err){say(err.message||"Não foi possível atualizar a lista.",true);}});

const emailForm=$("emailForm");
emailForm?.addEventListener("submit",async e=>{
 e.preventDefault();
 const msg=$("emailMessage"),button=emailForm.querySelector("button[type=submit]");
 try{
  await session();
  const email=$("newEmail").value.trim();
  if(!email)throw new Error("Introduz um endereço de email válido.");
  button.disabled=true;msg.textContent="A enviar pedido de confirmação…";
  const {error}=await db.auth.updateUser({email},{emailRedirectTo:window.location.origin+"/editar-definicoes.html"});
  if(error)throw error;
  msg.textContent="Pedido enviado. Confirma a alteração através do email que o Supabase te enviar.";
 }catch(err){msg.textContent=err.message||"Não foi possível pedir a alteração.";msg.style.color="#ff8c97";}
 finally{button.disabled=false;}
});
$("usernameForm")?.addEventListener("submit",async e=>{
 e.preventDefault();
 const msg=$("usernameMessage"),button=$("usernameForm").querySelector("button[type=submit]");
 try{
  await session();
  const username=$("newUsername").value.trim().replace(/^@/,"").toLowerCase();
  button.disabled=true;msg.textContent="A atualizar…";msg.style.color="";
  const {data,error}=await db.rpc("vh_change_username",{p_username:username});
  if(error)throw error;
  msg.textContent="Nome de utilizador alterado para @"+(data||username)+".";
  $("newUsername").value="";
 }catch(err){msg.textContent=err.message||"Não foi possível alterar o nome.";msg.style.color="#ff8c97";}
 finally{button.disabled=false;}
});

load();
})();