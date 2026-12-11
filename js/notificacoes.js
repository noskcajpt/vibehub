(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);let user=null,items=[];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function notificationKind(text){
 const value=String(text||"").toLowerCase();
 if(value.includes("coment"))return {icon:"▤",kind:"comment"};
 if(value.includes("mensag"))return {icon:"✉",kind:"message"};
 if(value.includes("segui")||value.includes("follow"))return {icon:"＋",kind:"follow"};
 if(value.includes("gosto")||value.includes("like")||value.includes("curti"))return {icon:"♥",kind:"like"};
 return {icon:"✦",kind:"general"};
}
function notificationDate(value){
 if(!value)return "";
 const date=new Date(value);
 if(Number.isNaN(date.getTime()))return "";
 const now=new Date();
 if(date.toDateString()===now.toDateString())return date.toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"});
 return date.toLocaleDateString("pt-PT",{day:"2-digit",month:"short"});
}
function render(){
 const unread=items.some(n=>!n.is_read);
 $("markAllRead").hidden=!unread;
 $("markAllRead").disabled=!unread;
 if(!items.length){
  $("notificationsList").innerHTML='<div class="notifications-empty"><span class="notifications-empty-icon">♢</span><strong>Estás em dia</strong><span>Quando houver novidades, aparecem aqui.</span></div>';
  return;
 }
 $("notificationsList").innerHTML=items.map(n=>{
  const message=n.message||n.content||n.title||"Nova atividade";
  const type=notificationKind(message),isUnread=!n.is_read;
  return '<article class="notification-card '+(isUnread?"is-unread":"")+'">'+
   '<span class="notification-card-icon '+type.kind+'">'+type.icon+'</span>'+
   '<div class="notification-card-body"><div class="notification-card-text">'+esc(message)+'</div><time>'+esc(notificationDate(n.created_at))+'</time></div>'+
   (isUnread?'<span class="notification-unread-dot" aria-label="Não lida"></span>':'')+
  '</article>';
 }).join("");
}
async function init(){if(!db){$("notificationsList").textContent="Sem ligação ao Supabase.";return;}const s=await window.vibeSession();user=s?.user;if(user)$("markAllRead").hidden=false;if(!user){$("markAllRead").hidden=true;$("markAllRead").disabled=true;$("notificationsList").innerHTML='Inicia sessão para consultar notificações. <a class="btn primary" href="index.html">Abrir VibeHub</a>';return;}const r=await db.from("notifications").select("*").eq("user_id",user.id).order("created_at",{ascending:false}).limit(50);if(r.error){$("notificationsList").textContent="Não foi possível carregar: "+r.error.message;return;}items=r.data||[];render();}
$("markAllRead").addEventListener("click",async()=>{
 const ids=items.filter(n=>!n.is_read).map(n=>n.id);
 if(!user||!ids.length)return;
 const button=$("markAllRead");
 button.disabled=true;
 button.textContent="A atualizar…";
 $("notificationsMessage").textContent="";
 try{
  const r=await db.from("notifications").update({is_read:true}).in("id",ids);
  if(r.error)throw r.error;
  items=items.map(n=>({...n,is_read:true}));
  $("notificationsMessage").textContent="Todas as notificações foram marcadas como lidas.";
  render();
 }catch(error){
  $("notificationsMessage").textContent="Não foi possível atualizar: "+(error.message||"erro desconhecido");
  button.disabled=false;
 }finally{
  button.textContent="Marcar todas como lidas";
 }
});
init();
})();