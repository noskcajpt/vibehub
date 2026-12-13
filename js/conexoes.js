(()=>{
"use strict";
const db=window.vibeSupabase,$=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const initials=v=>String(v||"V").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
async function init(){
 const params=new URLSearchParams(location.search),type=params.get("type")==="following"?"following":"followers";
 const session=await db.auth.getSession(),me=session.data?.session?.user;
 const target=params.get("id")||me?.id;
 $("connectionsTitle").textContent=type==="followers"?"Seguidores":"A seguir";
 if(!target){$("connectionsList").innerHTML='<div class="vh-connections-empty">Perfil não encontrado.</div>';return;}
 const query=type==="followers"
  ?db.from("follows").select("follower_id").eq("following_id",target).eq("status","accepted")
  :db.from("follows").select("following_id").eq("follower_id",target).eq("status","accepted");
 const {data,error}=await query;
 if(error)throw error;
 const ids=(data||[]).map(x=>type==="followers"?x.follower_id:x.following_id).filter(Boolean);
 if(!ids.length){$("connectionsList").innerHTML='<div class="vh-connections-empty">Ainda não há '+(type==="followers"?"seguidores":"contas seguidas")+'.</div>';return;}
 const profiles=await db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").in("id",ids);
 if(profiles.error)throw profiles.error;
 $("connectionsList").innerHTML=(profiles.data||[]).map(p=>{
  const name=p.display_name||p.name||p.username||"Utilizador";
  const avatar=p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':esc(initials(name));
  return '<a class="vh-connection-person" href="perfil.html?id='+encodeURIComponent(p.id)+'"><span class="vh-connection-avatar">'+avatar+'</span><span class="vh-connection-meta"><strong>'+esc(name)+'</strong><small>'+(p.username?"@"+esc(String(p.username).replace(/^@/,"")):"")+'</small></span></a>';
 }).join("")||'<div class="vh-connections-empty">Não foi possível encontrar os perfis.</div>';
}
init().catch(e=>{$("connectionsList").textContent=e.message||"Não foi possível carregar as conexões.";});
})();