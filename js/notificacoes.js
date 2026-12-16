(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);let user=null,items=[],notificationsChannel=null,hasMoreNotifications=false,loadingMoreNotifications=false,notificationCursor=null,notificationFilter="all",notificationLoadError=false,notificationRequestVersion=0,notificationBulkUpdating=false,notificationReloadPending=false,notificationRealtimeSyncPending=false,notificationRealtimeSyncInProgress=false,notificationChannelVersion=0,notificationReconnectInProgress=false,notificationLastForegroundSyncAt=0,pendingNotificationReads=new Set(),pendingFollowRequests=new Set(),notificationPreferences={likes:true,comments:true,follows:true,messages:true,mentions:true};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function notificationKind(text,type=""){
 const value=String(text||"").toLowerCase();
 const category=String(type||"").toLowerCase();
 const icons={
  comment:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 11h8M8 14h5"/></svg>',
  message:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v11H9l-5 3v-14Z"/><path d="M8 10h8M8 13h5"/></svg>',
  follow:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.5-3.1 2.4-4.8 5.5-4.8 2.2 0 3.8.9 4.7 2.6M18 8v7M14.5 11.5h7"/></svg>',
  general:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.3 5.7L20 11l-5.7 2.3L12 19l-2.3-5.7L4 11l5.7-2.3L12 3Z"/></svg>'
 };
 if(/mention|mencion/.test(category))return {icon:icons.general,kind:"mention"};
 if(/comment|coment|reply/.test(category))return {icon:icons.comment,kind:"comment"};
 if(/message|mensag/.test(category))return {icon:icons.message,kind:"message"};
 if(/follow|segui/.test(category))return {icon:icons.follow,kind:"follow"};
 if(/like|liked|reaction|gosto/.test(category))return {icon:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 8.8c0 5-8.5 10-8.5 10s-8.5-5-8.5-10A4.5 4.5 0 0 1 12 6.5a4.5 4.5 0 0 1 8.5 2.3Z"/></svg>',kind:"like"};
 if(value.includes("mencion"))return {icon:icons.general,kind:"mention"};
 if(value.includes("coment"))return {icon:icons.comment,kind:"comment"};
 if(value.includes("mensag"))return {icon:icons.message,kind:"message"};
 if(value.includes("segui")||value.includes("follow"))return {icon:icons.follow,kind:"follow"};
 if(value.includes("gosto")||value.includes("like")||value.includes("curti"))return {icon:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 8.8c0 5-8.5 10-8.5 10s-8.5-5-8.5-10A4.5 4.5 0 0 1 12 6.5a4.5 4.5 0 0 1 8.5 2.3Z"/></svg>',kind:"like"};
 return {icon:icons.general,kind:"general"};
}
function notificationEnabled(notification){
 const text=String(notification?.message||notification?.content||notification?.title||"").toLowerCase();
 const type=String(notification?.type||"").toLowerCase();
 let key="general";
 // O tipo explícito tem prioridade sobre o texto, que pode conter @nomes ou palavras de outras categorias.
 if(/message|mensag/.test(type))key="messages";
 else if(/follow|segui/.test(type))key="follows";
 else if(/mention|mencion/.test(type))key="mentions";
 else if(/comment|coment|reply/.test(type))key="comments";
 else if(/like|liked|reaction|gosto/.test(type))key="likes";
 else if(/mensag/.test(text))key="messages";
 else if(/segui|follow/.test(text))key="follows";
 else if(/mencion|@/.test(text))key="mentions";
 else if(/coment|respondeu/.test(text))key="comments";
 else if(/gosto|like|curti/.test(text))key="likes";
 return notificationPreferences[key]!==false;
}
function sortNotifications(){
 items.sort((a,b)=>{
  const timeDifference=new Date(b.created_at||0).getTime()-new Date(a.created_at||0).getTime();
  return timeDifference||String(b.id||"").localeCompare(String(a.id||""));
 });
}
function notificationMatchesFilter(notification){
 if(notificationFilter==="unread")return !notification.is_read;
 if(notificationFilter==="read")return !!notification.is_read;
 return true;
}
function notificationDate(value){
 if(!value)return "";
 const date=new Date(value);
 if(Number.isNaN(date.getTime()))return "";
 const now=new Date();
 if(date.toDateString()===now.toDateString())return "Hoje, "+date.toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"});
 const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
 if(date.toDateString()===yesterday.toDateString())return "Ontem, "+date.toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"});
 return date.toLocaleDateString("pt-PT",{day:"2-digit",month:"short",...(date.getFullYear()!==now.getFullYear()?{year:"numeric"}:{})});
}
function render(){
 const unread=items.some(n=>!n.is_read);
 $("notificationsList").setAttribute("aria-busy",String(loadingMoreNotifications||notificationBulkUpdating));
 document.querySelectorAll("[data-notification-filter]").forEach(button=>{const active=button.dataset.notificationFilter===notificationFilter;button.classList.toggle("is-active",active);button.setAttribute("aria-pressed",String(active));});
 const visibleItems=notificationFilter==="unread"?items.filter(n=>!n.is_read):notificationFilter==="read"?items.filter(n=>n.is_read):items;
 const moreButton=$("loadMoreNotifications");
 if(moreButton){moreButton.hidden=!hasMoreNotifications;moreButton.disabled=loadingMoreNotifications||notificationBulkUpdating;moreButton.textContent=loadingMoreNotifications?"A carregar…":notificationBulkUpdating?"A atualizar…":"Carregar mais";}
 $("markAllRead").hidden=!user||notificationFilter==="read"||(!unread&&!hasMoreNotifications);
 $("markAllRead").disabled=!user||notificationBulkUpdating||pendingNotificationReads.size>0||pendingFollowRequests.size>0||(!unread&&!hasMoreNotifications);
 $("markAllRead").textContent=notificationBulkUpdating?"A atualizar…":"Marcar todas como lidas";
 if(notificationLoadError&&!visibleItems.length){
  $("notificationsList").innerHTML='<div class="notifications-empty"><strong>Não foi possível carregar as notificações.</strong><button type="button" class="notifications-read-all" data-retry-notifications>Tentar novamente</button></div>';
  return;
 }
 if(!visibleItems.length){
  $("notificationsList").innerHTML='<div class="notifications-empty"><span class="notifications-empty-icon">♢</span><strong>'+(notificationFilter==="unread"?"Sem notificações por ler":notificationFilter==="read"?"Sem notificações lidas":"Estás em dia") +'</strong><span>'+(notificationFilter==="unread"?"Não tens notificações por ler.":notificationFilter==="read"?"Ainda não tens notificações lidas.":"Quando houver novidades, aparecem aqui.")+'</span></div>';
  return;
 }
 $("notificationsList").innerHTML=visibleItems.map(n=>{
  const message=n.message||n.content||n.title||"Nova atividade";
  const type=notificationKind(message,n.type),isUnread=!n.is_read;
  const followRequestType=String(n.type||"").replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[-_]+/g," ");
  const followRequestSignal=/follow\s*request|pedido para seguir|quer seguir|solicitou seguir|requested to follow/i.test(followRequestType+" "+String(message));
  const isFollowRequest=Boolean(n.actor_id)&&followRequestSignal;
  return '<article class="notification-card '+(isUnread?"is-unread":"")+(isFollowRequest?" is-actionable":"")+'" data-notification-id="'+esc(n.id)+'">'+
   '<span class="notification-card-icon '+type.kind+'">'+type.icon+'</span>'+
   '<div class="notification-card-body"><div class="notification-card-text">'+esc(message)+'</div><time datetime="'+esc(n.created_at||"") +'" title="'+esc(n.created_at?new Date(n.created_at).toLocaleString("pt-PT",{dateStyle:"full",timeStyle:"short"}):"") +'">'+esc(notificationDate(n.created_at))+'</time><button type="button" class="notifications-read-all notification-status-toggle" aria-label="'+(isUnread?'Marcar como lida: ':'Marcar como não lida: ')+esc(message)+'" data-toggle-read="'+esc(n.id)+'" data-next-read="'+(isUnread?'true':'false')+'" '+(notificationBulkUpdating||pendingNotificationReads.has(String(n.id))||pendingFollowRequests.has(String(n.id))?'disabled':'')+'>'+(isUnread?'Marcar como lida':'Marcar como não lida')+'</button>'+
   (isFollowRequest?'<div class="vh-follow-notification-actions"><button type="button" data-follow-accept="'+esc(n.actor_id)+'" data-notification="'+esc(n.id)+'" '+(pendingFollowRequests.has(String(n.id))?'disabled':'')+'>Aceitar</button><button type="button" data-follow-reject="'+esc(n.actor_id)+'" data-notification="'+esc(n.id)+'" '+(pendingFollowRequests.has(String(n.id))?'disabled':'')+'>Recusar</button></div>':'')+
   '</div>'+(isUnread?'<span class="notification-unread-dot" aria-label="Não lida"></span>':'')+
  '</article>';
 }).join("");
 if(notificationLoadError){
  $("notificationsList").innerHTML+='<div class="notifications-empty"><span>Não foi possível carregar mais notificações.</span><button type="button" class="notifications-read-all" data-retry-notifications data-retry-pagination="true">Tentar novamente</button></div>';
 }
}
async function loadNotificationPage(initial=false){
 if(!user||loadingMoreNotifications)return;
 if(notificationBulkUpdating){notificationReloadPending=true;return;}
 loadingMoreNotifications=true;const requestVersion=notificationRequestVersion;render();
 try{
  let query=db.from("notifications").select("*").eq("user_id",user.id).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(50);
  if(notificationFilter==="unread")query=query.eq("is_read",false);
  else if(notificationFilter==="read")query=query.eq("is_read",true);
  if(!initial&&notificationCursor){
   const timestamp=notificationCursor.created_at;
   const id=String(notificationCursor.id).replace(/[(),]/g,"");
   query=query.or("created_at.lt."+timestamp+",and(created_at.eq."+timestamp+",id.lt."+id+")");
  }
  const result=await query;
  if(result.error)throw result.error;
  if(requestVersion!==notificationRequestVersion)return;
  notificationLoadError=false;
  const rows=result.data||[];hasMoreNotifications=rows.length===50;if(rows.length)notificationCursor={created_at:rows[rows.length-1].created_at,id:rows[rows.length-1].id};
  const known=new Set(items.map(n=>String(n.id)));
  items.push(...rows.filter(n=>!known.has(String(n.id))&&notificationEnabled(n)));
  sortNotifications();
 }catch(error){if(requestVersion===notificationRequestVersion){notificationLoadError=true;$("notificationsMessage").textContent="Não foi possível carregar mais notificações: "+(error.message||"erro desconhecido");}}
 finally{loadingMoreNotifications=false;render();if(notificationRealtimeSyncPending&&!notificationBulkUpdating)refreshNotificationsAfterReconnect();if(!notificationBulkUpdating&&notificationReloadPending){notificationReloadPending=false;loadNotificationPage(!notificationCursor);}else if(requestVersion!==notificationRequestVersion&&!notificationBulkUpdating)loadNotificationPage(!notificationCursor);}
}
async function init(){if(!db){$("notificationsList").textContent="Sem ligação ao Supabase.";return;}const s=await window.vibeSession();user=s?.user;if(user)$("markAllRead").hidden=false;if(!user){$("markAllRead").hidden=true;$("markAllRead").disabled=true;$("notificationsList").innerHTML='Inicia sessão para consultar notificações. <a class="btn primary" href="index.html">Abrir VibeHub</a>';return;}const settings=await db.from("account_settings").select("notification_preferences").eq("user_id",user.id).maybeSingle();
 if(settings.error){
  $("notificationsMessage").textContent="Não foi possível carregar as preferências. As notificações serão apresentadas com as definições padrão.";
 }else{
  notificationPreferences={...notificationPreferences,...(settings.data?.notification_preferences||{})};
 }
 await loadNotificationPage(true);setupNotificationsRealtime();}
$("loadMoreNotifications")?.addEventListener("click",()=>loadNotificationPage(false));
document.querySelectorAll("[data-notification-filter]").forEach(button=>button.addEventListener("click",()=>{const next=["all","unread","read"].includes(button.dataset.notificationFilter)?button.dataset.notificationFilter:"all";if(next===notificationFilter)return;notificationFilter=next;notificationRequestVersion++;items=[];notificationCursor=null;hasMoreNotifications=false;$("notificationsMessage").textContent="";loadNotificationPage(true);}));
$("markAllRead").addEventListener("click",async()=>{
 if(!user||notificationBulkUpdating||pendingNotificationReads.size>0||pendingFollowRequests.size>0)return;
 const button=$("markAllRead");
 const resumePendingLoad=loadingMoreNotifications;
 button.disabled=true;
 button.textContent="A atualizar…";
 notificationRequestVersion++;
 notificationBulkUpdating=true;
 $("notificationsMessage").textContent="";
 try{
  const result=await db.from("notifications").update({is_read:true}).eq("user_id",user.id).eq("is_read",false);
  if(result.error)throw result.error;
  items=items.map(n=>({...n,is_read:true}));
  if(notificationFilter==="unread"){items=[];hasMoreNotifications=false;notificationCursor=null;}
  $("notificationsMessage").textContent="Todas as notificações foram marcadas como lidas.";
  render();
 }catch(error){
  $("notificationsMessage").textContent="Não foi possível atualizar: "+(error.message||"erro desconhecido");
 }finally{
  notificationBulkUpdating=false;
  button.textContent="Marcar todas como lidas";
  if(notificationRealtimeSyncPending)refreshNotificationsAfterReconnect();
  button.disabled=false;
  if((notificationReloadPending||resumePendingLoad)&&!loadingMoreNotifications){notificationReloadPending=false;loadNotificationPage(!notificationCursor);}
 }
});
async function toggleNotificationRead(id,nextRead,button){
 const key=String(id);
 const item=items.find(n=>String(n.id)===key);
 if(!user||notificationBulkUpdating||!item||button?.disabled||pendingNotificationReads.has(key)||pendingFollowRequests.has(key))return;
 pendingNotificationReads.add(key);
 if(button)button.disabled=true;
 render();
 try{
  const result=await db.from("notifications").update({is_read:nextRead}).eq("id",id).eq("user_id",user.id).select("id").maybeSingle();
  if(result.error)throw result.error;
  if(!result.data)throw new Error("A notificação já não está disponível.");
  items=items.map(n=>String(n.id)===key?{...n,is_read:nextRead}:n);
  sortNotifications();
  $("notificationsMessage").textContent=nextRead?"Notificação marcada como lida.":"Notificação marcada como não lida.";
 }catch(error){
  $("notificationsMessage").textContent="Não foi possível atualizar a notificação: "+(error.message||"erro desconhecido");
 }finally{
  pendingNotificationReads.delete(key);
  render();
  if(notificationRealtimeSyncPending&&!pendingNotificationReads.size&&!pendingFollowRequests.size&&!notificationBulkUpdating&&!loadingMoreNotifications)refreshNotificationsAfterReconnect();
 }
}
async function markNotificationRead(id){
 const key=String(id);
 const item=items.find(n=>String(n.id)===key);
 if(!user||notificationBulkUpdating||!item||item.is_read||pendingNotificationReads.has(key)||pendingFollowRequests.has(key))return;
 pendingNotificationReads.add(key);
 try{
  const result=await db.from("notifications").update({is_read:true}).eq("id",id).eq("user_id",user.id).select("id").maybeSingle();
  if(result.error||!result.data){$("notificationsMessage").textContent="Não foi possível confirmar a leitura da notificação."+(result.error?" "+result.error.message:"");return;}
  items=items.map(n=>String(n.id)===key?{...n,is_read:true}:n);
  sortNotifications();
  render();
 }catch(error){
  $("notificationsMessage").textContent="Não foi possível confirmar a leitura da notificação."+(error?.message?" "+error.message:"");
 }finally{
  pendingNotificationReads.delete(key);
  render();
  if(notificationRealtimeSyncPending&&!pendingNotificationReads.size&&!pendingFollowRequests.size&&!notificationBulkUpdating&&!loadingMoreNotifications)refreshNotificationsAfterReconnect();
 }
}
async function refreshNotificationsAfterReconnect(){
 if(!user)return;
 if(notificationRealtimeSyncInProgress||notificationBulkUpdating||loadingMoreNotifications||pendingNotificationReads.size||pendingFollowRequests.size){notificationRealtimeSyncPending=true;return;}
 notificationRealtimeSyncPending=false;
 notificationRealtimeSyncInProgress=true;
 const requestVersion=notificationRequestVersion;
 try{
  let query=db.from("notifications").select("*").eq("user_id",user.id).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(50);
  if(notificationFilter==="unread")query=query.eq("is_read",false);
  else if(notificationFilter==="read")query=query.eq("is_read",true);
  const result=await query;
  if(result.error)throw result.error;
  if(requestVersion!==notificationRequestVersion)return;
  const refreshed=(result.data||[]).filter(n=>notificationEnabled(n)&&notificationMatchesFilter(n));
  const refreshedIds=new Set(refreshed.map(n=>String(n.id)));
  items=items.filter(n=>!refreshedIds.has(String(n.id))&&notificationEnabled(n)&&notificationMatchesFilter(n));
  items.push(...refreshed);
  hasMoreNotifications=hasMoreNotifications||(result.data||[]).length===50;
  sortNotifications();
  notificationLoadError=false;
  render();
 }catch(error){
  $("notificationsMessage").textContent="A ligação foi recuperada, mas não foi possível sincronizar as notificações: "+(error.message||"erro desconhecido");
 }finally{
  notificationRealtimeSyncInProgress=false;
  if(notificationRealtimeSyncPending&&!notificationBulkUpdating&&!loadingMoreNotifications&&!pendingNotificationReads.size&&!pendingFollowRequests.size){
   notificationRealtimeSyncPending=false;
   refreshNotificationsAfterReconnect();
  }
 }
}
function setupNotificationsRealtime(){
 if(!db||!user||notificationReconnectInProgress)return;
 if(!navigator.onLine){
  notificationReconnectInProgress=false;
  const status=$("notificationsRealtimeStatus");
  const button=$("notificationsRealtimeReconnect");
  if(status){status.textContent="Sem ligação à internet. A ligação será restabelecida automaticamente quando estiver disponível.";status.hidden=false;}
  if(button){button.disabled=true;button.hidden=false;}
  return;
 }
 notificationReconnectInProgress=true;
 const channelVersion=++notificationChannelVersion;
 const connectionStatus=$("notificationsRealtimeStatus");
 const reconnectButton=$("notificationsRealtimeReconnect");
 if(reconnectButton)reconnectButton.disabled=true;
 if(connectionStatus){connectionStatus.textContent="A restabelecer ligação em tempo real…";connectionStatus.hidden=false;}
 if(reconnectButton)reconnectButton.hidden=true;
 if(notificationsChannel)db.removeChannel(notificationsChannel);
 notificationsChannel=db.channel("vh-notifications-"+user.id)
  .on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"user_id=eq."+user.id},payload=>{
   if(channelVersion!==notificationChannelVersion)return;
   if((payload.eventType==="INSERT"||payload.eventType==="UPDATE")&&String(payload.new?.user_id)!==String(user?.id))return;
   if(payload.eventType==="INSERT"){
    if(notificationEnabled(payload.new)&&notificationMatchesFilter(payload.new)&&!items.some(n=>String(n.id)===String(payload.new.id)))items.push(payload.new);
    sortNotifications();
   }else if(payload.eventType==="UPDATE"){
    const exists=items.some(n=>String(n.id)===String(payload.new.id));
    if(!notificationEnabled(payload.new)||!notificationMatchesFilter(payload.new)){
     items=items.filter(n=>String(n.id)!==String(payload.new.id));
    }else if(exists){
     items=items.map(n=>String(n.id)===String(payload.new.id)?{...n,...payload.new}:n);
    }else{
     items.push(payload.new);
    }
    sortNotifications();
   }else if(payload.eventType==="DELETE"){
    items=items.filter(n=>String(n.id)!==String(payload.old.id));
   }
   render();
  }).subscribe(status=>{
   if(channelVersion!==notificationChannelVersion)return;
   const connectionStatus=$("notificationsRealtimeStatus");
   if(!connectionStatus)return;
   if(status==="SUBSCRIBED"){
    notificationReconnectInProgress=false;
    if(reconnectButton)reconnectButton.disabled=false;
    connectionStatus.textContent="";
    connectionStatus.hidden=true;
    if(reconnectButton)reconnectButton.hidden=true;
    refreshNotificationsAfterReconnect();
   }else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"||status==="CLOSED"){
    notificationReconnectInProgress=false;
    if(reconnectButton){reconnectButton.disabled=false;reconnectButton.hidden=false;}
    connectionStatus.textContent="A ligação em tempo real foi interrompida. As notificações carregadas continuam disponíveis, mas as novidades podem demorar a aparecer.";
    connectionStatus.hidden=false;
   }
  });
}
$("notificationsList").addEventListener("click",async event=>{
 const retry=event.target.closest("[data-retry-notifications]");
 if(retry){
  notificationRequestVersion++;
  notificationLoadError=false;
  $("notificationsMessage").textContent="";
  if(retry.dataset.retryPagination==="true"){
   loadNotificationPage(false);
  }else{
   notificationCursor=null;hasMoreNotifications=false;items=[];
   loadNotificationPage(true);
  }
  return;
 }
 const toggle=event.target.closest("[data-toggle-read]");
 if(toggle){event.preventDefault();event.stopPropagation();await toggleNotificationRead(toggle.dataset.toggleRead,toggle.dataset.nextRead==="true",toggle);return;}
 const card=event.target.closest("[data-notification-id]");
 if(card&&!event.target.closest("button"))await markNotificationRead(card.dataset.notificationId);
 const accept=event.target.closest("[data-follow-accept]");
 const reject=event.target.closest("[data-follow-reject]");
 if(!accept&&!reject)return;
 event.preventDefault();event.stopPropagation();
 const button=accept||reject;
 const actorId=button.dataset.followAccept||button.dataset.followReject;
 const notificationId=button.dataset.notification;
 const requestKey=String(notificationId||"");
 if(!user||!actorId||!requestKey||notificationBulkUpdating||pendingNotificationReads.has(requestKey)||pendingFollowRequests.has(requestKey))return;
 pendingFollowRequests.add(requestKey);
 render();
 try{
  const result=accept
   ?await db.from("follows").update({status:"accepted"}).eq("follower_id",actorId).eq("following_id",user.id).eq("status","pending").select("follower_id").maybeSingle()
   :await db.from("follows").delete().eq("follower_id",actorId).eq("following_id",user.id).eq("status","pending").select("follower_id").maybeSingle();
  if(result.error)throw result.error;
  if(!result.data)throw new Error("Este pedido já não está pendente. Atualiza as notificações.");
  const notice=await db.from("notifications").update({is_read:true}).eq("id",notificationId).eq("user_id",user.id);
  items=items.filter(n=>String(n.id)!==String(notificationId));
  render();
  $("notificationsMessage").textContent=accept?"Pedido aceite. Agora essa conta pode ver as tuas publicações.":"Pedido recusado.";
  if(notice.error) $("notificationsMessage").textContent+=" A ação foi concluída, mas não foi possível marcar a notificação como lida.";
 }catch(error){
  $("notificationsMessage").textContent="Não foi possível atualizar o pedido: "+(error.message||"erro desconhecido");
 }finally{
  pendingFollowRequests.delete(requestKey);
  render();
  if(notificationRealtimeSyncPending&&!pendingNotificationReads.size&&!pendingFollowRequests.size&&!notificationBulkUpdating&&!loadingMoreNotifications)refreshNotificationsAfterReconnect();
 }
});
$("notificationsRealtimeReconnect")?.addEventListener("click",()=>{if(user)setupNotificationsRealtime();});
window.addEventListener("offline",()=>{
 notificationReconnectInProgress=false;
 const status=$("notificationsRealtimeStatus");
 if(status){
  status.textContent="Sem ligação à internet. As notificações carregadas continuam disponíveis.";
  status.hidden=false;
 }
 const button=$("notificationsRealtimeReconnect");
 if(button){button.disabled=false;button.hidden=false;}
});
window.addEventListener("online",()=>{
 if(!user)return;
 notificationReconnectInProgress=false;
 setupNotificationsRealtime();
});

