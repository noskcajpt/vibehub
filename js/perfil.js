(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);
let user=null,profile=null,own=false,following=false,followPending=false,blocked=false,muted=false,profilePosts=[],profileOnly=false;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function vhBadgeMarkup(value,avatar=false){
 const badge=value==="blue"||value==="purple"?value:"";
 if(!badge)return "";
 const label=badge==="blue"?"Conta verificada":"Conta com distinção especial";
 return '<span class="vh-verification-badge vh-badge-'+badge+(avatar?' vh-verification-badge-avatar':'')+'" role="img" aria-label="'+label+'" title="'+label+'">✓</span>';
}
const initials=name=>String(name||"V").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
const displayName=p=>p?.display_name||p?.name||p?.username||"Utilizador";
const avatarMarkup=p=>p?.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':esc(initials(displayName(p)));
function postCard(post){
 const mediaUrl=String(post.media_url||"").startsWith("private:")?(post.displayMediaUrl||""):(post.displayMediaUrl||post.media_url);
 const media=mediaUrl?(post.media_type==="video"?'<video src="'+esc(mediaUrl)+'" muted playsinline preload="metadata"></video>':'<img src="'+esc(mediaUrl)+'" alt="">'):'<div class="vh-profile-text-post">'+esc(post.description||post.title||"Publicação")+'</div>';
 const title=post.media_url?(post.title||post.description||""):"";
 const menu=own&&String(post.creator_id)===String(user?.id)?'<button class="vh-profile-post-dots" type="button" data-profile-menu="'+esc(post.id)+'" aria-label="Opções da publicação" aria-expanded="false">⋯</button><div class="vh-profile-post-menu" data-profile-menu-box="'+esc(post.id)+'" hidden><button type="button" data-profile-edit="'+esc(post.id)+'">Editar</button><button type="button" class="danger" data-profile-delete="'+esc(post.id)+'">Eliminar</button></div>':"";
 return '<div class="vh-profile-post-item">'+(post.isRepost?'<span class="vh-repost-label">Repostado</span>':'')+menu+'<a class="vh-profile-post-link" data-post-id="'+esc(post.id)+'" href="publicacao.html?id='+encodeURIComponent(post.id)+'" aria-label="Abrir publicação"><article class="vh-profile-post">'+media+(title?'<span class="vh-profile-post-title">'+esc(title)+'</span>':'')+'</article></a></div>';
}
async function load(){
 const container=$("profileContent");
 if(!db){container.textContent="Não foi possível ligar ao serviço.";return;}
 try{
  const {data:sessionData,error:sessionError}=await db.auth.getSession();if(sessionError)throw sessionError;user=sessionData?.session?.user||null;
  const params=new URLSearchParams(location.search);
  let targetId=params.get("id")||(params.get("username")?null:(user?.id||""));
  if(!targetId&&!params.get("username")){container.innerHTML='<div class="vh-profile-empty">Perfil não encontrado.</div>';return;}
  profileOnly=params.get("source")==="comment";
  own=!!user&&String(targetId)===String(user.id);
  const profileSelect="id,display_name,name,username,bio,avatar_url,created_at,verification_badge,cover_url,website_url";
  let result=params.get("username")
    ?await db.from("profiles").select(profileSelect).eq("username",String(params.get("username")).replace(/^@/,"")).maybeSingle()
    :await db.from("profiles").select(profileSelect).eq("id",targetId).maybeSingle();
  if(result.error)throw result.error;
  if(!result.data&&targetId&&String(targetId)!==String(user?.id||"")){
   const usernameTarget=String(targetId).replace(/^@/,"");
   if(usernameTarget){result=await db.from("profiles").select(profileSelect).eq("username",usernameTarget).maybeSingle();if(result.error)throw result.error;}
  }
  if(!result.data){container.innerHTML='<div class="vh-profile-empty">Este perfil não está disponível.</div>';return;}
  profile=result.data;
  targetId=profile.id;
  own=!!user&&String(profile.id)===String(user.id);
  const [followersRes,followingRes,postsRes,followState,repostsRes,blockState,muteState]=await Promise.all([
   db.from("follows").select("id",{count:"exact",head:true}).eq("following_id",targetId).eq("status","accepted"),
   db.from("follows").select("id",{count:"exact",head:true}).eq("follower_id",targetId).eq("status","accepted"),
   profileOnly?Promise.resolve({data:[]}):db.from("posts").select("*").eq("creator_id",targetId).order("created_at",{ascending:false}),
   (!user||own)?Promise.resolve({data:null}):db.from("follows").select("id,status").eq("follower_id",user.id).eq("following_id",targetId).maybeSingle(),
   (profileOnly||!own)?Promise.resolve({data:[]}):db.from("post_reposts").select("post_id,created_at").eq("user_id",targetId).order("created_at",{ascending:false}),
    (!user||own)?Promise.resolve({data:null}):db.from("user_blocks").select("blocked_id").eq("blocker_id",user.id).eq("blocked_id",targetId).maybeSingle(),
    (!user||own)?Promise.resolve({data:null}):db.from("user_mutes").select("muted_id").eq("muter_id",user.id).eq("muted_id",targetId).maybeSingle()
  ]);
  profilePosts=postsRes.data||[];
  const ownPostIds=new Set(profilePosts.map(x=>String(x.id)));
  const repostIds=(repostsRes.data||[]).map(x=>x.post_id).filter(id=>!ownPostIds.has(String(id)));
  if(repostIds.length){
   const reposted=await db.from("posts").select("*").in("id",repostIds);
   if(reposted.error)throw reposted.error;
   const byId=new Map((reposted.data||[]).map(x=>[String(x.id),x]));
   const repostRows=(repostsRes.data||[]).map(x=>byId.get(String(x.post_id))).filter(Boolean).map(x=>({...x,isRepost:true}));
   profilePosts=[...profilePosts,...repostRows];
  }
  await Promise.all(profilePosts.filter(p=>String(p.media_url||"").startsWith("private:")).map(async post=>{const signed=await db.storage.from("private-media").createSignedUrl(String(post.media_url).slice(8),300);if(!signed.error&&signed.data?.signedUrl)post.displayMediaUrl=signed.data.signedUrl;}));
  const postIds=profilePosts.map(p=>p.id).filter(Boolean);let likes=0;
  if(postIds.length){const lr=await db.from("likes").select("id",{count:"exact",head:true}).in("post_id",postIds);likes=lr.count||0;}
  following=followState.data?.status==="accepted";followPending=followState.data?.status==="pending";
   blocked=!!blockState.data;muted=!!muteState.data;
  render({followers:followersRes.count||0,following:followingRes.count||0,likes,posts:profilePosts.length});
 }catch(error){
  console.error("Perfil:",error);
  container.innerHTML='<div class="vh-profile-empty">Não foi possível carregar este perfil. Atualiza a página e tenta novamente.</div>';
 }
}
function render(stats){
 const name=displayName(profile),username=profile.username?"@"+String(profile.username).replace(/^@/,""):"";
 const postsHtml=profilePosts.length?profilePosts.map(postCard).join(""):'<div class="vh-profile-empty vh-profile-no-posts">Ainda não existem publicações.</div>';
 $("profileContent").innerHTML=
  (profile.cover_url?'<div class="vh-profile-cover"><img src="'+esc(profile.cover_url)+'" alt=""></div>':'')+
  '<div class="vh-profile-hero"><div class="vh-profile-avatar">'+avatarMarkup(profile)+vhBadgeMarkup(profile.verification_badge,true)+'</div><div class="vh-profile-identity"><h1>'+esc(name)+vhBadgeMarkup(profile.verification_badge)+'</h1><p>'+esc(username)+'</p></div></div>'+
  (profile.bio?'<p class="vh-profile-bio">'+esc(profile.bio)+'</p>':'')+
  (profile.website_url?'<p class="vh-profile-website"><a href="'+esc(/^https?:\/\//i.test(profile.website_url)?profile.website_url:'https://'+profile.website_url)+'" target="_blank" rel="noopener noreferrer">'+esc(profile.website_url)+'</a></p>':'')+
  (profile.created_at?'<p class="vh-profile-joined">No VibeHub desde '+new Date(profile.created_at).toLocaleDateString("pt-PT",{month:"long",year:"numeric"})+'</p>':'')+
  '<div class="vh-profile-stats"><a href="conexoes.html?id='+encodeURIComponent(profile.id)+'&type=followers"><strong>'+stats.followers+'</strong><span>Seguidores</span></a><a href="conexoes.html?id='+encodeURIComponent(profile.id)+'&type=following"><strong>'+stats.following+'</strong><span>A seguir</span></a>'+(profileOnly?'':'<div><strong>'+stats.likes+'</strong><span>Curtidas</span></div>')+'</div>'+
   (!own?'<div class="vh-profile-actions"><button id="profileFollowBtn" class="vh-profile-primary" type="button">'+(following?"A seguir":followPending?"Pedido enviado":"Seguir")+'</button><button class="vh-profile-secondary" type="button" onclick="location.href=\'conversa.html?id='+encodeURIComponent(profile.id)+'\'">Mensagem</button><button class="vh-profile-secondary" type="button" data-profile-action="mute">'+(muted?"Retirar silêncio":"Silenciar")+'</button><button class="vh-profile-secondary" type="button" data-profile-action="block">'+(blocked?"Desbloquear":"Bloquear")+'</button><button class="vh-profile-secondary" type="button" data-profile-action="report">Denunciar</button></div>':'<div class="vh-profile-actions"><button class="vh-profile-secondary" type="button" onclick="location.href=\'editar-perfil.html\'">Editar perfil</button></div>')+
  (profileOnly?'':'<div class="vh-profile-posts-head"><h2>Publicações</h2><span>'+stats.posts+'</span></div><div class="vh-profile-post-grid">'+postsHtml+'</div>');
 $("profileFollowBtn")?.addEventListener("click",toggleFollow);

}
async function toggleFollow(){
 const button=$("profileFollowBtn");if(!button||!user||!profile)return;button.disabled=true;
 const wasFollowing=following;
 try{
  if(following||followPending){
   const r=await db.from("follows").delete().eq("follower_id",user.id).eq("following_id",profile.id);
   if(r.error)throw r.error;following=false;followPending=false;
  }else{
   const r=await db.from("follows").insert({follower_id:user.id,following_id:profile.id,status:"accepted"});
   if(r.error)throw r.error;
   const check=await db.from("follows").select("status").eq("follower_id",user.id).eq("following_id",profile.id).maybeSingle();
   if(check.error)throw check.error;
   following=check.data?.status==="accepted";followPending=check.data?.status==="pending";
  }
  button.textContent=following?"A seguir":followPending?"Pedido enviado":"Seguir";
  const count=$("profileContent").querySelector('.vh-profile-stats a[href*="type=followers"] strong');
  if(count&&wasFollowing!==following){
   const delta=following?1:-1;
   count.textContent=String(Math.max(0,Number(count.textContent)+delta));
  }
 }catch(error){
  button.textContent="Tentar novamente";console.warn("Seguir perfil:",error.message);
 }finally{button.disabled=false;}
}
document.addEventListener("click",async event=>{
 const social=event.target.closest("[data-profile-action]");
 if(social&&profile&&!own&&user){
  const action=social.dataset.profileAction;
  social.disabled=true;
  try{
   if(action==="block"){
    if(blocked){const r=await db.from("user_blocks").delete().eq("blocker_id",user.id).eq("blocked_id",profile.id);if(r.error)throw r.error;blocked=false;social.textContent="Bloquear";alert("Conta desbloqueada.");}
    else{if(!confirm("Bloquear esta conta? Deixará de poder interagir contigo.")){social.disabled=false;return;}const r=await db.from("user_blocks").insert({blocker_id:user.id,blocked_id:profile.id});if(r.error&&r.error.code!=="23505")throw r.error;blocked=true;social.textContent="Desbloquear";alert("Conta bloqueada.");}
   }else if(action==="mute"){
    if(muted){const r=await db.from("user_mutes").delete().eq("muter_id",user.id).eq("muted_id",profile.id);if(r.error)throw r.error;muted=false;social.textContent="Silenciar";alert("Silêncio retirado.");}
    else{const r=await db.from("user_mutes").insert({muter_id:user.id,muted_id:profile.id});if(r.error&&r.error.code!=="23505")throw r.error;muted=true;social.textContent="Retirar silêncio";alert("Conta silenciada. As publicações deixam de aparecer no teu feed.");}
   }else if(action==="report"){
    const reason=prompt("Indica o motivo: spam, assédio, discurso de ódio, fraude ou outro.");
    if(!reason){social.disabled=false;return;}
    const map={"spam":"spam","assédio":"harassment","assedio":"harassment","discurso de ódio":"hate","fraude":"fraud","outro":"other"};
    const value=map[reason.trim().toLowerCase()]||"other";
    const r=await db.from("content_reports").insert({reporter_id:user.id,target_type:"profile",target_id:profile.id,reason:value,details:reason.trim()});
    if(r.error)throw r.error;
    alert("Denúncia enviada à moderação.");
   }
  }catch(error){alert(error.message||"Não foi possível concluir esta ação.");social.disabled=false;}
  social.disabled=false;
  return;
 }
 const dots=event.target.closest("[data-profile-menu]");
 if(dots){
  event.preventDefault();event.stopPropagation();
  const id=dots.dataset.profileMenu;
  const box=Array.from(document.querySelectorAll(".vh-profile-post-menu")).find(item=>item.dataset.profileMenuBox===id);
  const opening=box?.hidden;
  document.querySelectorAll(".vh-profile-post-menu").forEach(menu=>menu.hidden=true);
  document.querySelectorAll(".vh-profile-post-dots").forEach(button=>button.setAttribute("aria-expanded","false"));
  if(box&&opening){box.hidden=false;dots.setAttribute("aria-expanded","true");}
  return;
 }
 const edit=event.target.closest("[data-profile-edit]");
 if(edit){
  event.preventDefault();event.stopPropagation();
  window.location.assign(new URL("index.html?post="+encodeURIComponent(edit.dataset.profileEdit)+"&edit=1",window.location.href).href);
  return;
 }
 const remove=event.target.closest("[data-profile-delete]");
 if(remove){
  event.preventDefault();event.stopPropagation();
  const id=remove.dataset.profileDelete;
  const post=profilePosts.find(item=>String(item.id)===String(id));
  if(!own||!post||!user||String(post.creator_id)!==String(user.id))return;
  if(!window.confirm("Queres mesmo eliminar esta publicação? Esta ação não pode ser desfeita."))return;
  remove.disabled=true;
  try{
   const {error}=await db.from("posts").delete().eq("id",id).eq("creator_id",user.id);
   if(error)throw error;
   profilePosts=profilePosts.filter(item=>String(item.id)!==String(id));
   const grid=document.querySelector(".vh-profile-post-grid");
   if(grid)grid.innerHTML=profilePosts.length?profilePosts.map(postCard).join(""):'<div class="vh-profile-empty vh-profile-no-posts">Ainda não existem publicações.</div>';
   const count=document.querySelector(".vh-profile-posts-head span");
   if(count)count.textContent=String(profilePosts.length);
  }catch(error){window.alert(error.message||"Não foi possível eliminar a publicação.");remove.disabled=false;}
  return;
 }
 if(!event.target.closest(".vh-profile-post-menu")){
  document.querySelectorAll(".vh-profile-post-menu").forEach(menu=>menu.hidden=true);
  document.querySelectorAll(".vh-profile-post-dots").forEach(button=>button.setAttribute("aria-expanded","false"));
 }
 const link=event.target.closest(".vh-profile-post-link");
 if(!link)return;
 const postId=link.dataset.postId;
 if(!postId)return;
 event.preventDefault();event.stopPropagation();
 window.location.assign(new URL("publicacao.html?id="+encodeURIComponent(postId),window.location.href).href);
},true);
load();
})();