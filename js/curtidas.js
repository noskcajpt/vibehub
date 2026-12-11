(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=n=>String(n||"V").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
async function loadLikedPosts(){
 const grid=$("likedPostsGrid");
 if(!db){grid.innerHTML='<div class="vh-liked-empty">Não foi possível ligar ao serviço.</div>';return;}
 try{
  const session=await window.vibeSession?.(),user=session?.user;
  if(!user){grid.innerHTML='<div class="vh-liked-empty">Inicia sessão para veres as publicações que curtiste.</div>';return;}
  const likesRes=await db.from("likes").select("post_id,created_at").eq("user_id",user.id).order("created_at",{ascending:false});
  if(likesRes.error)throw likesRes.error;
  const ids=[...new Set((likesRes.data||[]).map(x=>String(x.post_id)).filter(Boolean))];
  if(!ids.length){grid.innerHTML='<div class="vh-liked-empty">Ainda não curtiste nenhuma publicação.</div>';return;}
  const postsRes=await db.from("posts").select("*").in("id",ids);
  if(postsRes.error)throw postsRes.error;
  const byPost=new Map((postsRes.data||[]).map(p=>[String(p.id),p]));
  const ordered=ids.map(id=>byPost.get(id)).filter(Boolean);
  const creatorIds=[...new Set(ordered.map(p=>p.creator_id).filter(Boolean))];
  let profiles=[];
  if(creatorIds.length){
   const profileRes=await db.from("profiles").select("id,display_name,name,username,avatar_url").in("id",creatorIds);
   if(!profileRes.error)profiles=profileRes.data||[];
  }
  const profileMap=new Map(profiles.map(p=>[String(p.id),p]));
  grid.innerHTML=ordered.map(post=>{
   const profile=profileMap.get(String(post.creator_id))||{};
   const name=profile.display_name||profile.name||profile.username||"Criador";
   const premium=post.access_type==="premium"||post.access_type==="exclusive";
   const mediaUrl=premium?(post.preview_url||""): (post.media_url||"");
   let media="";
   if(mediaUrl){
    const isVideo=!premium&&(post.media_type==="video"||/\.(mp4|webm|mov|m4v)(\?|$)/i.test(mediaUrl));
    media=isVideo?'<video src="'+esc(mediaUrl)+'" muted playsinline preload="metadata"></video>':'<img src="'+esc(mediaUrl)+'" alt="" loading="lazy">';
   }else{
    media='<div class="vh-liked-text">'+esc(post.title||post.description||"Publicação")+'</div>';
   }
   const title=post.title||post.description||"";
   const avatar=profile.avatar_url?'<img src="'+esc(profile.avatar_url)+'" alt="">':initials(name);
   return '<a class="vh-liked-card" href="index.html?post='+encodeURIComponent(post.id)+'" aria-label="Abrir publicação de '+esc(name)+'">'+
    '<div class="vh-liked-media">'+media+(premium?'<span class="vh-liked-lock">✦ Premium</span>':'')+
    '<div class="vh-liked-overlay"><span class="vh-liked-avatar">'+avatar+'</span><span class="vh-liked-name">'+esc(name)+'</span>'+(title?'<span class="vh-liked-title">'+esc(title)+'</span>':'')+'</div></div></a>';
  }).join("");
 }catch(error){
  console.error("Publicações curtidas:",error);
  grid.innerHTML='<div class="vh-liked-empty">Não foi possível carregar as publicações curtidas. Atualiza a página e tenta novamente.</div>';
 }
}
loadLikedPosts();
})();