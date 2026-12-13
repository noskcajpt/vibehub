(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);
let user=null,profile=null,own=false,following=false,followPending=false,profilePosts=[],profileOnly=false,incomingRequests=[];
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
 const media=post.media_url?(post.media_type==="video"?'<video src="'+esc(post.media_url)+'" muted playsinline preload="metadata"></video>':'<img src="'+esc(post.media_url)+'" alt="">'):'<div class="vh-profile-text-post">'+esc(post.description||post.title||"Publicação")+'</div>';
 const title=post.media_url?(post.title||post.description||""):"";
 const menu=own?'<button class="vh-profile-post-dots" type="button" data-profile-menu="'+esc(post.id)+'" aria-label="Opções da publicação" aria-expanded="false">⋯</button><div class="vh-profile-post-menu" data-profile-menu-box="'+esc(post.id)+'" hidden><button type="button" data-profile-edit="'+esc(post.id)+'">Editar</button><button type="button" class="danger" data-profile-delete="'+esc(post.id)+'">Eliminar</button></div>':"";
 return '<div class="vh-profile-post-item">'+menu+'<a class="vh-profile-post-link" data-post-id="'+esc(post.id)+'" href="publicacao.html?id='+encodeURIComponent(post.id)+'" aria-label="Abrir publicação"><article class="vh-profile-post">'+media+(title?'<span class="vh-profile-post-title">'+esc(title)+'</span>':'')+'</article></a></div>';
}
async function load(){
 const container=$("profileContent");
 if(!db){container.textContent="Não foi possível ligar ao serviço.";return;}
 try{
  const {data:sessionData,error:sessionError}=await db.auth.getSession();if(sessionError)throw sessionError;user=sessionData?.session?.user||null;
  const params=new URLSearchParams(location.search);
  const targetId=params.get("id")||(user?.id||"");
  if(!targetId){container.innerHTML='<div class="vh-profile-empty">Perfil não encontrado.</div>';return;}
  profileOnly=params.get("source")==="comment";
  own=!!user&&String(targetId)===String(user.id);
  let result=await db.from("profiles").select("id,display_name,name,username,bio,avatar_url,created_at,verification_badge").eq("id",targetId).maybeSingle();
  if(result.error)throw result.error;
  if(!result.data&&String(targetId)!==String(user?.id||"")){
   const usernameTarget=String(targetId).replace(/^@/,"");
   if(usernameTarget){
    result=await db.from("profiles").select("id,display_name,name,username,bio,avatar_url,created_at,verification_badge").eq("username",usernameTarget).maybeSingle();
    if(result.error)throw result.error;
   }
  }
  if(!result.data){container.innerHTML='<div class="vh-profile-empty">Este perfil não está disponível.</div>';return;}
  profile=result.data;
  own=!!user&&String(profile.id)===String(user.id);
  const [followersRes,followingRes,postsRes,followState]=await Promise.all([
   db.from("follows").select("id",{count:"exact",head:true}).eq("following_id",targetId).eq("status","accepted"),
   db.from("follows").select("id",{count:"exact",head:true}).eq("follower_id",targetId).eq("status","accepted"),
   profileOnly?Promise.resolve({data:[]}):db.from("posts").select("*").eq("creator_id",targetId).order("created_at",{ascending:false}),
   (!user||own)?Promise.resolve({data:null}):db.from("follows").select("id,status").eq("follower_id",user.id).eq("following_id",targetId).maybeSingle()
  ]);
  profilePosts=postsRes.data||[];
  const postIds=profilePosts.map(p=>p.id).filter(Boolean);let likes=0;
  if(postIds.length){const lr=await db.from("likes").select("id",{count:"exact",head:true}).in("post_id",postIds);likes=lr.count||0;}
  following=followState.data?.status==="accepted";followPending=followState.data?.status==="pending";
  incomingRequests=[];
  if(own){const req=await db.from("follows").select("id,follower_id,created_at").eq("following_id",user.id).eq("status","pending").order("created_at",{ascending:false});if(req.error)throw req.error;const ids=(req.data||[]).map(x=>x.follower_id);if(ids.length){const people=await db.from("profiles").select("id,username,display_name,name,avatar_url").in("id",ids);if(people.error)throw people.error;incomingRequests=(req.data||[]).map(x=>({...x,profile:(people.data||[]).find(p=>p.id===x.follower_id)})).filter(x=>x.profile);}}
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
  '<div class="vh-profile-hero"><div class="vh-profile-avatar">'+avatarMarkup(profile)+vhBadgeMarkup(profile.verification_badge,true)+'</div><div class="vh-profile-identity"><h1>'+esc(name)+vhBadgeMarkup(profile.verification_badge)+'</h1><p>'+esc(username)+'</p></div></div>'+
  (profile.bio?'<p class="vh-profile-bio">'+esc(profile.bio)+'</p>':'')+
  '<div class="vh-profile-stats"><div><strong>'+stats.followers+'</strong><span>Seguidores</span></div><div><strong>'+stats.following+'</strong><span>A seguir</span></div>'+(profileOnly?'':'<div><strong>'+stats.likes+'</strong><span>Curtidas</span></div>')+'</div>'+
  (!own?'<div class="vh-profile-actions"><button id="profileFollowBtn" class="vh-profile-primary" type="button">'+(following?"A seguir":followPending?"Pedido enviado":"Seguir")+'</button><button class="vh-profile-secondary" type="button" onclick="location.href=\'conversa.html?id='+encodeURIComponent(profile.id)+'\'">Mensagem</button></div>':'<div class="vh-profile-actions"><button class="vh-profile-secondary" type="button" onclick="location.href=\'editar-perfil.html\'">Editar perfil</button></div>')+
  (own&&incomingRequests.length?'<section class="vh-follow-requests"><h2>Pedidos para seguir</h2>'+incomingRequests.map(x=>'<div class="event-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0"><a href="perfil.html?id='+encodeURIComponent(x.follower_id)+'">'+esc(displayName(x.profile))+' · @'+esc(x.profile.username||"") + '</a><span><button type="button" data-follow-accept="'+esc(x.id)+'">Aceitar</button> <button type="button" data-follow-reject="'+esc(x.id)+'">Recusar</button></span></div>').join("")+'</section>':"")+
  (profileOnly?'':'<div class="vh-profile-posts-head"><h2>Publicações</h2><span>'+stats.posts+'</span></div><div class="vh-profile-post-grid">'+postsHtml+'</div>');
 $("profileFollowBtn")?.addEventListener("click",toggleFollow);

}
async function toggleFollow(){
 const button=$("profileFollowBtn");if(!button||!user||!profile)return;button.disabled=true;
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
  const count=$("profileContent").querySelector(".vh-profile-stats div:first-child strong");
  if(count&&following)count.textContent=String(Number(count.textContent)+1);
  if(count&&!following&&!followPending)count.textContent=String(Math.max(0,Number(count.textContent)-1));
 }catch(error){
  button.textContent="Tentar novamente";console.warn("Seguir perfil:",error.message);
 }finally{button.disabled=false;}
}
document.addEventListener("click",async event=>{
 const accept=event.target.closest("[data-follow-accept]");
 const reject=event.target.closest("[data-follow-reject]");
 if(accept||reject){
  const button=accept||reject,id=button.dataset.followAccept||button.dataset.followReject;
  button.disabled=true;
  try{
   const result=accept
    ?await db.from("follows").update({status:"accepted"}).eq("id",id).eq("following_id",user.id).eq("status","pending")
    :await db.from("follows").delete().eq("id",id).eq("following_id",user.id).eq("status","pending");
   if(result.error)throw result.error;
   await load();
  }catch(error){button.disabled=false;window.alert(error.message||"Não foi possível atualizar o pedido.");}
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