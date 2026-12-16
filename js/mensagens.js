(()=>{
"use strict";
const db=window.vibeSupabase;
let user=null,selected=null,people=[],sending=false,newMessagesWhileAway=0,lastMessageAt=new Map(),lastMessagePreview=new Map(),unreadMessageCount=new Map();
let messageLimit=100,preserveChatScroll=false,loadingOlder=false,chatLoadVersion=0,peopleLoadVersion=0;
let realtimeChannel=null,realtimeConnected=false,typingChannel=null,typingTarget=null,typingTimer=null;
const $=id=>document.getElementById(id);
function vhBadgeMarkup(value,avatar=false){
 const badge=value==="blue"||value==="purple"?value:"";
 if(!badge)return "";
 const label=badge==="blue"?"Conta verificada":"Conta com distinção especial";
 return '<span class="vh-verification-badge vh-badge-'+badge+(avatar?' vh-verification-badge-avatar':'')+'" role="img" aria-label="'+label+'" title="'+label+'">✓</span>';
}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function linkifyText(value){
 let safe=esc(value);
 safe=safe.replace(/(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi,function(match){
  let clean=match;while(clean.length&&".,!?;:)}]".includes(clean.slice(-1)))clean=clean.slice(0,-1);
  const tail=match.slice(clean.length),href=clean.startsWith("www.")?"https://"+clean:clean;
  try{const u=new URL(href.replace(/&amp;/g,"&"));if(u.protocol!=="http:"&&u.protocol!=="https:")return match;return '<a class="vh-text-link" href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer" aria-label="Abrir ligação num novo separador: '+clean+'">'+clean+'</a>'+tail;}catch{return match;}
 });
 safe=safe.replace(/(^|\s)@([a-zA-Z0-9_.]{2,30})/g,(all,space,handle)=>space+'<a class="vh-comment-mention" href="perfil.html?username='+encodeURIComponent(handle)+'">@'+esc(handle)+'</a>');
 safe=safe.replace(/(^|\s)#([\p{L}0-9_]{2,40})/gu,(all,space,tag)=>space+'<a class="vh-comment-hashtag" href="index.html?tag='+encodeURIComponent(tag)+'">#'+esc(tag)+'</a>');
 return safe;
}
const name=p=>p.display_name||p.name||p.username||"Utilizador";
const initials=p=>name(p).trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"V";
const avatar=p=>p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':esc(initials(p));
const stamp=v=>{if(!v)return "";const d=new Date(v);return Number.isNaN(d.getTime())?"":d.toLocaleString("pt-PT",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});};
const exactStamp=v=>{if(!v)return "";const d=new Date(v);return Number.isNaN(d.getTime())?"":d.toLocaleString("pt-PT",{day:"2-digit",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"});};
function draftKey(){return user&&selected?"vh-chat-draft:"+user.id+":"+selected.id:null;}
function updateMessageCounter(){const input=$("messageInput"),counter=$("messageCharCount");if(!input||!counter)return;const length=input.value.length;counter.textContent=length+"/2000";counter.classList.toggle("near-limit",length>=1800&&length<2000);counter.classList.toggle("at-limit",length>=2000);}
function saveDraft(){const key=draftKey();if(!key)return;try{const value=$("messageInput")?.value||"";if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);}catch(e){}}
function notice(message,isError=false){const el=$("chatNotice");if(el){el.textContent=message;el.hidden=false;el.setAttribute("role",isError?"alert":"status");el.setAttribute("aria-live",isError?"assertive":"polite");el.setAttribute("aria-atomic","true");el.style.color=isError?"#ff8c97":"";}}
function renderPeople(){
 const box=$("peopleList");
 const searchInput=$("conversationSearch");
 const query=String(searchInput?.value||"").trim().toLocaleLowerCase("pt");
 const clearSearch=$("clearConversationSearch");
 if(clearSearch)clearSearch.hidden=!query;
 const unreadOnly=Boolean($("unreadOnly")?.checked);
 const filtered=people.filter(p=>{
  const id=String(p.id),preview=lastMessagePreview.get(id)?.text||"";
  const matchesSearch=[name(p),p.username||"",preview].some(value=>String(value).toLocaleLowerCase("pt").includes(query));
  return matchesSearch&&(!unreadOnly||(unreadMessageCount.get(id)||0)>0);
 });
 const searchStatus=$("conversationSearchStatus");
 if(searchStatus)searchStatus.textContent=query||unreadOnly?(filtered.length===1?"1 conversa encontrada.":filtered.length+" conversas encontradas."):"";
 box.innerHTML=filtered.length?filtered.map(p=>{
  const id=String(p.id),preview=lastMessagePreview.get(id),unread=unreadMessageCount.get(id)||0;
  const subtitle=preview?.text||(p.username?"@"+String(p.username).replace(/^@/,""):"Abrir conversa");
  const accessibleLabel=name(p)+". "+subtitle+(unread?". "+unread+" mensagens por ler.":"");
  const unreadBadge=unread?'<span class="conversation-unread" aria-hidden="true">'+(unread>99?"99+":unread)+'</span>':"";
  return '<button type="button" class="person-row '+(selected?.id===p.id?"active":"")+'" data-person="'+esc(id)+'" aria-label="'+esc(accessibleLabel)+'"><span class="avatar" aria-hidden="true">'+avatar(p)+vhBadgeMarkup(p.verification_badge,true)+'</span><span class="person-meta"><strong>'+esc(name(p))+vhBadgeMarkup(p.verification_badge)+'</strong><small title="'+esc(subtitle)+'">'+esc(subtitle)+'</small></span>'+unreadBadge+'</button>';
 }).join(""):(people.length?(unreadOnly&&!filtered.length?'<div class="chat-empty">Não tens conversas por ler.</div>':'<div class="chat-empty">Não foram encontradas conversas.</div>'):'<div class="chat-empty">Ainda não tens pessoas para mostrar. Segue alguém na página Explorar.</div>');
}
async function loadPeople(options={}){
 const requestVersion=++peopleLoadVersion;
 const isCurrent=()=>requestVersion===peopleLoadVersion;
 if(!options.silent)$("peopleList").innerHTML='<div class="chat-empty">A carregar conversas…</div>';
 const [outgoing,incoming,chats,blocksOut]=await Promise.all([
  db.from("follows").select("following_id").eq("follower_id",user.id).eq("status","accepted"),
  db.from("follows").select("follower_id").eq("following_id",user.id).eq("status","accepted"),
  db.from("messages").select("sender_id,receiver_id,created_at,content,media_url,media_type,read_at").or("sender_id.eq."+user.id+",receiver_id.eq."+user.id).order("created_at",{ascending:false}).limit(1000),
  db.from("user_blocks").select("blocked_id").eq("blocker_id",user.id)
 ]);
 if(!isCurrent())return;
 const errors=[outgoing.error,incoming.error,chats.error,blocksOut.error].filter(Boolean);
 const historicalParticipantIds=new Set();
 let participantOffset=0,participantError=null;
 while(true){
  const page=await db.from("messages").select("sender_id,receiver_id").or("sender_id.eq."+user.id+",receiver_id.eq."+user.id).order("created_at",{ascending:false}).range(participantOffset,participantOffset+499);
  if(!isCurrent())return;
  if(page.error){participantError=page.error;break;}
  const rows=page.data||[];
  rows.forEach(m=>{
   const other=String(m.sender_id)===String(user.id)?m.receiver_id:m.sender_id;
   if(other&&String(other)!==String(user.id))historicalParticipantIds.add(String(other));
  });
  if(rows.length<500)break;
  participantOffset+=500;
 }
 if(participantError)errors.push(participantError);
 lastMessageAt=new Map();lastMessagePreview=new Map();unreadMessageCount=new Map();
 (chats.data||[]).forEach(message=>{
  const mine=String(message.sender_id)===String(user.id);
  const otherId=mine?message.receiver_id:message.sender_id;
  if(!otherId||String(otherId)===String(user.id))return;
  const key=String(otherId),time=new Date(message.created_at||0).getTime()||0;
  if(time>(lastMessageAt.get(key)||0)){
   lastMessageAt.set(key,time);
   let preview=String(message.content||"");
   if(preview.startsWith("__VIBEHUB_POST__"))preview="Publicação partilhada";
   else if(preview.startsWith("__VIBEHUB_MEDIA__"))preview=message.media_type==="video"?"Vídeo":"Fotografia";
   else if(!preview&&message.media_url)preview=message.media_type==="video"?"Vídeo":"Fotografia";
   lastMessagePreview.set(key,{text:(mine?"Tu: ":"")+preview});
  }
 });
 // Conta todas as mensagens por ler, sem ficar limitado às últimas 1000 mensagens da caixa de entrada.
 let unreadOffset=0,unreadError=null;
 while(true){
  const unreadPage=await db.from("messages").select("sender_id").eq("receiver_id",user.id).is("read_at",null).order("created_at",{ascending:false}).range(unreadOffset,unreadOffset+499);
  if(!isCurrent())return;
  if(unreadPage.error){unreadError=unreadPage.error;break;}
  const rows=unreadPage.data||[];
  rows.forEach(message=>{const key=String(message.sender_id);if(key!==String(user.id))unreadMessageCount.set(key,(unreadMessageCount.get(key)||0)+1);});
  if(rows.length<500)break;
  unreadOffset+=500;
 }
 if(unreadError)errors.push(unreadError);
 const blockedIds=new Set((blocksOut.data||[]).map(x=>String(x.blocked_id)));
 const ids=new Set([
  ...(outgoing.data||[]).map(x=>x.following_id),
  ...(incoming.data||[]).map(x=>x.follower_id),
  ...(chats.data||[]).map(x=>String(x.sender_id)===String(user.id)?x.receiver_id:x.sender_id),
  ...historicalParticipantIds
 ].filter(id=>id&&String(id)!==String(user.id)&&!blockedIds.has(String(id))).map(String));
 if(ids.size){
  const r=await db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").in("id",[...ids]);
  if(!isCurrent())return;
  if(r.error){console.warn("Falha ao carregar perfis das conversas:",r.error);errors.push(r.error);people=[];}
  else people=r.data||[];
 }else people=[];
 if(!isCurrent())return;
 people.sort((a,b)=>{
  const recentA=lastMessageAt.get(String(a.id))||0;
  const recentB=lastMessageAt.get(String(b.id))||0;
  if(recentA!==recentB)return recentB-recentA;
  return name(a).localeCompare(name(b),"pt");
 });
 renderPeople();
 if(errors.length&&!options.silent){
  console.warn("Falha parcial ao carregar a caixa de mensagens:",errors);
  $("peopleList").insertAdjacentHTML("beforeend",'<div class="chat-empty"><p>Não foi possível carregar todas as conversas.</p><button type="button" class="btn" data-retry-people>Tentar novamente</button></div>');
  notice("Ocorreu um problema ao carregar as conversas. Podes tentar novamente.",true);
 }
}
function safeAttachmentURL(value){
 try{
  const url=new URL(String(value||""));
  if(url.protocol!=="https:"||url.hostname!=="nxurfosepxatjsbfqnks.supabase.co")return "";
  if(!url.pathname.startsWith("/storage/v1/object/sign/private-messages/"))return "";
  return url.href;
 }catch{return "";}
}
function safePublicPostURL(value){
 try{
  const url=new URL(String(value||""));
  if(url.protocol!=="https:"||url.hostname!=="nxurfosepxatjsbfqnks.supabase.co")return "";
  if(!url.pathname.startsWith("/storage/v1/object/public/media/")&&!url.pathname.startsWith("/storage/v1/object/sign/private-media/"))return "";
  return url.href;
 }catch{return "";}
}
function sharedPostCard(post,creator,fallbackMessage){
 if(post?.lookupFailed){
  return '<div class="shared-post-card"><div class="shared-post-label">PUBLICAÇÃO PARTILHADA</div><div class="shared-post-unavailable"><p>Não foi possível consultar esta publicação.</p><button type="button" class="btn" data-retry-chat>Tentar novamente</button></div></div>';
 }
 if(!post){
  const fallback=safePublicPostURL(fallbackMessage?.media_url);
  const video=fallbackMessage?.media_type==="video";
  const media=fallback?(video?'<video controls playsinline preload="metadata" aria-label="Pré-visualização do vídeo da publicação partilhada" src="'+esc(fallback)+'"></video>':'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(fallback)+'" alt="Fotografia da publicação partilhada">'):'';
  return '<div class="shared-post-card"><div class="shared-post-label">PUBLICAÇÃO PARTILHADA</div>'+(media?'<div class="shared-post-media">'+media+'</div>':'<div class="shared-post-unavailable">Esta publicação já não está disponível.</div>')+'</div>';
 }
 const premium=post.access_type==="premium"||post.access_type==="exclusive";
 const mediaUrl=safePublicPostURL(premium?post.preview_url:post.media_url);
 const isVideo=post.media_type==="video"&&!premium;
 const media=mediaUrl
  ? '<div class="shared-post-media">'+(isVideo?'<video controls playsinline preload="metadata" aria-label="Pré-visualização do vídeo: '+esc(post.title||"publicação partilhada")+'" src="'+esc(mediaUrl)+'"></video>':'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(mediaUrl)+'" alt="Imagem da publicação: '+esc(post.title||"publicação partilhada")+'">')+'</div>'
  : premium?(post.preview_unavailable?'<div class="shared-post-premium"><p>🔒 Conteúdo Premium</p><p class="muted">A pré-visualização não está disponível neste momento.</p><button type="button" class="btn" data-retry-chat>Tentar novamente</button></div>':'<div class="shared-post-premium">🔒 Conteúdo Premium</div>')
  : post.media_unavailable?'<div class="shared-post-unavailable"><p>A multimédia desta publicação não pôde ser carregada.</p><button type="button" class="btn" data-retry-chat>Tentar novamente</button></div>':'';
 const creatorName=creator?(creator.display_name||creator.name||creator.username||"Criador"):(post.creator_id?"Criador indisponível":"VibeHub");
 const creatorHandle=creator?.username?"@"+String(creator.username).replace(/^@/,""):"";
 return '<div class="shared-post-card" data-open-post="'+esc(post.id)+'" role="link" tabindex="0" aria-label="Abrir publicação original"><div class="shared-post-label">PUBLICAÇÃO PARTILHADA · ABRIR</div><div class="shared-post-author">'+esc(creatorName)+(creator?vhBadgeMarkup(creator.verification_badge):'')+(creatorHandle?' <span>'+esc(creatorHandle)+'</span>':'')+'</div>'+(post.title?'<strong class="shared-post-title">'+esc(post.title)+'</strong>':'')+(post.description?'<div class="shared-post-description">'+linkifyText(post.description)+'</div>':'')+media+(premium?'<div class="shared-post-premium-note">Conteúdo exclusivo do criador</div>':'')+'</div>';
}
function displayMessage(m,sharedPosts,sharedCreators){
 const mine=String(m.sender_id)===String(user.id);
 const raw=String(m.content||"");
 const match=raw.match(/^__VIBEHUB_POST__(.+)$/);
 const mediaMarker=/^__VIBEHUB_MEDIA__/.test(raw);
 const accessibleMeta="Mensagem de "+(mine?"ti":name(selected))+(exactStamp(m.created_at)?", "+exactStamp(m.created_at):"")+(mine?(m.read_at?", lida":", enviada"):"");
 if(match){
  const post=sharedPosts.get(String(match[1]));
  const creator=post?sharedCreators.get(String(post.creator_id)):null;
  const deliveryStatus=mine?(m.read_at?' · Lida':' · Enviada'):'';
  return '<article class="bubble '+(mine?"me":"")+'" aria-label="'+esc(accessibleMeta)+'">'+sharedPostCard(post,creator,m)+'<div class="message-footer"><time title="'+esc(exactStamp(m.created_at))+'">'+esc(stamp(m.created_at))+deliveryStatus+'</time></div></article>';
 }
 const body=mediaMarker?"":raw;
 let media=m.media_unavailable?'<span class="muted">Este anexo não está disponível. Pede à pessoa que o envie novamente.</span>':"";
 if(m.media_url){
  const url=safeAttachmentURL(m.media_url);
  const senderLabel=mine?"ti":name(selected);
  if(url&&m.media_type==="video")media='<video controls playsinline preload="metadata" aria-label="Vídeo enviado por '+esc(senderLabel)+'" src="'+esc(url)+'"></video>';
  else if(url&&m.media_type==="image")media='<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="Abrir fotografia enviada por '+esc(senderLabel)+' num novo separador"><img src="'+esc(url)+'" alt="Fotografia enviada por '+esc(senderLabel)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer"></a>';
  else media='<span class="muted">Anexo indisponível.</span>';
 }
 const deliveryStatus=mine?(m.read_at?' · Lida':' · Enviada'):'';
 return '<article class="bubble '+(mine?"me":"")+'" aria-label="'+esc(accessibleMeta)+'">'+(body?'<div class="message-text">'+linkifyText(body)+'</div>':"")+(media?'<div class="message-attachment">'+media+'</div>':"")+'<div class="message-footer"><time title="'+esc(exactStamp(m.created_at))+'">'+esc(stamp(m.created_at))+deliveryStatus+'</time>'+(body?'<button type="button" class="message-copy" data-copy-message="'+esc(body)+'" aria-label="Copiar mensagem">Copiar</button>':'')+'</div></article>';
}
function renderMessagesWithDates(messages,sharedPosts,sharedCreators){
 let previousDay="";
 return messages.map(message=>{
  const date=new Date(message.created_at);
  const dayKey=Number.isNaN(date.getTime())?"":date.getFullYear()+"-"+date.getMonth()+"-"+date.getDate();
  let separator="";
  if(dayKey&&dayKey!==previousDay){
   const today=new Date(),yesterday=new Date(today);
   yesterday.setDate(today.getDate()-1);
   const label=date.toDateString()===today.toDateString()?"Hoje":date.toDateString()===yesterday.toDateString()?"Ontem":date.toLocaleDateString("pt-PT",{day:"numeric",month:"long",year:date.getFullYear()===today.getFullYear()?undefined:"numeric"});
   separator='<div class="chat-date-separator"><span>'+esc(label)+'</span></div>';
   previousDay=dayKey;
  }
  return separator+displayMessage(message,sharedPosts,sharedCreators);
 }).join("");
}
async function loadChat(){
 if(!selected)return;
 const requestVersion=++chatLoadVersion;
 const targetId=String(selected.id);
 const isCurrent=()=>requestVersion===chatLoadVersion&&selected&&String(selected.id)===targetId;
 const draft=draftKey();
 if(draft){try{if(!$("messageInput").value)$("messageInput").value=localStorage.getItem(draft)||"";}catch(e){}}
 updateMessageCounter();
 const history=$("chatMessages");
 const previousHeight=history.scrollHeight;
 const previousTop=history.scrollTop;
 const wasNearBottom=history.scrollHeight-history.scrollTop-history.clientHeight<120;
 const keepPosition=preserveChatScroll;
 preserveChatScroll=false;
 $("chatHeader").innerHTML='<a class="chat-back-arrow" href="mensagens.html" aria-label="Voltar às mensagens">‹</a><a class="chat-profile-link" href="perfil.html?id='+encodeURIComponent(selected.id)+'" aria-label="Abrir perfil de '+esc(name(selected))+'"><span class="avatar">'+avatar(selected)+vhBadgeMarkup(selected.verification_badge,true)+'</span><span class="chat-profile-meta"><strong class="chat-person-name">'+esc(name(selected))+vhBadgeMarkup(selected.verification_badge)+'</strong><small class="chat-presence" role="status" aria-live="polite" aria-atomic="true">A ligar…</small></span></a>';
 $("messageInput").disabled=false;updateSendButtonState();setAttachmentControlsDisabled(false);
 $("chatMessages").innerHTML='<div class="chat-empty">A carregar mensagens…</div>';
 const {data,error}=await db.from("messages").select("*").or("and(sender_id.eq."+user.id+",receiver_id.eq."+selected.id+"),and(sender_id.eq."+selected.id+",receiver_id.eq."+user.id+")").order("created_at",{ascending:false}).limit(messageLimit);
 if(!isCurrent())return;
 if(error){console.warn("Falha ao carregar mensagens:",error);$("chatMessages").innerHTML='<div class="chat-empty"><p>Não foi possível carregar as mensagens.</p><button type="button" class="btn" data-retry-chat>Tentar novamente</button></div>';const announcement=$("messageAnnouncement");if(announcement)announcement.textContent="Não foi possível carregar as mensagens. Podes tentar novamente.";return;}
 const incomingUnread=(data||[]).filter(m=>String(m.sender_id)===String(selected.id)&&String(m.receiver_id)===String(user.id)&&!m.read_at);
 if(incomingUnread.length&&!document.hidden){
  const readAt=new Date().toISOString();
  const marked=await db.from("messages").update({read_at:readAt}).eq("sender_id",selected.id).eq("receiver_id",user.id).is("read_at",null);
  if(!isCurrent())return;
  if(!marked.error){
   (data||[]).forEach(m=>{if(String(m.sender_id)===String(selected.id)&&String(m.receiver_id)===String(user.id)&&!m.read_at)m.read_at=readAt;});
   await loadPeople({silent:true});
   if(!isCurrent())return;
  }else console.warn("Recibos de leitura:",marked.error.message);
 }
 const orderedData=(data||[]).slice().reverse();
 const sharedIds=[...new Set(orderedData.map(message=>{
  const match=String(message.content||"").match(/^__VIBEHUB_POST__(.+)$/);
  return match?String(match[1]):null;
 }).filter(Boolean))];
 const sharedPosts=new Map(),sharedCreators=new Map();
 if(sharedIds.length){
  const sharedResult=await db.from("posts").select("id,creator_id,title,description,media_url,preview_url,media_type,access_type").in("id",sharedIds);
  if(!sharedResult.error){
   const signingTask=Promise.all((sharedResult.data||[]).map(async post=>{
    const premium=post.access_type==="premium"||post.access_type==="exclusive";
    if(premium&&String(post.preview_url||"").startsWith("private:")){
     try{
      const signedPreview=await db.storage.from("private-media").createSignedUrl(String(post.preview_url).slice(8),300);
      post.preview_url=!signedPreview.error?signedPreview.data?.signedUrl||null:null;
     }catch(error){console.warn("Falha ao gerar pré-visualização Premium:",error);post.preview_url=null;}
     if(!post.preview_url)post.preview_unavailable=true;
    }else if(!premium&&String(post.media_url||"").startsWith("private:")){
     try{
      const signed=await db.storage.from("private-media").createSignedUrl(String(post.media_url).slice(8),300);
      post.media_url=!signed.error?signed.data?.signedUrl||null:null;
     }catch(error){console.warn("Falha ao gerar link da publicação:",error);post.media_url=null;}
     if(!post.media_url)post.media_unavailable=true;
    }
    sharedPosts.set(String(post.id),post);
   }));
   const creatorIds=[...new Set((sharedResult.data||[]).map(post=>post.creator_id).filter(Boolean).map(String))];
   const creatorTask=creatorIds.length?db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").in("id",creatorIds):Promise.resolve({data:[],error:null});
   const [,_creatorResult]=await Promise.all([signingTask,creatorTask]);
   if(!_creatorResult.error)for(const creator of (_creatorResult.data||[]))sharedCreators.set(String(creator.id),creator);
  }
  }else{
   console.warn("Não foi possível carregar as publicações partilhadas:",sharedResult.error.message);
   sharedIds.forEach(id=>sharedPosts.set(String(id),{lookupFailed:true}));
  }
 }
 await Promise.all(orderedData.map(async message=>{
  if(!String(message.media_url||"").startsWith("private:"))return;
  const path=message.media_url.slice(8);
  try{
   const signed=await db.storage.from("private-messages").createSignedUrl(path,3600);
   message.media_url=!signed.error?signed.data?.signedUrl||null:null;
  }catch(error){console.warn("Falha ao gerar link de anexo da mensagem:",error);message.media_url=null;}
  if(!message.media_url)message.media_unavailable=true;
 }));
 if(!isCurrent())return;
 const olderButton=orderedData.length===messageLimit?'<div class="chat-load-older"><button type="button" class="btn" data-load-older>Carregar mensagens anteriores</button></div>':"";
 $("chatMessages").innerHTML=(olderButton)+(orderedData.length?renderMessagesWithDates(orderedData,sharedPosts,sharedCreators):'<div class="chat-empty">Ainda não há mensagens. Envia a primeira!</div>');
 if(keepPosition)$("chatMessages").scrollTop=Math.max(0,$("chatMessages").scrollHeight-previousHeight+previousTop);
 else if(wasNearBottom)$("chatMessages").scrollTop=$("chatMessages").scrollHeight;
 else $("chatMessages").scrollTop=previousTop;
 updateScrollToBottomButton();
}
function updateScrollToBottomButton(){
 const history=$("chatMessages"),button=$("scrollToLatestMessage");
 if(!history||!button)return;
 const distance=history.scrollHeight-history.scrollTop-history.clientHeight;
 if(distance<180)newMessagesWhileAway=0;
 button.hidden=distance<180;
 button.textContent=newMessagesWhileAway?"↓ "+newMessagesWhileAway+" novas mensagens":"↓ Mensagens recentes";
}
$("peopleList").addEventListener("click",async e=>{
 const retry=e.target.closest("[data-retry-people]");
 if(!retry)return;
 retry.disabled=true;retry.textContent="A tentar…";
 await loadPeople();
});
$("chatMessages").addEventListener("error",e=>{
 const media=e.target;
 if(!(media instanceof HTMLImageElement||media instanceof HTMLVideoElement))return;
 const wrapper=media.closest(".message-attachment,.shared-post-media");
 if(!wrapper||wrapper.dataset.failed==="true")return;
 wrapper.dataset.failed="true";
 const shared=Boolean(media.closest(".shared-post-card"));
 wrapper.innerHTML='<div class="chat-empty"><p>'+(shared?'Não foi possível carregar a imagem ou o vídeo da publicação.':'Não foi possível carregar este anexo. Pode ter expirado o link temporário.')+'</p><button type="button" class="btn" data-retry-chat>Tentar carregar novamente</button></div>';
 const announcement=$("messageAnnouncement");
 if(announcement)announcement.textContent=shared?"Não foi possível carregar a multimédia da publicação partilhada. Podes tentar novamente.":"Um anexo desta conversa não foi carregado. Podes tentar novamente.";
},true);
$("chatMessages").addEventListener("scroll",updateScrollToBottomButton,{passive:true});
$("scrollToLatestMessage")?.addEventListener("click",()=>{$("chatMessages").scrollTo({top:$("chatMessages").scrollHeight,behavior:"smooth"});});
$("chatMessages").addEventListener("click",async e=>{
 const retry=e.target.closest("[data-retry-chat]");
 if(retry){retry.disabled=true;retry.textContent="A tentar…";await loadChat();return;}
 const copy=e.target.closest("[data-copy-message]");
 if(copy){
  const value=copy.getAttribute("data-copy-message")||"";
  try{
   if(navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){
    await navigator.clipboard.writeText(value);
   }else{
    const fallback=document.createElement("textarea");
    fallback.value=value;
    fallback.setAttribute("readonly","");
    fallback.style.position="fixed";
    fallback.style.opacity="0";
    fallback.style.pointerEvents="none";
    document.body.appendChild(fallback);
    fallback.select();
    const copied=document.execCommand("copy");
    fallback.remove();
    if(!copied)throw new Error("Clipboard indisponível");
   }
   copy.textContent="Copiada";
   copy.disabled=true;
   const announcement=$("messageAnnouncement");
   if(announcement)announcement.textContent="Mensagem copiada para a área de transferência.";
   setTimeout(()=>{if(copy.isConnected){copy.textContent="Copiar";copy.disabled=false;}},1400);
  }catch(error){notice("Não foi possível copiar esta mensagem neste dispositivo.");}
  return;
 }
 const older=e.target.closest("[data-load-older]");
 if(older){
  if(loadingOlder)return;
  loadingOlder=true;
  older.disabled=true;
  messageLimit+=100;
  preserveChatScroll=true;
  try{
   await loadChat();
   const announcement=$("messageAnnouncement");
   if(announcement)announcement.textContent="Mensagens anteriores carregadas.";
  }catch(error){
   console.warn("Falha ao carregar mensagens anteriores:",error);
   messageLimit=Math.max(100,messageLimit-100);
   preserveChatScroll=false;
   $("chatMessages").innerHTML='<div class="chat-empty"><p>Não foi possível carregar as mensagens anteriores.</p><button type="button" class="btn" data-retry-chat>Tentar novamente</button></div>';
   const announcement=$("messageAnnouncement");
   if(announcement)announcement.textContent="Não foi possível carregar as mensagens anteriores. Podes tentar novamente.";
  }finally{loadingOlder=false;}
  return;
 }
 const card=e.target.closest(".shared-post-card[data-open-post]");
 if(!card||e.target.closest("video,button,a"))return;
 const url=new URL("index.html",window.location.href);
 url.searchParams.set("post",card.dataset.openPost);
 window.location.href=url.href;
});
$("chatMessages").addEventListener("keydown",e=>{
 if(e.key!=="Enter"&&e.key!==" ")return;
 const card=e.target.closest(".shared-post-card[data-open-post]");
 if(!card)return;
 e.preventDefault();
 const url=new URL("index.html",window.location.href);
 url.searchParams.set("post",card.dataset.openPost);
 window.location.href=url.href;
});
$("conversationSearch")?.addEventListener("input",renderPeople);
$("conversationSearch")?.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();$("conversationSearch").value="";renderPeople();}});
$("clearConversationSearch")?.addEventListener("click",()=>{$("conversationSearch").value="";$("conversationSearch").focus();renderPeople();});
$("unreadOnly")?.addEventListener("change",renderPeople);
$("peopleList").addEventListener("click",e=>{
 const row=e.target.closest("[data-person]");if(!row)return;
 const personId=String(row.dataset.person||"");
 if(!personId)return;
 window.location.href="mensagens.html?id="+encodeURIComponent(personId);
});
let selectedFile=null,selectedPreviewUrl=null;
function updateSendButtonState(){
 const button=$("sendButton"),input=$("messageInput");
 if(!button)return;
 button.disabled=!selected||sending||navigator.onLine===false||(!String(input?.value||"").trim()&&!selectedFile);
}
function clearAttachmentPreview(){if(selectedPreviewUrl){URL.revokeObjectURL(selectedPreviewUrl);selectedPreviewUrl=null;}}

function setAttachmentControlsDisabled(disabled){
 disabled=Boolean(disabled)||navigator.onLine===false;
 const legacy=$("attachButton");
 if(legacy){
  legacy.setAttribute("aria-disabled",String(disabled));
  legacy.setAttribute("tabindex",disabled?"-1":"0");
 }
 ["photoButton","videoButton"].forEach(id=>{const button=$(id);if(button)button.disabled=disabled;});
}
function handleAttachmentChange(input){
 const file=input?.files?.[0]||null;
 const label=$("selectedAttachment");
 if(!file){selectedFile=null;updateSendButtonState();clearAttachmentPreview();if(label){label.hidden=true;label.textContent="";}return;}
 const allowed=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/quicktime","video/webm"];
 if(!allowed.includes(file.type)){
  selectedFile=null;updateSendButtonState();clearAttachmentPreview();input.value="";
  if($("attachmentInput"))$("attachmentInput").value="";
  if($("videoInput"))$("videoInput").value="";
  if(label){label.hidden=true;label.textContent="";}
  notice("Formato não suportado. Usa JPG, PNG, WEBP, GIF, MP4, MOV ou WEBM.",true);return;
 }
 if(file.size>500*1024*1024){
  selectedFile=null;updateSendButtonState();clearAttachmentPreview();input.value="";
  if($("attachmentInput"))$("attachmentInput").value="";
  if($("videoInput"))$("videoInput").value="";
  if(label){label.hidden=true;label.textContent="";}
  notice("O ficheiro ultrapassa o limite de 500 MB.",true);return;
 }
 selectedFile=file;
 clearAttachmentPreview();
 selectedPreviewUrl=URL.createObjectURL(file);
 const otherId=input.id==="videoInput"?"attachmentInput":"videoInput";
 if($(otherId))$(otherId).value="";
 if(label){const preview=file.type.startsWith("video/")?'<video class="attachment-preview-media" muted playsinline preload="metadata" src="'+esc(selectedPreviewUrl)+'"></video>':'<img class="attachment-preview-media" src="'+esc(selectedPreviewUrl)+'" alt="Pré-visualização do anexo">';label.innerHTML='<span class="attachment-preview">'+preview+'<span class="attachment-preview-name">'+esc((file.type.startsWith("video/")?"Vídeo: ":"Foto: ")+file.name+" · pronto a enviar")+'</span></span><button id="removeSelectedAttachment" type="button" aria-label="Remover anexo" title="Remover anexo">×</button>';label.hidden=false;}
 const announcement=$("messageAnnouncement");
 if(announcement)announcement.textContent=(file.type.startsWith("video/")?"Vídeo selecionado: ":"Fotografia selecionada: ")+file.name+". Pronto a enviar.";
 notice("");
}
$("selectedAttachment")?.addEventListener("click",e=>{
 if(!e.target.closest("#removeSelectedAttachment")||sending)return;
 selectedFile=null;
 updateSendButtonState();
 clearAttachmentPreview();
 if($("attachmentInput"))$("attachmentInput").value="";
 if($("videoInput"))$("videoInput").value="";
 $("selectedAttachment").hidden=true;
 $("selectedAttachment").textContent="";
 const announcement=$("messageAnnouncement");
 if(announcement)announcement.textContent="Anexo removido.";
 notice("Anexo removido.");
});
$("attachButton")?.addEventListener("keydown",e=>{
 if((e.key==="Enter"||e.key===" ")&&$("attachButton").getAttribute("aria-disabled")!=="true"){
  e.preventDefault();
  $("attachmentInput")?.click();
 }
});
$("attachmentInput")?.addEventListener("change",()=>handleAttachmentChange($("attachmentInput")));
$("videoInput")?.addEventListener("change",()=>handleAttachmentChange($("videoInput")));
$("photoButton")?.addEventListener("click",()=>{if(!$("photoButton").disabled)$("attachmentInput")?.click();});
$("videoButton")?.addEventListener("click",()=>{if(!$("videoButton").disabled)$("videoInput")?.click();});

$("messageForm").addEventListener("submit",async e=>{
 e.preventDefault();
 if(typeof navigator!=="undefined"&&navigator.onLine===false){notice("Sem ligação à internet. A mensagem não foi enviada. Tenta novamente quando estiveres online.",true);return;}
 const content=$("messageInput").value.trim();
 const file=selectedFile;
 if((!content&&!file)||!selected||sending)return;
 const receiver=selected;
 sending=true;
 $("sendButton").disabled=true;
 setAttachmentControlsDisabled(true);

 $("sendButton").textContent="A enviar…";
 let uploadedPath=null;
 try{
  let mediaUrl=null,mediaType=null;
  if(file){
   const allowed=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/quicktime","video/webm"];
   if(!allowed.includes(file.type))throw new Error("Formato não suportado. Usa JPG, PNG, WEBP, GIF, MP4, MOV ou WEBM.");
   if(file.size>500*1024*1024)throw new Error("O ficheiro ultrapassa o limite de 500 MB.");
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
  updateMessageCounter();
  try{const key="vh-chat-draft:"+user.id+":"+receiver.id;localStorage.removeItem(key);}catch(e){}
  $("attachmentInput").value="";if($("videoInput"))$("videoInput").value="";
  selectedFile=null;
  clearAttachmentPreview();
  $("selectedAttachment").hidden=true;
  $("selectedAttachment").textContent="";
  stopTypingPresence();
  notice("Mensagem enviada.");
  await loadChat();
 }catch(error){
  if(uploadedPath){
   try{
    const cleanup=await db.storage.from("private-messages").remove([uploadedPath]);
    if(cleanup.error)console.warn("Não foi possível limpar o anexo não enviado:",cleanup.error);
   }catch(cleanupError){console.warn("Falha ao limpar o anexo não enviado:",cleanupError);}
  }
  console.warn("Falha ao enviar mensagem:",error);
  const knownValidation=error instanceof Error&&/^(Formato não suportado\.|O ficheiro ultrapassa o limite de 500 MB\.)/.test(error.message);
  notice(knownValidation?error.message:"Não foi possível enviar a mensagem. Verifica a ligação e tenta novamente.",true);
 }finally{
  sending=false;
  updateSendButtonState();
  setAttachmentControlsDisabled(!selected);
  $("sendButton").textContent="Enviar";
 }
});
async function setupTyping(){
 const target=selected?String(selected.id):null;
 if(!target||!user||!db)return;
 if(typingTarget===target&&typingChannel)return;
 if(typingTimer){clearTimeout(typingTimer);typingTimer=null;}
 const previousChannel=typingChannel;
 typingChannel=null;
 if(previousChannel)await db.removeChannel(previousChannel);
 if(!selected||String(selected.id)!==target)return;
 typingTarget=target;
 const pair=[String(user.id),target].sort().join("-");
 const channel=db.channel("vh-typing-"+pair,{config:{presence:{key:String(user.id)}}});
 typingChannel=channel;
 channel.on("presence",{event:"sync"},()=>{
  if(typingChannel!==channel||!selected||String(selected.id)!==target)return;
  const state=channel.presenceState();
  const peerEntries=Object.entries(state).filter(([key,values])=>key!==String(user.id)&&(values||[]).length);
  const otherTyping=peerEntries.some(([,values])=>values.some(v=>v.typing===true));
  const presence=$("chatHeader")?.querySelector(".chat-presence");
  if(presence)presence.textContent=otherTyping?"A escrever…":peerEntries.length?"Online":"Offline";
 }).subscribe(async status=>{
  if(typingChannel!==channel||!selected||String(selected.id)!==target)return;
  if(status==="SUBSCRIBED"){
   await channel.track({typing:false});
   if(typingChannel!==channel)return;
   const presence=$("chatHeader")?.querySelector(".chat-presence");
   if(presence)presence.textContent="A verificar estado…";
  }else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){
   const presence=$("chatHeader")?.querySelector(".chat-presence");
   if(presence)presence.textContent="Estado indisponível";
  }
 });
}
function stopTypingPresence(){
 clearTimeout(typingTimer);
 typingTimer=null;
 if(typingChannel)typingChannel.track({typing:false}).catch(()=>{});
}
function sendTypingPresence(){
 if(!typingChannel||!selected)return;
 const activeChannel=typingChannel;
 activeChannel.track({typing:true}).catch(()=>{});
 clearTimeout(typingTimer);
 typingTimer=setTimeout(()=>{
  if(typingChannel===activeChannel)activeChannel.track({typing:false}).catch(()=>{});
  typingTimer=null;
 },1600);
}
document.addEventListener("visibilitychange",()=>{
 if(document.hidden)stopTypingPresence();
 else{
  if(user){reconnectRealtime();loadPeople({silent:true});}
  if(selected)loadChat();
 }
});
window.addEventListener("offline",()=>{updateSendButtonState();setAttachmentControlsDisabled(true);notice("Ficaste sem ligação à internet. As mensagens podem não ser atualizadas.",true);});
window.addEventListener("online",async()=>{
 updateSendButtonState();setAttachmentControlsDisabled(!selected);
 if(!user)return;
 notice("Ligação restabelecida. A atualizar mensagens…");
 try{
  await reconnectRealtime();
  if(selected)await loadChat();
  await loadPeople({silent:Boolean(selected)});
  notice("Ligação restabelecida.");
 }catch(error){
  console.warn("Falha ao atualizar mensagens após recuperar a ligação:",error);
  notice("A ligação voltou, mas não foi possível atualizar as mensagens. Tenta novamente.",true);
 }
});
$("messageInput")?.addEventListener("blur",stopTypingPresence);
$("messageInput")?.addEventListener("input",()=>{
 saveDraft();
 updateMessageCounter();
 updateSendButtonState();
 const input=$("messageInput");
 if(input){input.style.height="auto";input.style.height=Math.min(input.scrollHeight,120)+"px";}
 sendTypingPresence();
});
$("messageInput")?.addEventListener("keydown",e=>{
 if(e.key==="Escape"&&selectedFile&&!sending){e.preventDefault();$("removeSelectedAttachment")?.click();return;}
 if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();$("messageForm")?.requestSubmit();}
});

function setupRealtime(){
 if(!db||!user||realtimeChannel)return;
 const userId=String(user.id);
 realtimeChannel=db.channel("vh-chat-page-"+userId)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},async(payload)=>{
   const row=payload.new||{};
   if(String(row.sender_id)!==userId&&String(row.receiver_id)!==userId)return;
   const otherId=String(row.sender_id)===userId?String(row.receiver_id):String(row.sender_id);
   const isOpenConversation=selected&&String(selected.id)===otherId;
   const history=$("chatMessages");
   const distance=history?history.scrollHeight-history.scrollTop-history.clientHeight:0;
   const incoming=String(row.receiver_id)===userId;
   const awayFromLatest=isOpenConversation&&String(row.sender_id)!==userId&&distance>=180;
   if(awayFromLatest)newMessagesWhileAway++;
   if(incoming){
    const announcement=$("messageAnnouncement");
    const sender=people.find(person=>String(person.id)===otherId);
    if(announcement)announcement.textContent=awayFromLatest
     ?newMessagesWhileAway+" nova"+(newMessagesWhileAway===1?" mensagem recebida":"s mensagens recebidas")+". Usa o botão Mensagens recentes para as consultar."
     :"Nova mensagem recebida de "+(sender?name(sender):"uma pessoa");
   }
   await loadPeople({silent:true});
   if(isOpenConversation)await loadChat();
  })
  .on("postgres_changes",{event:"UPDATE",schema:"public",table:"messages"},async(payload)=>{
   const row=payload.new||{};
   if(String(row.sender_id)!==userId&&String(row.receiver_id)!==userId)return;
   const otherId=String(row.sender_id)===userId?String(row.receiver_id):String(row.sender_id);
   if(String(row.sender_id)===userId&&row.read_at){
    const announcement=$("messageAnnouncement");
    const recipient=people.find(person=>String(person.id)===otherId);
    if(announcement)announcement.textContent="A tua mensagem para "+(recipient?name(recipient):"o destinatário")+" foi lida.";
   }
   // Atualizações de recibos só precisam de redesenhar a conversa aberta.
   if(selected&&String(selected.id)===otherId)await loadChat();
  })
  .subscribe(status=>{
   if(status==="SUBSCRIBED"){
    realtimeConnected=true;
    loadPeople({silent:true});
    if(selected)loadChat();
   }else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){
    realtimeConnected=false;
    console.warn("Realtime das mensagens indisponível:",status);
    notice("A atualização automática das mensagens está temporariamente indisponível. Será tentada novamente quando a ligação for recuperada.",true);
   }
  });
}
async function reconnectRealtime(){
 if(!db||!user||realtimeConnected)return;
 const previous=realtimeChannel;
 realtimeChannel=null;
 if(previous)await db.removeChannel(previous);
 if(user)setupRealtime();
}
window.addEventListener("pagehide",()=>{
 saveDraft();
 clearAttachmentPreview();
 if(typingTimer){clearTimeout(typingTimer);typingTimer=null;}
 if(db&&typingChannel){db.removeChannel(typingChannel);typingChannel=null;typingTarget=null;}
 if(db&&realtimeChannel){db.removeChannel(realtimeChannel);realtimeChannel=null;realtimeConnected=false;}
});
async function init(){
 if(!db){$("peopleList").innerHTML='<div class="chat-empty">Sem ligação à base de dados.</div>';notice("Verifica a configuração do Supabase.",true);return;}
 const session=await window.vibeSession();user=session?.user||null;
 if(!user){$("peopleList").innerHTML='<div class="chat-empty">Inicia sessão para consultar as tuas mensagens.<br><br><a class="btn primary" href="index.html">Abrir VibeHub</a></div>';return;}
 const conversationId=new URLSearchParams(window.location.search).get("id");
 if(!conversationId&&document.body.dataset.page==="conversa"){location.replace("mensagens.html");return;}
 if(conversationId){
  const profile=await db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").eq("id",conversationId).maybeSingle();
  if(profile.error||!profile.data){
   $("peopleList").innerHTML="";
   $("chatWindow").hidden=false;
   $("chatMessages").innerHTML='<div class="chat-empty">Não foi possível encontrar esta pessoa.</div>';
     $("chatHeader").innerHTML='<a class="chat-back-arrow" href="mensagens.html" aria-label="Voltar às mensagens">‹</a>';
  }else{
   selected=profile.data;
   $("chatWindow").hidden=false;
   $("chatLayout").classList.add("chat-open");
   await loadChat();
   if(window.matchMedia("(min-width: 769px)").matches){
    $("messageInput")?.focus({preventScroll:true});
   }
   await setupTyping();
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
init().catch(error=>{console.warn("Falha ao iniciar a área de mensagens:",error);notice("Não foi possível abrir as mensagens. Atualiza a página e tenta novamente.",true);});
})();