(()=>{
const db=window.vibeSupabase;
let user=null,profiles=[],posts=[],following=new Set(),profilesById=new Map();
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const name=p=>p.display_name||p.name||p.username||"Utilizador";
const safePublicMedia=value=>{
 try{
  const url=new URL(String(value||""),location.origin);
  if(url.protocol!=="https:"||url.hostname!=="nxurfosepxatjsbfqnks.supabase.co")return "";
  if(!url.pathname.startsWith("/storage/v1/object/public/media/"))return "";
  return url.href;
 }catch{return "";}
};
const avatar=p=>{
 const url=safePublicMedia(p.avatar_url);
 return url?'<img src="'+esc(url)+'" alt="">':esc(name(p).trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"V");
};
function render(){
 const q=$("searchInput").value.trim().toLowerCase();
 const people=profiles.filter(p=>(name(p)+" "+(p.username||"")).toLowerCase().includes(q));
 const content=posts.filter(p=>((p.title||"")+" "+(p.description||"")).toLowerCase().includes(q));
 let html="";
 if(people.length){
  html+='<h2 class="section-title">Pessoas</h2>'+people.map(p=>'<article class="result-card"><div class="person"><div class="avatar">'+avatar(p)+'</div><div><strong>'+esc(name(p))+'</strong><div class="handle">'+(p.username?"@"+esc(p.username.replace(/^@/,"")):"VibeHub")+'</div></div></div><a class="btn action" href="perfil.html?id='+encodeURIComponent(p.id)+'">Ver perfil</a>'+(user&&p.id!==user.id?'<button class="btn action" data-follow="'+esc(p.id)+'">'+(following.has(p.id)?"A seguir":"Seguir")+'</button>':"")+'</article>').join("");
 }
 if(content.length){
  html+='<h2 class="section-title">Publicações</h2>'+content.map(p=>{
   const creator=profilesById.get(String(p.creator_id))||{};
   const creatorName=name(creator);
   const creatorAvatar=avatar(creator);
   const isPremium=p.access_type==="premium"||p.access_type==="exclusive";
   const publicMedia=isPremium?"":safePublicMedia(p.media_url);
   const mediaAction=isPremium
    ? '<span class="btn action" aria-disabled="true">🔒 Conteúdo Premium</span>'
    : publicMedia
     ? '<a class="btn action" href="'+esc(publicMedia)+'" target="_blank" rel="noopener noreferrer">Ver conteúdo multimédia</a>'
     : '<span class="small">Mídia indisponível</span>';
   return '<article class="result-card"><div class="person"><div class="avatar">'+creatorAvatar+'</div><div><strong>'+esc(creatorName)+'</strong><div class="handle">'+esc(p.created_at?new Date(p.created_at).toLocaleDateString("pt-PT"):"")+'</div></div></div><div class="post-title">'+esc(p.title||"Publicação")+'</div><div class="post-desc">'+esc(p.description||"")+'</div>'+mediaAction+'</article>';
  }).join("");
 }
 $("exploreResults").innerHTML=html||'<div class="empty">Não foram encontrados resultados.</div>';
}
async function init(){
 if(!db){$("exploreResults").innerHTML='<div class="empty">Não foi possível ligar à base de dados.</div>';return;}
 const session=await window.vibeSession();
 user=session?.user||null;
 if(!user){$("exploreResults").innerHTML='<div class="empty">Inicia sessão na aplicação principal para explorar a comunidade.<br><br><a class="btn primary" href="index.html">Abrir VibeHub</a></div>';return;}
 const [pr,po,fo]=await Promise.all([
  db.from("profiles").select("id,display_name,name,username,avatar_url,bio").limit(100),
  db.from("posts").select("id,creator_id,title,description,media_url,media_type,access_type,created_at").order("created_at",{ascending:false}).limit(100),
  db.from("follows").select("following_id").eq("follower_id",user.id)
 ]);
 if(pr.error||po.error){$("exploreResults").innerHTML='<div class="empty">Não foi possível carregar a comunidade. Verifica as permissões das tabelas no Supabase.</div>';return;}
 profiles=pr.data||[];
 profilesById=new Map(profiles.map(p=>[String(p.id),p]));
 posts=po.data||[];
 following=new Set((fo.data||[]).map(x=>x.following_id));
 render();
 if(fo.error)$("exploreNotice").textContent="A lista de pessoas foi carregada, mas não foi possível consultar quem segues.";
}
$("searchForm").addEventListener("submit",e=>{e.preventDefault();render();});
$("searchInput").addEventListener("input",render);
$("exploreResults").addEventListener("click",async e=>{
 const b=e.target.closest("[data-follow]");
 if(!b||!user)return;
 const id=b.dataset.follow;
 b.disabled=true;
 if(following.has(id)){
  const r=await db.from("follows").delete().eq("follower_id",user.id).eq("following_id",id);
  if(!r.error)following.delete(id);
  else $("exploreNotice").textContent=r.error.message;
 }else{
  const r=await db.from("follows").insert({follower_id:user.id,following_id:id});
  if(!r.error)following.add(id);
  else $("exploreNotice").textContent=r.error.message;
 }
 render();
});
init().catch(e=>{$("exploreResults").textContent="Não foi possível carregar a comunidade. Atualiza a página e tenta novamente.";console.error("VibeHub explorar:",e);});
})();