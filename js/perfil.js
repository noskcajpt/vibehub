(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);
let user=null,profile=null,own=false,following=false,profilePosts=[];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=name=>String(name||"V").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
const displayName=p=>p?.display_name||p?.name||p?.username||"Utilizador";
const avatarMarkup=p=>p?.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':esc(initials(displayName(p)));
function postCard(post){
 const media=post.media_url?(post.media_type==="video"?'<video src="'+esc(post.media_url)+'" muted playsinline preload="metadata"></video>':'<img src="'+esc(post.media_url)+'" alt="">'):'<div class="vh-profile-text-post">'+esc(post.description||post.title||"Publicação")+'</div>';
 const title=post.media_url?(post.title||post.description||""):"";
 return '<article class="vh-profile-post">'+media+(title?'<span class="vh-profile-post-title">'+esc(title)+'</span>':'')+'</article>';
}
async function load(){
 if(!db){$("profileContent").textContent="Não foi possível ligar ao serviço.";return;}
 const session=await window.vibeSession?.();user=session?.user||null;
 if(!user){$("profileContent").innerHTML='<div class="vh-profile-empty">Inicia sessão para consultar perfis.<a href="index.html">Entrar</a></div>';return;}
 const targetId=new URLSearchParams(location.search).get("id")||user.id;own=String(targetId)===String(user.id);
 const result=await db.from("profiles").select("id,display_name,name,username,bio,avatar_url,created_at").eq("id",targetId).maybeSingle();
 if(result.error||!result.data){$("profileContent").innerHTML='<div class="vh-profile-empty">Este perfil não está disponível.</div>';return;}
 profile=result.data;
catch(e){button.textContent="Tentar novamente";console.warn("Seguir perfil:",e.message);}
 finally{button.disabled=false;}
}
load();
})();