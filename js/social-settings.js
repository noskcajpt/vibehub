(()=>{"use strict";
const db=window.vibeSupabase,$=id=>document.getElementById(id);
const say=(t,bad=false)=>{const e=$("socialSettingsMessage");if(e){e.textContent=t;e.style.color=bad?"#ff8c97":"";}};
let user=null;
const prefs=["likes","comments","follows","messages","mentions"];
async function session(){const s=await window.vibeSession?.();user=s?.user||null;if(!user)throw new Error("Inicia sessão para gerir estas definições.");}
function checked(id){return !!$(id)?.checked;}
async function loadLists(table,owner,containerId,label){const box=$(containerId);box.textContent="A carregar…";const {data,error}=await db.from(table).select(owner==="blocker_id"?"blocked_id":"muted_id").eq(owner,user.id).order("created_at",{ascending:false});if(error)throw error;const ids=(data||[]).map(x=>x[owner==="blocker_id"?"blocked_id":"muted_id"]);if(!ids.length){box.textContent="Não tens contas "+label+".";return;}const p=await db.from("profiles").select("id,username,display_name,name").in("id",ids);if(p.error)throw p.error;box.innerHTML=(p.data||[]).map(x=>{const id=String(x.id);const name=x.display_name||x.name||x.username||"Utilizador";return '<div class="event-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px"><span>'+escapeHtml(name)+' · @'+escapeHtml(x.username||"")+'</span><button class="btn ghost" type="button" data-remove="'+id+'" data-table="'+table+'">'+(table==="user_blocks"?"Desbloquear":"Deixar de silenciar")+'</button></div>';}).join("");}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function migratePrivateFiles(){
 const ownerId=String(user?.id||"");if(!ownerId)throw new Error("Sessão não encontrada.");
 const [posts,stories]=await Promise.all([
  db.from("posts").select("id,creator_id,media_url").eq("creator_id",ownerId),
  db.from("stories").select("id,user_id,media_url").eq("user_id",ownerId)
 ]);
 if(posts.error)throw posts.error;if(stories.error)throw stories.error;
 for(const [table,owner,rows] of [["posts","creator_id",posts.data||[]],["stories","user_id",stories.data||[]]]){
  for(const row of rows){
   const value=String(row.media_url||"");
   if(value.startsWith("private:")){const privatePath=value.slice(8);if(privatePath.startsWith(ownerId+"/")){const privateFile=await db.storage.from("private-media").createSignedUrl(privatePath,60);if(!privateFile.error){const cleanup=await db.storage.from("media").remove([privatePath]);if(cleanup.error)throw cleanup.error;}}continue;}
   if(!value.startsWith("http"))continue;
   let path="";try{const url=new URL(value),marker="/storage/v1/object/public/media/",index=url.pathname.indexOf(marker);if(index<0||url.hostname!=="nxurfosepxatjsbfqnks.supabase.co")continue;path=decodeURIComponent(url.pathname.slice(index+marker.length));}catch(_){continue;}
   if(!path.startsWith(ownerId+"/"))continue;
   const existing=await db.storage.from("private-media").createSignedUrl(path,60);
   if(existing.error){const copied=await db.storage.from("media").copy(path,path,{destinationBucket:"private-media"});if(copied.error)throw copied.error;}
   const updated=await db.from(table).update({media_url:"private:"+path}).eq("id",row.id).eq(owner,ownerId);if(updated.error)throw updated.error;
   const removed=await db.storage.from("media").remove([path]);if(removed.error)throw removed.error;
  }
 }
}
async function load(){try{if(!db)throw new Error("Serviço indisponível.");await session();const {data,error}=await db.from("account_settings").select("*").eq("user_id",user.id).maybeSingle();if(error)throw error;const x=data||{};$("privacyMode").checked=!!x.is_private;$("dmPermission").value=x.dm_permission||"following";$("commentPermission").value=x.comment_permission||"everyone";const n=x.notification_preferences||{};prefs.forEach(k=>{const el=$("notify_"+k);if(el)el.checked=n[k]!==false;});await Promise.all([loadLists("user_blocks","blocker_id","blockedList","bloqueadas"),loadLists("user_mutes","muter_id","mutedList","silenciadas")]);say("");}catch(e){say(e.message||"Não foi possível carregar as definições.",true);}}
$("socialSettingsForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]');if(button?.disabled)return;if(button){button.disabled=true;button.textContent="A guardar…";}try{await session();const dm=$("dmPermission").value,comments=$("commentPermission").value;if(!["everyone","following","nobody"].includes(dm)||!["everyone","followers","nobody"].includes(comments))throw new Error("Escolhe opções de privacidade válidas.");const current={};prefs.forEach(k=>current[k]=checked("notify_"+k));const payload={user_id:user.id,is_private:checked("privacyMode"),dm_permission:dm,comment_permission:comments,notification_preferences:current,updated_at:new Date().toISOString()};const {error}=await db.from("account_settings").upsert(payload,{onConflict:"user_id"});if(error)throw error;if(payload.is_private){try{await migratePrivateFiles();say("Preferências guardadas. Os ficheiros da conta privada foram protegidos.");}catch(mediaError){console.error("Migração de mídia privada:",mediaError);say("Privacidade guardada, mas alguns ficheiros antigos ainda precisam de ser protegidos. Entra no feed e tenta novamente.",true);}}else say("Preferências guardadas.");}catch(e){say(e.message||"Não foi possível guardar.",true);}finally{if(button){button.disabled=false;button.textContent="Guardar preferências";}}});
document.addEventListener("click",async e=>{const b=e.target.closest("[data-remove][data-table]");if(!b)return;try{const table=b.dataset.table,owner=table==="user_blocks"?"blocker_id":"muter_id",target=table==="user_blocks"?"blocked_id":"muted_id";const {error}=await db.from(table).delete().eq(owner,user.id).eq(target,b.dataset.remove);if(error)throw error;await loadLists(table,owner,table==="user_blocks"?"blockedList":"mutedList",table==="user_blocks"?"bloqueadas":"silenciadas");say("Lista atualizada.");}catch(err){say(err.message||"Não foi possível atualizar a lista.",true);}});

$("usernameForm")?.addEventListener("submit",async e=>{
 e.preventDefault();
 const form=e.currentTarget,msg=$("usernameMessage"),button=form.querySelector("button[type=submit]"),field=$("newUsername");
 if(button.disabled)return;
 const username=field.value.trim().replace(/^@/,"").toLowerCase();
 if(!/^[a-z0-9_]{3,24}$/.test(username)){
  field.setCustomValidity("Usa 3 a 24 caracteres: letras, números ou underscore.");
  field.reportValidity();field.setCustomValidity("");return;
 }
 button.disabled=true;const original=button.textContent;button.textContent="A atualizar…";
 msg.textContent="A atualizar…";msg.style.color="";
 try{
  await session();
  const {data,error}=await db.rpc("vh_change_username",{p_username:username});
  if(error)throw error;
  msg.textContent="Nome de utilizador alterado para @"+(data||username)+".";
  field.value="";
 }catch(err){msg.textContent=err.message||"Não foi possível alterar o nome.";msg.style.color="#ff8c97";}
 finally{button.disabled=false;button.textContent=original;}
});

load();
})();