document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState!=="visible"||!user||!navigator.onLine)return;
 // Se o canal continua ligado, basta atualizar o que possa ter chegado em segundo plano.
 if(notificationsChannel?.state==="joined"){
  const now=Date.now();
  if(now-notificationLastForegroundSyncAt<15000)return;
  notificationLastForegroundSyncAt=now;
  refreshNotificationsAfterReconnect();
  return;
 }
 // Se o canal ficou suspenso, força uma nova subscrição.
 notificationReconnectInProgress=false;
 setupNotificationsRealtime();
});

window.addEventListener("pagehide",()=>{if(notificationsChannel)db?.removeChannel(notificationsChannel);});

window.addEventListener("pageshow",event=>{
 if(!event.persisted||!user||!navigator.onLine)return;
 const staleChannel=notificationsChannel;
 notificationsChannel=null;
 notificationReconnectInProgress=false;
 if(staleChannel)db?.removeChannel(staleChannel);
 setupNotificationsRealtime();
});

init();

if(db?.auth?.onAuthStateChange){
 db.auth.onAuthStateChange((event,session)=>{
  if(event==="INITIAL_SESSION")return;
  const nextUser=session?.user||null;
  if(event==="SIGNED_OUT"||!nextUser){
   notificationRequestVersion++;
   notificationChannelVersion++;
   const oldChannel=notificationsChannel;
   notificationsChannel=null;
   if(oldChannel)db.removeChannel(oldChannel);
   user=null;
   items=[];
   notificationCursor=null;
   hasMoreNotifications=false;
   loadingMoreNotifications=false;
   notificationBulkUpdating=false;
   pendingNotificationReads.clear();
   pendingFollowRequests.clear();
   notificationPreferences={likes:true,comments:true,follows:true,messages:true,mentions:true};
   notificationReconnectInProgress=false;
   $("markAllRead").hidden=true;
   $("markAllRead").disabled=true;
   $("notificationsRealtimeStatus").hidden=true;
   $("notificationsRealtimeReconnect").hidden=true;
   $("notificationsList").innerHTML='Inicia sessão para consultar notificações. <a class="btn primary" href="index.html">Abrir VibeHub</a>';
   $("notificationsMessage").textContent="";
   return;
  }
  if(user?.id===nextUser.id)return;
  notificationRequestVersion++;
  notificationChannelVersion++;
  const oldChannel=notificationsChannel;
  notificationsChannel=null;
  if(oldChannel)db.removeChannel(oldChannel);
  user=nextUser;
  items=[];
  notificationCursor=null;
  hasMoreNotifications=false;
  loadingMoreNotifications=false;
  notificationBulkUpdating=false;
  pendingNotificationReads.clear();
  pendingFollowRequests.clear();
  notificationPreferences={likes:true,comments:true,follows:true,messages:true,mentions:true};
  notificationReconnectInProgress=false;
  $("markAllRead").hidden=false;
  $("markAllRead").disabled=true;
  $("notificationsRealtimeStatus").hidden=true;
  $("notificationsRealtimeReconnect").hidden=true;
  $("notificationsMessage").textContent="";
  $("notificationsList").textContent="A carregar notificações…";
  Promise.resolve().then(async()=>{
   if(user?.id!==nextUser.id)return;
   const settings=await db.from("account_settings").select("notification_preferences").eq("user_id",nextUser.id).maybeSingle();
   if(settings.error){
    $("notificationsMessage").textContent="Não foi possível carregar as preferências. As notificações serão apresentadas com as definições padrão.";
   }else{
    notificationPreferences={...notificationPreferences,...(settings.data?.notification_preferences||{})};
   }
   if(user?.id!==nextUser.id)return;
   await loadNotificationPage(true);
   if(user?.id===nextUser.id)setupNotificationsRealtime();
  });
 });
}
})();