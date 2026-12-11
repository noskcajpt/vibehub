(()=>{
"use strict";
const db=window.vibeSupabase;
let user=null,selected=null,people=[],sending=false;
let realtimeChannel=null;
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const name=p=>p.display_name||p.name||p.username||"Utilizador";
const initials=p=>name(p).trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"V";
const avatar=p=>p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':esc(initials(p));
const stamp=v=>{if(!v)return "";const d=new Date(v);return Number.isNaN(d.getTime())?"":d.toLocaleString("pt-PT",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});};
function notice(message,isError=false){const el=$("chatNotice");if(el){el.textContent=message;el.style.color=isError?"#ff8c97":"";}}
function renderPeople(){
 const box=$("peopleList");
 box.innerHTML=people.length?people.map(p=>'<button type="button" class="person-row '+(selected?.id===p.id?"active":"")+'" data-person="'+esc(p.id)+'"><span class="avatar">'+avatar(p)+'</span><span class="person-meta"><strong>'+esc(name(p))+'</strong><small>'+(p.username?"@"+esc(p.username.replace(/^@/,"")):"Abrir conversa")+'</small></span></button>').join(""):'<div class="chat-empty">Ainda não tens pessoas para mostrar. Segue alguém na página Explorar.</div>';
}
async function loadPeople(){
 $("peopleList").innerHTML='<div class="chat-empty">A carregar conversas…</div>';
 const [outgoing,incoming,chats]=await Promise.all([
  db.from("follows").select("following_id").eq("follower_id",user.id),
  db.from("follows").select("follower_id").eq("following_id",user.id),
  db.from("messages").select("sender_id,receiver_id").or("sender_id.eq."+user.id+",receiver_id.eq."+user.id).order("created_at",{ascending:false}).limit(200)
 ]);
 const errors=[outgoing.error,incoming.error,chats.error].filter(Boolean);
 const ids=new Set([
  ...(outgoing.data||[]).map(x=>x.following_id),
  ...(incoming.data||[]).map(x=>x.follower_id),
  ...(chats.data||[]).map(x=>String(x.sender_id)===String(user.id)?x.receiver_id:x.sender_id)
 ].filter(id=>id&&String(id)!==String(user.id)).map(String));
 if(ids.size){
  const r=await db.from("profiles").select("id,display_name,name,username,avatar_url").in("id",[...ids]);
  if(r.error){notice("Não foi possível carregar os perfis: "+r.error.message,true);people=[];}
  else people=r.data||[];
 }else people=[];
 people.sort((a,b)=>name(a).localeCompare(name(b),"pt"));
 renderPeople();
 if(errors.length)notice("Algumas conversas ou pessoas não puderam ser carregadas. Verifica as permissões das tabelas follows e messages.",true);
}
function safeAttachmentURL(value){
 try{
  const url=new URL(String(value||""));
  if(url.protocol!=="https:"||url.hostname!=="nxurfosepxatjsbfqnks.supabase.co")return "";
  if(!url.pathname.startsWith("/storage/v1/object/sign/private-messages/"))return "";
  return url.href;
 }catch{return "";}
}
function displayMessage(m){
 const mine=String(m.sender_id)===String(user.id);
 const raw=String(m.content||"");
 const shared=/^__VIBEHUB_POST__/.test(raw);
 const mediaMarker=/^__VIBEHUB_MEDIA__/.test(raw);
 const body=shared?"Publicação partilhada":mediaMarker?"":raw;
 let media="";
 if(m.media_url){
  const url=safeAttachmentURL(m.media_url);
  if(url&&m.media_type==="video")media='<video controls playsinline preload="metadata" src="'+esc(url)+'"></video>';
  else if(url&&m.media_type==="image")media='<a href="'+esc(url)+'" target="_blank" rel="noopener"><img src="'+esc(url)+'" alt="Imagem anexada" loading="lazy"></a>';
  else media='<span class="muted">Anexo indisponível.</span>';
 }
 return '<article class="bubble '+(mine?"me":"")+'">'+(body?'<div>'+esc(body)+'</div>':"")+(media?'<div class="message-attachment">'+media+'</div>':"")+'<time>'+esc(stamp(m.created_at))+'</time></article>';
}
async function loadChat(){
 if(!selected)return;
 $("chatHeader").innerHTML='<button type="button" class="chat-back" id="backToPeople" aria-label="Voltar à lista">← Voltar</button><span class="avatar">'+avatar(selected)+'</span><strong class="chat-person-name">'+esc(name(selected))+'</strong>';
 $("messageInput").disabled=false;$("sendButton").disabled=false;$("attachButton").setAttribute("aria-disabled","false");$("attachButton").setAttribute("tabindex","0");
 $("chatMessages").innerHTML='<div class="chat-empty">A carregar mensagens…</div>';
 const {data,error}=await db.from("messages").select("*").or("and(sender_id.eq."+user.id+",receiver_id.eq."+selected.id+"),and(sender_id.eq."+selected.id+",receiver_id.eq."+user.id+")").order("created_at",{ascending:true}).limit(100);
 if(error){$("chatMessages").innerHTML='<div class="chat-empty">Não foi possível abrir esta conversa. '+esc(error.message)+'</div>';return;}
 for(const message of (data||[])){if(String(message.media_url||"").startsWith("private:")){const path=message.media_url.slice(8);const signed=await db.storage.from("private-messages").createSignedUrl(path,3600);message.media_url=signed.data?.signedUrl||null;}}
 $("chatMessages").innerHTML=data?.length?data.map(displayMessage).join(""):'<div class="chat-empty">Ainda não há mensagens. Envia a primeira!</div>';
 $("chatMessages").scrollTop=$("chatMessages").scrollHeight;
}
$("peopleList").addEventListener("click",e=>{
 const row=e.target.closest("[data-person]");if(!row)return;
 const personId=String(row.dataset.person||"");
 if(!personId)return;
 window.location.href="conversa.html?id="+encodeURIComponent(personId);
});
$("chatHeader").addEventListener("click",e=>{
 const back=e.target.closest("#backToPeople");
 if(!back)return;
 if(new URLSearchParams(window.location.search).has("id")){
  window.location.href="mensagens.html";
  return;
 }
 selected=null;
 $("chatWindow").hidden=true;
 $("chatLayout").classList.remove("chat-open");
 $("messageInput").disabled=true;
 $("sendButton").disabled=true;
 $("attachButton").setAttribute("aria-disabled","true");
 $("attachButton").setAttribute("tabindex","-1");
 $("chatMessages").innerHTML='<div class="chat-empty">Seleciona uma pessoa para abrir a conversa.</div>';
 renderPeople();
});
let selectedFile=null;

$("attachButton").addEventListener("keydown",event=>{
 if(event.key!=="Enter"&&event.key!==" ")return;
 if($("attachButton").getAttribute("aria-disabled")==="true")return;
 event.preventDefault();
 $("attachmentInput").click();
});
$("attachmentInput").addEventListener("change",()=>{
 selectedFile=$("attachmentInput").files?.[0]||null;
 const label=$("selectedAttachment");
 if(!selectedFile){label.hidden=true;label.textContent="";return;}
 if(selectedFile.size>10*1024*1024){notice("O ficheiro ultrapassa o limite de 10 MB.",true);selectedFile=null;$("attachmentInput").value="";label.hidden=true;return;}
 label.textContent="Anexo: "+selectedFile.name+" (toca em Enviar para enviar)";
 label.hidden=false;
});
$("messageForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const content=$("messageInput").value.trim();
 const file=selectedFile;
 if((!content&&!file)||!selected||sending)return;
 const receiver=selected;
 sending=true;
 $("sendButton").disabled=true;
 $("attachButton").setAttribute("aria-disabled","true");
 $("attachButton").setAttribute("tabindex","-1");
 $("sendButton").textContent="A enviar…";
 let uploadedPath=null;
 try{
  let mediaUrl=null,mediaType=null;
  if(file){
   const allowed=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/quicktime","video/webm"];
   if(!allowed.includes(file.type))throw new Error("Formato não suportado. Usa JPG, PNG, WEBP, GIF, MP4, MOV ou WEBM.");
   if(file.size>10*1024*1024)throw new Error("O ficheiro ultrapassa o limite de 10 MB.");
   mediaType=file.type.startsWith("video/")?"video":"image";
   const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90)||"anexo";
   uploadedPath=user.id+"/"+receiver.id+"/chat-"+Date.now()+"-"+safeName;
   const upload=await db.storage.from("private-messages").upload(uploadedPath,file,{upsert:false,contentType:file.type});
   if(upload.error)throw upload.error;
   mediaUrl="private:"+uploadedPath;
  }
  const payload={sender_id:user.id,receiver_id:receiver.id,content:content||(file?"__VIBEHUB_MEDIA__":"")};
  if(mediaUrl){payload.media_url=mediaUrl;payload.media_type=mediaType;}
  const result=await db.from("messages").insert(payload);
  if(result.error)throw result.error;
  $("messageInput").value="";
  $("attachmentInput").value="";
  selectedFile=null;
  $("selectedAttachment").hidden=true;
  $("selectedAttachment").textContent="";
  notice("Mensagem enviada.");
  await loadChat();
 }catch(error){
  if(uploadedPath){
   const cleanup=await db.storage.from("private-messages").remove([uploadedPath]);
   if(cleanup.error)console.warn("Não foi possível limpar o anexo não enviado:",cleanup.error);
  }
  notice("Não foi possível enviar: "+(error.message||"erro desconhecido"),true);
 }finally{
  sending=false;
  $("sendButton").disabled=!selected;
  $("attachButton").setAttribute("aria-disabled",selected?"false":"true");
  $("attachButton").setAttribute("tabindex",selected?"0":"-1");
  $("sendButton").textContent="Enviar";
 }
});
function setupRealtime(){
 if(!db||!user||realtimeChannel)return;
 const userId=String(user.id);
 realtimeChannel=db.channel("vh-chat-page-"+userId)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},async(payload)=>{
   const row=payload.new||{};
   if(String(row.sender_id)!==userId&&String(row.receiver_id)!==userId)return;
   const otherId=String(row.sender_id)===userId?String(row.receiver_id):String(row.sender_id);
   await loadPeople();
   if(selected&&String(selected.id)===otherId)await loadChat();
  })
  .subscribe(status=>{
   if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Realtime das mensagens indisponível:",status);
  });
}
window.addEventListener("pagehide",()=>{
 if(db&&realtimeChannel){db.removeChannel(realtimeChannel);realtimeChannel=null;}
});
async function init(){
 if(!db){$("peopleList").innerHTML='<div class="chat-empty">Sem ligação à base de dados.</div>';notice("Verifica a configuração do Supabase.",true);return;}
 const session=await window.vibeSession();user=session?.user||null;
 if(!user){$("peopleList").innerHTML='<div class="chat-empty">Inicia sessão para consultar as tuas mensagens.<br><br><a class="btn primary" href="index.html">Abrir VibeHub</a></div>';return;}
 const conversationId=new URLSearchParams(window.location.search).get("id");
 if(conversationId){
  const profile=await db.from("profiles").select("id,display_name,name,username,avatar_url").eq("id",conversationId).maybeSingle();
  if(profile.error||!profile.data){
   $("peopleList").innerHTML="";
   $("chatWindow").hidden=false;
   $("chatMessages").innerHTML='<div class="chat-empty">Não foi possível encontrar esta pessoa.</div>';
   $("chatHeader").innerHTML='<button type="button" class="chat-back" id="backToPeople">← Voltar</button>';
  }else{
   selected=profile.data;
   $("chatWindow").hidden=false;
   $("chatLayout").classList.add("chat-open");
   await loadChat();
  }
 }else{
  await loadPeople();
 }
 setupRealtime();
 // Ao entrar na área de mensagens, limpa o aviso das mensagens novas.
 const cleared=await db.from("notifications").update({is_read:true})
  .eq("user_id",user.id).eq("type","message").eq("is_read",false);
 if(!cleared.error) window.dispatchEvent(new Event("vh:messages-read"));
}
init().catch(e=>{notice("Ocorreu um erro ao abrir as mensagens: "+(e.message||"erro desconhecido"),true);});
})();