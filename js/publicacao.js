(()=> {
const db=window.vibeSupabase;
const $=id=>document.getElementById(id);
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function vhBadgeMarkup(value,avatar=false){
 const badge=value==="blue"||value==="purple"?value:"";
 if(!badge)return "";
 const label=badge==="blue"?"Conta verificada":"Conta com distinção especial";
 return '<span class="vh-verification-badge vh-badge-'+badge+(avatar?' vh-verification-badge-avatar':'')+'" role="img" aria-label="'+label+'" title="'+label+'">✓</span>';
}
const initials=name=>String(name||"V").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
let user=null,post=null,creator=null,liked=false,likeCount=0,comments=[];
const postId=new URLSearchParams(location.search).get("id");
const nameOf=p=>p?.display_name||p?.name||p?.username||"Criador";
const avatarOf=p=>p?.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':esc(initials(nameOf(p)));
function timeOf(value){if(!value)return "";const d=new Date(value);return Number.isNaN(d.getTime())?"":d.toLocaleString("pt-PT",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});}
function safeLinkText(value){return esc(value).replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');}
function mediaMarkup(){
 const premium=post.access_type==="premium"||post.access_type==="exclusive";
 if(premium){
  const preview=post.preview_url?'<div class="vh-single-media premium"><img src="'+esc(post.preview_url)+'" alt="Pré-visualização de conteúdo Premium"><div class="vh-single-lock">🔒 Conteúdo Premium</div></div>':'<div class="vh-single-premium-note">🔒 Esta publicação tem conteúdo Premium.</div>';
  const buy=user&&String(post.creator_id)!==String(user.id)?'<button type="button" class="btn primary" id="singlePremiumBuy">Comprar acesso · '+Number(post.price||0).toFixed(2).replace(".",",")+' €</button>':'';
  return preview+buy;
 }
 if(!post.media_url)return "";
 const video=post.media_type==="video"||/\.(mp4|webm|mov|m4v)(\?|$)/i.test(post.media_url);
 return '<div class="vh-single-media">'+(video?'<video controls playsinline preload="metadata" src="'+esc(post.media_url)+'"></video>':'<img src="'+esc(post.media_url)+'" alt="'+esc(post.title||"Publicação")+'">')+'</div>';
}
function render(){
 const title=post.title||"Publicação";
 const description=post.description||"";
 $("singlePost").innerHTML=
  '<article class="vh-single-card">'+
   '<button class="vh-single-creator" id="creatorLink" type="button">'+
    '<span class="vh-single-avatar">'+avatarOf(creator)+vhBadgeMarkup(creator.verification_badge,true)+'</span><span class="vh-single-creator-meta"><strong>'+esc(nameOf(creator))+vhBadgeMarkup(creator.verification_badge)+'</strong><small>'+(creator?.username?'@'+esc(String(creator.username).replace(/^@/,"")):'')+' · '+esc(timeOf(post.created_at))+'</small></span><span class="vh-single-more">›</span>'+
   '</button>'+
   (title?'<h1 class="vh-single-title">'+esc(title)+'</h1>':'')+
   mediaMarkup()+
   (description?'<div class="vh-single-description">'+safeLinkText(description)+'</div>':'')+
   '<div class="vh-single-actions"><button type="button" id="likeButton" class="vh-single-action '+(liked?'is-liked':'')+'"><span>♥</span><strong>'+likeCount+'</strong><small>Curtidas</small></button><button type="button" id="commentJump" class="vh-single-action"><span>▢</span><strong>'+comments.length+'</strong><small>Comentários</small></button><button type="button" id="shareButton" class="vh-single-action"><span>↗</span><strong>Partilhar</strong></button></div>'+
  '</article>'+
  '<section class="vh-single-comments"><div class="vh-single-comments-head"><h2>Comentários</h2><span>'+comments.length+'</span></div>'+
   '<div id="singleCommentsList" class="vh-single-comments-list">'+commentsMarkup()+'</div>'+
   (user?'<form id="singleCommentForm" class="vh-single-comment-form"><input id="singleCommentInput" maxlength="1000" placeholder="Escreve um comentário..." required><button type="submit" aria-label="Enviar comentário">➤</button></form>':'<p class="vh-single-login-note">Inicia sessão para comentar.</p>')+
  '</section>';
 $("creatorLink").addEventListener("click",()=>{if(post.creator_id)location.href="perfil.html?id="+encodeURIComponent(post.creator_id);});
 $("singlePremiumBuy")?.addEventListener("click",async(event)=>{
  const button=event.currentTarget;if(!user){location.href="index.html?view=login";return;}button.disabled=true;
  try{
   const {data,error}=await db.functions.invoke("create-premium-checkout",{body:{post_id:post.id}});
   if(error)throw error;
   if(!data?.checkout_url)throw new Error(data?.error||"Checkout não disponível.");
   location.assign(data.checkout_url);
  }catch(e){console.error("Checkout Premium:",e);alert(e?.context?.error||e?.message||"Não foi possível iniciar a compra.");button.disabled=false;}
 });
 $("likeButton").addEventListener("click",toggleLike);
 $("commentJump").addEventListener("click",()=>$("singleCommentInput")?.focus());
 $("shareButton").addEventListener("click",sharePost);
 $("singleCommentForm")?.addEventListener("submit",addComment);
}
function commentsMarkup(){
 if(!comments.length)return '<div class="vh-single-empty-comments">Ainda não há comentários. Sê o primeiro a comentar.</div>';
 return comments.map(c=>'<article class="vh-single-comment"><button class="vh-single-comment-avatar" type="button" data-profile="'+esc(c.user_id||"")+'">'+(c.author?avatarOf(c.author):esc(initials(c.authorName)))+vhBadgeMarkup(c.author?.verification_badge,true)+'</button><div class="vh-single-comment-body"><div class="vh-single-comment-bubble"><button type="button" class="vh-single-comment-name" data-profile="'+esc(c.user_id||"")+'">'+esc(c.authorName||"Utilizador")+vhBadgeMarkup(c.author?.verification_badge)+'</button><p>'+esc(c.content||c.text||"")+'</p></div><small>'+esc(timeOf(c.created_at))+'</small></div></article>').join("");
}
async function loadComments(){
 const {data,error}=await db.from("comments").select("*").eq("post_id",postId).order("created_at",{ascending:true});
 if(error){comments=[];return;}
 const rows=data||[];
 const ids=[...new Set(rows.map(c=>c.user_id).filter(Boolean))];
 let byId={};
 if(ids.length){const r=await db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").in("id",ids);if(!r.error)byId=Object.fromEntries((r.data||[]).map(x=>[String(x.id),x]));}
 comments=rows.map(c=>({...c,author:byId[String(c.user_id)]||null,authorName:byId[String(c.user_id)]?nameOf(byId[String(c.user_id)]):(c.user_name||c.username||"Utilizador")}));
}
async function refreshLikes(){
 const r=await db.from("likes").select("user_id").eq("post_id",postId);
 if(!r.error){const rows=r.data||[];likeCount=rows.length;liked=!!user&&rows.some(x=>String(x.user_id)===String(user.id));}
}
async function toggleLike(){
 if(!user){location.href="index.html?view=login";return;}
 const button=$("likeButton");if(!button)return;button.disabled=true;
 try{
  if(liked){const r=await db.from("likes").delete().eq("post_id",postId).eq("user_id",user.id);if(r.error)throw r.error;liked=false;likeCount=Math.max(0,likeCount-1);}
  else{const r=await db.from("likes").insert({post_id:postId,user_id:user.id});if(r.error)throw r.error;liked=true;likeCount++;}
  button.classList.toggle("is-liked",liked);button.querySelector("strong").textContent=String(likeCount);
 }catch(e){alert(e.message||"Não foi possível atualizar a curtida.");}
 finally{button.disabled=false;}
}
async function addComment(event){
 event.preventDefault();const input=$("singleCommentInput"),content=input.value.trim();if(!content||!user)return;
 const button=event.submitter;if(button)button.disabled=true;
 try{const r=await db.from("comments").insert({post_id:postId,user_id:user.id,content});if(r.error)throw r.error;input.value="";await loadComments();render();}
 catch(e){alert(e.message||"Não foi possível enviar o comentário.");}
 finally{if(button)button.disabled=false;}
}
async function sharePost(){
 const url=location.href;
 try{if(navigator.share)await navigator.share({title:post.title||"Publicação VibeHub",url});else{await navigator.clipboard.writeText(url);alert("Link copiado.");}}
 catch(e){if(e.name!=="AbortError")alert("Não foi possível partilhar o link.");}
}
async function load(){
 if(!$("singlePost"))return;
 if(!db){$("singlePost").textContent="Não foi possível ligar ao serviço.";return;}
 if(!postId){$("singlePost").textContent="Publicação não encontrada.";return;}
 try{
  const session=await window.vibeSession?.();user=session?.user||null;
  const r=await db.from("posts").select("*").eq("id",postId).maybeSingle();
  if(r.error||!r.data){$("singlePost").innerHTML='<div class="vh-single-error">Esta publicação não está disponível.</div>';return;}
  post=r.data;
  if(post.creator_id){
   let pr=await db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").eq("id",post.creator_id).maybeSingle();
   if(pr.error||!pr.data){
    console.warn("Dados públicos do criador, tentativa alternativa:",pr.error?.message||"perfil não encontrado");
    pr=await db.from("profiles").select("id,display_name,name,username,avatar_url").eq("id",post.creator_id).maybeSingle();
   }
   creator=pr.data||{id:post.creator_id,display_name:"Criador"};
  }
  if(!creator)creator={display_name:"Criador"};
  await Promise.all([loadComments(),refreshLikes()]);
  render();
 }catch(e){console.error("Publicação:",e);$("singlePost").innerHTML='<div class="vh-single-error">Não foi possível carregar esta publicação. Tenta novamente.</div>';}
}
$("backButton").addEventListener("click",()=>{if(history.length>1)history.back();else location.href="perfil.html";});
$("sharePost").addEventListener("click",()=>post&&sharePost());
document.addEventListener("click",event=>{const target=event.target.closest("[data-profile]");if(target?.dataset.profile)location.href="perfil.html?id="+encodeURIComponent(target.dataset.profile)+"&source=comment";});
load();
})();