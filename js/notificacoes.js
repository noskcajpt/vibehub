(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);let user=null,items=[];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function render(){
 const unread=items.some(n=>!n.is_read);
 $("markAllRead").hidden=!unread;
 $("markAllRead").disabled=!unread;
 if(!items.length){
  $("notificationsList").innerHTML='<div class="muted" style="padding:20px 0">Estás em dia. Não tens notificações.</div>';
  return;
 }
 $("notificationsList").innerHTML=items.map(n=>{
  const t=n.message||n.content||n.title||"Nova atividade";
  const low=String(t).toLowerCase();
  return '<article class="notification '+(!n.is_read?"unread":"")+'"><div class="notification-icon">'+(low.includes("coment")?"💬":"♥")+'</div><div style="min-width:0;flex:1"><div class="notification-text">'+esc(t)+'</div><small>'+esc(n.created_at?new Date(n.created_at).toLocaleString("pt-PT"):"")+'</small></div>'+(!n.is_read?'<span class="muted">Nova</span>':"")+'</article>';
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