(()=> {
"use strict";
const db=window.vibeSupabase;
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let channel=null, refreshTimer=null, loading=false, latestData={profiles:[],posts:[],likes:[],follows:[]};
const SUPABASE_HOST="nxurfosepxatjsbfqnks.supabase.co";
function mediaUrl(value){
  try{
    const u=new URL(String(value||""),location.origin);
    if(u.protocol!=="https:"||u.hostname!==SUPABASE_HOST)return "";
    if(!u.pathname.startsWith("/storage/v1/object/public/media/"))return "";
    return u.href;
  }catch{return "";}
}
function vhBadgeMarkup(value,avatar=false){
 const badge=value==="blue"||value==="purple"?value:"";
 if(!badge)return "";
 const label=badge==="blue"?"Conta verificada":"Conta com distinção especial";
 return '<span class="vh-verification-badge vh-badge-'+badge+(avatar?' vh-verification-badge-avatar':'')+'" role="img" aria-label="'+label+'" title="'+label+'">✓</span>';
}
function initials(value){
  return String(value||"VibeHub").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
}
function profileName(p){return p.display_name||p.name||p.username||"Utilizador";}
function render(profiles,posts,likes,follows){
  latestData={profiles,posts,likes,follows};
  const query=String(document.getElementById("exploreSearch")?.value||"").trim().toLocaleLowerCase("pt-PT");
  const counts={};
  (likes||[]).forEach(row=>{const id=String(row.post_id||"");if(id)counts[id]=(counts[id]||0)+1;});
  const followerCounts={};
  (follows||[]).forEach(row=>{const id=String(row.following_id||"");if(id)followerCounts[id]=(followerCounts[id]||0)+1;});
  const byId=new Map((profiles||[]).map(p=>[String(p.id),p]));
  const topProfiles=[...(profiles||[])].filter(p=>!query||`${profileName(p)} ${p.username||""}`.toLocaleLowerCase("pt-PT").includes(query)).sort((a,b)=>(followerCounts[String(b.id)]||0)-(followerCounts[String(a.id)]||0)).slice(0,query?30:3);
  const topPosts=[...(posts||[])].filter(p=>p.access_type!=="premium"&&p.access_type!=="exclusive")
    .map(p=>({...p,_likes:counts[String(p.id)]||0,_profile:byId.get(String(p.creator_id))||{}}))
    .filter(p=>!query||(p.access_type==="premium"||p.access_type==="exclusive"?`${p._profile.display_name||""} ${p._profile.name||""} ${p._profile.username||""}`:`${p.title||""} ${p.description||""} ${p._profile.display_name||""} ${p._profile.name||""} ${p._profile.username||""}`).toLocaleLowerCase("pt-PT").includes(query))
    .sort((a,b)=>b._likes-a._likes||new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,query?30:5);
  $("exploreProfiles").innerHTML=topProfiles.length?topProfiles.map(p=>{
    const name=profileName(p),url=mediaUrl(p.avatar_url);
    return '<a class="vh-explore-profile" href="perfil.html?id='+encodeURIComponent(p.id)+'" aria-label="Abrir perfil de '+esc(name)+'"><span class="vh-explore-profile-avatar">'+(url?'<img src="'+esc(url)+'" alt="" loading="lazy" decoding="async">':esc(initials(name)))+vhBadgeMarkup(p.verification_badge,true)+'</span><span class="vh-explore-profile-name">'+esc(name)+vhBadgeMarkup(p.verification_badge)+'</span><span class="vh-explore-profile-count">'+(followerCounts[String(p.id)]||0).toLocaleString("pt-PT")+' seguidores</span></a>';
  }).join(""):'<div class="vh-explore-empty">Ainda não existem perfis.</div>';
  $("explorePosts").innerHTML=topPosts.length?topPosts.map((p,i)=>{
    const url=p.access_type==="premium"||p.access_type==="exclusive"?"":mediaUrl(p.media_url);
    const video=p.media_type==="video"||/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
    const locked=p.access_type==="premium"||p.access_type==="exclusive";
    const media=url?(video?'<video src="'+esc(url)+'" muted playsinline preload="none"></video>':'<img src="'+esc(url)+'" alt="" loading="lazy" decoding="async">'):'<span class="vh-explore-post-placeholder">'+esc(locked?"Conteúdo exclusivo":(p.title||p.description||"VibeHub").slice(0,55))+'</span>';
    const creator=profileName(p._profile);
    return '<a class="vh-explore-post vh-explore-post-'+(i+1)+'" href="index.html?post='+encodeURIComponent(p.id)+'" aria-label="Ver publicação de '+esc(creator)+'">'+media+'<span class="vh-explore-post-shade"></span><span class="vh-explore-post-meta"><strong>'+esc(creator)+vhBadgeMarkup(p._profile.verification_badge)+'</strong><span>♥ '+p._likes.toLocaleString("pt-PT")+'</span></span></a>';
  }).join(""):'<div class="vh-explore-empty">Ainda não existem publicações populares.</div>';
  $("exploreNotice").textContent=query?`Resultados da pesquisa para: ${query}`:"";
}
window.vhFilterExplore=function(){if(latestData.profiles.length||latestData.posts.length)render(latestData.profiles,latestData.posts,latestData.likes,latestData.follows);};
async function load(){
  if(loading||!db)return;loading=true;
  try{
    const {data:sessionData,error:sessionError}=await db.auth.getSession();
    if(sessionError)throw sessionError;
    if(!sessionData?.session?.user){$("exploreNotice").textContent="Inicia sessão para ver o Explorar.";return;}
    const [postsRes,profilesRes]=await Promise.all([
      db.from("posts")
        .select("id,creator_id,title,description,media_url,media_type,access_type,created_at")
        .order("created_at",{ascending:false}).limit(150),
      db.from("profiles")
        .select("id,display_name,name,username,avatar_url,created_at,verification_badge")
        .order("created_at",{ascending:false}).limit(150)
    ]);
    const failed=[postsRes,profilesRes].find(x=>x.error);
    if(failed)throw failed.error;
    const postIds=(postsRes.data||[]).map(p=>p.id);
    const profileIds=(profilesRes.data||[]).map(p=>p.id);
    const [likesRes,followsRes]=await Promise.all([
      postIds.length?db.from("likes").select("post_id").in("post_id",postIds):Promise.resolve({data:[],error:null}),
      profileIds.length?db.from("follows").select("following_id").in("following_id",profileIds):Promise.resolve({data:[],error:null})
    ]);
    const countError=[likesRes,followsRes].find(x=>x.error);
    if(countError)throw countError.error;
    render(profilesRes.data||[],postsRes.data||[],likesRes.data||[],followsRes.data||[]);
  }catch(e){
    console.error("VibeHub Explorar:",e);
    $("exploreNotice").textContent="Não foi possível carregar os destaques. Verifica a ligação e as permissões da base de dados.";
  }finally{loading=false;}
}
function scheduleRefresh(){
  clearTimeout(refreshTimer);
  refreshTimer=setTimeout(load,350);
}
function setupRealtime(){
  if(!db||channel)return;
  channel=db.channel("vh-explorar-ranking")
    .on("postgres_changes",{event:"*",schema:"public",table:"posts"},scheduleRefresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"likes"},scheduleRefresh)
    .on("postgres_changes",{event:"*",schema:"public",table:"follows"},scheduleRefresh)
    .subscribe(status=>{
      if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")console.warn("Atualização em tempo real do Explorar indisponível:",status);
    });
}
if(!db){$("exploreNotice").textContent="Não foi possível ligar à base de dados.";}
else{load().then(setupRealtime);}
window.addEventListener("pagehide",()=>{if(channel)db.removeChannel(channel);});
})();