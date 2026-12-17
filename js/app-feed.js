/*
  ============================================================
  VIBEHUB — VERSÃO CORRIGIDA
  ============================================================
  IMPORTANTE:
  1. Mantém a tua URL do Supabase.
  2. No campo SUPABASE_KEY, coloca a tua Publishable/Anon Key.
  3. NÃO coloques aqui uma service_role key.
*/

const SUPABASE_URL = "https://nxurfosepxatjsbfqnks.supabase.co";
const SUPABASE_KEY = "sb_publishable_LISMfEonjmDhyrcFsCB6VA_LrGqTocZ";

let supabaseClient = null;
let currentUser = null;
let currentProfile = null;
let posts = [];
let stories = [];
let storyPreviewObjectUrl = null;
let storyAdvanceTimer = null;
const deletingStoryIds = new Set();
const likingStoryIds = new Set();
let creators = [];
let current = "all";
let toastTimer = null;
let pendingLoginMfa = null;
let loginAttemptInProgress = false;
let authStateSubscription = null;
const TURNSTILE_SITE_KEY = "0x4AAAAAAGpGL0s3NQxWVQa0";
let turnstileWidgetId = null;
let turnstileToken = "";
let turnstileLoadPromise = null;
function loadTurnstile(){
  if(window.turnstile) return Promise.resolve();
  if(turnstileLoadPromise) return turnstileLoadPromise;
  turnstileLoadPromise = new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async=true; script.defer=true; script.onload=resolve;
    script.onerror=()=>reject(new Error("Não foi possível carregar a verificação."));
    document.head.appendChild(script);
  });
  return turnstileLoadPromise;
}
async function mountAuthCaptcha(containerId){
  const container=document.getElementById(containerId); if(!container)return;
  turnstileToken=""; container.innerHTML="";
  let target=container;
  try{
    await loadTurnstile();
    target=document.getElementById(containerId); if(!target)return;
    if(turnstileWidgetId!==null){try{window.turnstile.remove(turnstileWidgetId);}catch(e){} turnstileWidgetId=null;}
    turnstileWidgetId=window.turnstile.render(target,{sitekey:TURNSTILE_SITE_KEY,theme:"auto",callback:(token)=>{turnstileToken=token;},"expired-callback":()=>{turnstileToken="";},"error-callback":()=>{turnstileToken="";}});
  }catch(error){target.textContent="Não foi possível carregar a verificação. Atualiza a página.";console.error("Turnstile:",error);}
}
function getAuthCaptchaToken(msg){if(!turnstileToken){if(msg){msg.textContent="Conclui a verificação de segurança antes de continuar.";msg.className="msg error";}return null;}return turnstileToken;}
function resetAuthCaptcha(){turnstileToken="";if(window.turnstile&&turnstileWidgetId!==null){try{window.turnstile.reset(turnstileWidgetId);}catch(e){}}}

  let currentModal = {
  type: null,
  data: null
};

try{
  if(window.supabase && SUPABASE_KEY && !SUPABASE_KEY.includes("COLOCA_A_TUA")){
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    // Partilha o cliente com a navegação global (avatar, permissões e ações).
    window.vibeSupabase = supabaseClient;
    window.vibeSession = async function(){
      const {data,error}=await supabaseClient.auth.getSession();
      if(error) throw error;
      return data?.session || null;
    };
    console.log("Supabase conectado!");
  }else{
    console.warn("Coloca a Publishable/Anon Key do Supabase no código.");
  }
}catch(error){
  console.error("Erro ao ligar ao Supabase:", error);
}

window.addEventListener("DOMContentLoaded", async ()=>{
  bindModalEscape();
  await verificarSessao();
  document.documentElement.classList.remove("vh-auth-pending");

  if(currentUser){
    await carregarPosts();
    await carregarCriadores();
    await carregarStories();
    setupFeedRealtime();
    setupMessagesRealtime();
    render();
  }else{
    bloquearAcesso();
  }

  abrirVistaPedida();
});

function abrirVistaPedida(){
  const params=new URLSearchParams(window.location.search);
  const view=params.get("view");
  const postId=params.get("post");
  const query=params.get("q");
  const tag=params.get("tag");
  if(tag){
    showExplore();
    const tagSearch=document.getElementById("exploreSearch");
    if(tagSearch){tagSearch.value="#"+tag;renderExplore();}
    return;
  }
  if(query){
    const search=document.getElementById("search");
    if(search){search.value=query;render();}
  }
  if(postId){
    current="all";
    showHome(false);
    render();
    if(params.get("edit")==="1"){
      requestAnimationFrame(()=>{
        const post=posts.find(item=>String(item.id)===String(postId));
        if(post&&String(post.creator_id)===String(currentUser?.id))editPost(postId);
        else showToast("Não foi possível abrir a edição desta publicação.");
      });
      return;
    }
    requestAnimationFrame(()=>{
      const card=document.getElementById("post-"+CSS.escape(postId));
      if(card){
        card.classList.add("original-highlight");
        card.scrollIntoView({behavior:"smooth",block:"start"});
        setTimeout(()=>card.classList.remove("original-highlight"),2200);
      }else{
        showToast("Esta publicação não está disponível no feed.");
      }
    });
    return;
  }
  if(!view)return;
  if(view==="login"){openModal("login");const email=params.get("email");if(email){const field=document.getElementById("loginEmail");if(field)field.value=email;}return;}
  const actions={
    explorar:showExplore,
    mensagens:showChat,
    criar:()=>openCreatePost(params.get("mode")),
    notificacoes:openNotifications,
    perfil:openMyProfile
  };
  if(actions[view]) actions[view]();
}

function bindModalEscape(){
  document.addEventListener("keydown",(e)=>{
    if(e.key==="Escape") closeModal();
  });
}

function showToast(text){
  const el=document.getElementById("toast");
  if(!el)return;
  el.textContent=text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove("show"),2600);
}

function esc(value){
  return String(value ?? "")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&#039;");
}

function linkifyPostText(value){
 let safe=esc(value);
 safe=safe.replace(/(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi,function(match){
  let clean=match;
  while(clean.length && ".,!?;:)}]".includes(clean.slice(-1)))clean=clean.slice(0,-1);
  const tail=match.slice(clean.length),href=clean.startsWith("www.")?"https://"+clean:clean;
  try{const u=new URL(href.replace(/&amp;/g,"&"));if(u.protocol!=="http:"&&u.protocol!=="https:")return match;return '<a class="vh-text-link" href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">'+clean+'</a>'+tail;}catch{return match;}
 });
 safe=safe.replace(/(^|\s)@([a-zA-Z0-9_.]{2,30})/g,(all,space,handle)=>space+'<a class="vh-comment-mention" href="perfil.html?username='+encodeURIComponent(handle)+'">@'+esc(handle)+'</a>');
 safe=safe.replace(/(^|\s)#([\p{L}0-9_]{2,40})/gu,(all,space,tag)=>space+'<a class="vh-comment-hashtag" href="index.html?tag='+encodeURIComponent(tag)+'">#'+esc(tag)+'</a>');
 return safe;
}


function vhBadgeMarkup(value,avatar=false){
 const badge=value==="blue"||value==="purple"?value:"";
 if(!badge)return "";
 const label=badge==="blue"?"Conta verificada":"Conta com distinção especial";
 return '<span class="vh-verification-badge vh-badge-'+badge+(avatar?' vh-verification-badge-avatar':'')+'" role="img" aria-label="'+label+'" title="'+label+'">✓</span>';
}
function initials(name){
  const text=(name||"V").trim();
  return text.split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase() || "V";
}

function formatDate(date){
  if(!date)return "";
  const d=new Date(date);
  if(Number.isNaN(d.getTime()))return "";
  return d.toLocaleDateString("pt-PT",{day:"2-digit",month:"short",year:"numeric"});
}

function setTab(tab){
  current=tab;
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
  const map={all:"tabAll",following:"tabFollowing",popular:"tabPopular"};
  document.getElementById(map[tab])?.classList.add("active");
  showHome(false);
  render();
}

function showHome(updateTab=true){
  if(!currentUser){
    document.querySelectorAll(".home-only").forEach(x=>x.style.display="none");
    document.getElementById("managePanel").classList.remove("show");
    document.getElementById("creatorBox").style.display="none";
    document.getElementById("explorePanel").classList.remove("show");
    document.getElementById("chatPanel").classList.remove("show");
    setBottomActive("bottomHome");
    bloquearAcesso();
    return;
  }
  document.querySelectorAll(".home-only").forEach(x=>x.style.display="");
  document.getElementById("feed").style.display="";
  document.getElementById("managePanel").classList.remove("show");
  document.getElementById("creatorBox").style.display="";
  document.getElementById("explorePanel").classList.remove("show");
  document.getElementById("chatPanel").classList.remove("show");
  setBottomActive("bottomHome");
  if(updateTab)render();
}

function showExplore(){
  if(!currentUser){
    openModal("login");
    return;
  }
  document.querySelectorAll(".home-only").forEach(x=>x.style.display="none");
  document.getElementById("feed").style.display="none";
  document.getElementById("managePanel").classList.remove("show");
  document.getElementById("creatorBox").style.display="none";
  document.getElementById("chatPanel").classList.remove("show");
  document.getElementById("explorePanel").classList.add("show");
  setBottomActive("bottomExplore");
  renderExplore();
}

function showChat(){
  if(!currentUser){
    openModal("login");
    return;
  }
  document.querySelectorAll(".home-only").forEach(x=>x.style.display="none");
  document.getElementById("feed").style.display="none";
  document.getElementById("managePanel").classList.remove("show");
  document.getElementById("creatorBox").style.display="none";
  document.getElementById("explorePanel").classList.remove("show");
  document.getElementById("chatPanel").classList.add("show");
  setBottomActive("bottomChat");
  carregarPessoasOnline();
  carregarChat();
}

function setBottomActive(id){
  document.querySelectorAll(".vibe-bottom-nav button").forEach(x=>x.classList.remove("active"));
  document.getElementById(id)?.classList.add("active");
}

let vhViewedPostsAtLoad=null;
const VH_VIEWED_POSTS_KEY=()=> "vh-viewed-posts:"+String(currentUser?.id||"guest");
const VH_VIEWED_STORIES_KEY=()=> "vh-viewed-stories:"+String(currentUser?.id||"guest");
function readVhSet(key){try{const v=JSON.parse(localStorage.getItem(key)||"[]");return new Set(Array.isArray(v)?v.map(String):[]);}catch(_){return new Set();}}
function markVhSeen(key,id){if(!id)return;const set=readVhSet(key);set.add(String(id));try{localStorage.setItem(key,JSON.stringify([...set]));}catch(_){}}
function setupPostViewTracking(){const feed=document.getElementById("feed");if(!feed||!currentUser)return;if(window.vhPostViewObserver)window.vhPostViewObserver.disconnect();const observer=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting&&entry.intersectionRatio>=0.25){const id=entry.target.id.replace(/^post-/,"");if(id)markVhSeen(VH_VIEWED_POSTS_KEY(),id);observer.unobserve(entry.target);}});},{threshold:[0.25]});window.vhPostViewObserver=observer;feed.querySelectorAll('.post-card[id^="post-"]').forEach(card=>observer.observe(card));}

let feedVideoObserver=null;
let feedVideoVisibility=new Map();

function setupFeedVideoPlayback(){
  const feed=document.getElementById("feed");
  if(!feed)return;
  if(feedVideoObserver)feedVideoObserver.disconnect();
  feedVideoVisibility=new Map();
  const videos=[...feed.querySelectorAll("video.vh-feed-video")];
  videos.forEach(video=>{
    video.muted=true;
    video.defaultMuted=true;
    video.playsInline=true;
    video.pause();
  });
  if(!("IntersectionObserver" in window)){
    const first=videos[0];
    if(first)first.play().catch(()=>{});
    return;
  }
  feedVideoObserver=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      const video=entry.target;
      if(entry.isIntersecting && entry.intersectionRatio>=0.55){
        feedVideoVisibility.set(video,entry.intersectionRatio);
      }else{
        feedVideoVisibility.delete(video);
        video.pause();
      }
    });
    let active=null,best=0;
    feedVideoVisibility.forEach((ratio,video)=>{
      if(ratio>best){best=ratio;active=video;}
    });
    videos.forEach(video=>{
      if(video===active){
        if(video.paused)video.play().catch(()=>{});
      }else video.pause();
    });
  },{threshold:[0,0.25,0.4,0.55,0.7,0.85,1]});
  videos.forEach(video=>feedVideoObserver.observe(video));
}

function toggleFeedVideoMute(event,button){
  event.preventDefault();
  event.stopPropagation();
  const wrap=button.closest(".post-media");
  const video=wrap?.querySelector("video.vh-feed-video");
  if(!video)return;
  video.muted=!video.muted;
  button.setAttribute("aria-pressed",String(!video.muted));
  button.setAttribute("aria-label",video.muted?"Ativar som":"Silenciar");
  button.classList.toggle("is-unmuted",!video.muted);
  const sound=button.querySelector(".vh-sound");
  if(sound)sound.style.display=video.muted?"none":"";
  if(!video.muted)video.play().catch(()=>{});
}

function setupPostTitleVisibility(root=document){
  const titles=root.querySelectorAll(".post-title-overlay:not(.vh-title-observed)");
  if(!titles.length)return;
  if(!("IntersectionObserver" in window)){
    titles.forEach(title=>title.classList.add("vh-title-visible"));
    return;
  }
  const observer=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(!entry.isIntersecting)return;
      const title=entry.target;
      title.classList.add("vh-title-visible");
      observer.unobserve(title);
    });
  },{threshold:0.35});
  titles.forEach(title=>{
    title.classList.add("vh-title-observed");
    observer.observe(title);
  });
}

function render(){
  const feed=document.getElementById("feed");
  if(!feed)return;

  if(!currentUser){
    bloquearAcesso();
    return;
  }

  liberarAcesso();

  let list=[...posts];
  const selectedPostId=new URLSearchParams(window.location.search).get("post");
  if(selectedPostId){
    list=list.filter(p=>String(p.id)===String(selectedPostId));
  }

  // Nunca mostrar as próprias publicações nos separadores do feed.
  // A abertura direta por URL continua disponível.
  if(!selectedPostId && currentUser?.id){
    list=list.filter(p=>String(p.creator_id)!==String(currentUser.id));
  }

  const query=(document.getElementById("search")?.value || "").trim().toLowerCase();
  if(query){
    list=list.filter(p=>
      `${p.title||""} ${p.description||""} ${p.creatorName||""} ${p.creatorUsername||""}`
      .toLowerCase().includes(query)
    );
  }

  if(!selectedPostId && current==="all"){if(vhViewedPostsAtLoad===null)vhViewedPostsAtLoad=readVhSet(VH_VIEWED_POSTS_KEY());list=list.filter(p=>!vhViewedPostsAtLoad.has(String(p.id)));}

  if(current==="popular"){
    list.sort((a,b)=>{const likes=Number(b.likeCount||0)-Number(a.likeCount||0);if(likes)return likes;return new Date(b.created_at||0).getTime()-new Date(a.created_at||0).getTime();});
  }

  if(current==="following"){
    if(!currentUser){
      feed.innerHTML=`<div class="empty">
        <strong>Entra na tua conta</strong><br>
        Segue criadores para veres aqui as suas publicações.
        <br><br><button class="btn primary" onclick="openModal('login')">Entrar</button>
      </div>`;
      return;
    }
    list=list.filter(p=>p.following===true);
  }

  if(!list.length){
    feed.innerHTML=`<div class="empty">Ainda não há publicações para mostrar.</div>`;
    return;
  }

  feed.innerHTML=list.map(renderPost).join("");
  setupPostTitleVisibility(feed);
  setupFeedCaptionExpansion();
  setupFeedVideoPlayback();
  setupPostViewTracking();
}

  async function sharePost(postId){
  if(!currentUser){
    openModal("login");
    return;
  }

  const post=posts.find(p=>String(p.id)===String(postId));
  if(!post)return;

  openShareModal(post);
}

async function openShareModal(post){
  const modal=document.getElementById("modal"),card=document.getElementById("modalCard");
  if(!modal||!card)return;
  card.innerHTML=`<div class="modal-head"><h2>Partilhar publicação</h2><button class="close" onclick="closeModal()">×</button></div><div class="empty">A carregar pessoas...</div>`;
  lockVhModalBackground();
  modal.classList.add("show");
  card.innerHTML=await shareHTML(post);
}
function awaitShareHTML(post){return shareHTML(post);}

async function shareHTML(post){
  let people=[];
  try{
    const [a,b]=await Promise.all([
      supabaseClient.from("follows").select("following_id,follower_id,status").eq("status","accepted").eq("follower_id",currentUser.id),
      supabaseClient.from("follows").select("follower_id").eq("following_id",currentUser.id)
    ]);
    if(a.error)throw a.error;
    if(b.error)throw b.error;
    const ids=[...new Set([...(a.data||[]).map(x=>x.following_id),...(b.data||[]).map(x=>x.follower_id)])].filter(id=>String(id)!==String(currentUser.id));
    if(ids.length){
      const r=await supabaseClient.from("profiles").select("id,display_name,name,username,bio,avatar_url,status_note,is_online,created_at,updated_at,verification_badge").in("id",ids);
      if(r.error)throw r.error;
      people=r.data||[];
    }
  }catch(e){
    return `<div class="modal-head"><h2>Partilhar publicação</h2><button class="close" onclick="closeModal()">×</button></div><div class="empty">Não foi possível carregar as pessoas. Verifica se a tabela follows está configurada.</div>`;
  }
  const list=people.length ? people.map(p=>{
    const name=p.display_name||p.name||p.username||"Utilizador";
    const avatar=p.avatar_url?`<img src="${esc(p.avatar_url)}" alt="">`:initials(name);
    const username=p.username?"@"+p.username.replace(/^@/,""):"";
    return `<div class="share-user" data-share-search="${esc((name+" "+username).toLowerCase())}"><div class="avatar">${avatar}${vhBadgeMarkup(p.verification_badge,true)}</div><div class="share-user-meta"><div class="share-user-name">${esc(name)}${vhBadgeMarkup(p.verification_badge)}</div><div class="share-user-handle">${esc(username)}</div></div><button class="btn primary share-send" onclick="sendPostToUser('${esc(post.id)}','${esc(p.id)}',this)">Enviar</button></div>`;
  }).join("") : `<div class="empty">Ainda não tens pessoas seguidas ou seguidores para enviar.</div>`;
  return `
    <div class="share-dialog">
      <div class="modal-head share-heading"><div><span class="share-kicker">VIBEHUB</span><h2>Partilhar publicação</h2><p>Envia esta publicação diretamente para alguém.</p></div><button class="close" onclick="closeModal()" aria-label="Fechar">×</button></div>
      <label class="share-search-wrap"><span class="share-search-icon" aria-hidden="true">⌕</span><input id="sharePeopleSearch" type="search" placeholder="Pesquisar por nome ou @utilizador" aria-label="Pesquisar pessoas" oninput="filterSharePeople(this.value)" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="share-search-clear" type="button" onclick="clearShareSearch()" aria-label="Limpar pesquisa" hidden>×</button></label>
      <div class="share-section-title"><span>Pessoas</span><small>${people.length} contactos</small></div>
      <div class="share-users">${list}<div class="share-no-results" hidden>Não encontrámos ninguém com esse nome.</div></div>
      <div class="share-divider"><span>OU PARTILHA FORA DO VIBEHUB</span></div>
      <div class="share-external-actions">
        <button class="btn share-copy" onclick="copyPostLink('${esc(post.id)}')"><span>↗</span> Copiar link</button>
        <button class="btn primary share-native" onclick="nativeSharePost('${esc(post.id)}')"><span>➤</span> Partilhar pelo dispositivo</button>
      </div>
    </div>`;
}

function normalizeShareSearch(value){
  return String(value||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/^@/,"").trim();
}

function filterSharePeople(query){
  const box=document.querySelector(".share-dialog .share-users");
  if(!box)return;
  const q=normalizeShareSearch(query);
  const rows=[...box.querySelectorAll(".share-user")];
  let shown=0;
  rows.forEach(row=>{
    const match=normalizeShareSearch(row.dataset.shareSearch||"").includes(q);
    row.hidden=!match;
    if(match)shown++;
  });
  const empty=box.querySelector(".share-no-results");
  if(empty)empty.hidden=shown!==0;
  const clear=document.querySelector(".share-search-clear");
  if(clear)clear.hidden=!String(query||"").length;
  const count=document.querySelector(".share-section-title small");
  if(count)count.textContent=q?shown+" resultados":rows.length+" contactos";
}

function clearShareSearch(){
  const input=document.getElementById("sharePeopleSearch");
  if(!input)return;
  input.value="";
  filterSharePeople("");
  input.focus();
}

async function sendPostToUser(postId,userId,button){
  if(!currentUser||!supabaseClient||button?.disabled)return;
  if(String(userId)===String(currentUser.id)){showToast("Não podes enviar uma publicação para ti próprio.");return;}

  const post=posts.find(p=>String(p.id)===String(postId));
  if(!post)return;

  if(button){
    button.disabled=true;
    button.textContent="A enviar...";
  }

  const isPremium=post.access_type==="premium"||post.access_type==="exclusive";
  const mediaUrl=isPremium?null:(post.media_url||null);
  const mediaType=mediaUrl ? (post.media_type ||
    (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(post.media_url||"") ? "video" : "image")) : null;

  try{
    /*
      Guardamos o ID da publicação num marcador interno.
      O marcador nunca é mostrado no chat: serve apenas para
      reconstruir a publicação original quando a pessoa recebe.
    */
    const payload={
      sender_id:currentUser.id,
      receiver_id:userId,
      content:`__VIBEHUB_POST__${post.id}`,
      media_url:mediaUrl,
      media_type:mediaUrl ? mediaType : null
    };

    const result=await supabaseClient.from("messages").insert(payload);

    if(result.error){
      if(/media_url|media_type|schema cache|column/i.test(result.error.message||"")){
        throw new Error("A tabela messages precisa das colunas media_url e media_type para enviar fotos/vídeos diretamente.");
      }
      throw result.error;
    }

    if(button){
      button.textContent="Enviado";
      button.classList.remove("primary");
    }

    showToast("Publicação enviada!");
  }catch(e){
    if(button){
      button.disabled=false;
      button.textContent="Enviar";
    }
    showToast(e.message||"Não foi possível enviar a publicação.");
  }
}

async function copyPostLink(postId){
  const shareUrl=window.location.origin + window.location.pathname +
    "?post=" + encodeURIComponent(postId);

  try{
    await navigator.clipboard.writeText(shareUrl);
    showToast("Link copiado!");
    closeModal();
  }catch(error){
    showToast("Não foi possível copiar o link.");
  }
}

async function nativeSharePost(postId){
  const post=posts.find(p=>String(p.id)===String(postId));
  if(!post)return;

  const shareUrl=window.location.origin + window.location.pathname +
    "?post=" + encodeURIComponent(postId);

  try{
    if(navigator.share){
      await navigator.share({
        title:post.title || "VibeHub",
        text:"Vê esta publicação no VibeHub",
        url:shareUrl
      });
      closeModal();
    }else{
      await copyPostLink(postId);
    }
  }catch(error){
    if(error.name!=="AbortError"){
      showToast("Não foi possível partilhar.");
    }
  }
}


function safeVibeStorageUrl(value, access = "public"){
  try{
    const url=new URL(String(value||""));
    if(url.protocol!=="https:" || url.hostname!=="nxurfosepxatjsbfqnks.supabase.co") return "";
    const prefix=access==="premium"?"/storage/v1/object/sign/premium-media/":access==="private"?"/storage/v1/object/sign/private-media/":"/storage/v1/object/public/media/";
    if(!url.pathname.startsWith(prefix)) return "";
    return url.href;
  }catch{return "";}
}
function setupFeedCaptionExpansion(){
  document.querySelectorAll("#feed .post-caption").forEach(caption=>{
    const text=caption.querySelector(".caption-text");
    const button=caption.querySelector(".caption-more");
    if(!text||!button)return;
    caption.classList.add("is-clamped");
    const lineHeight=parseFloat(getComputedStyle(caption).lineHeight)||21.7;
    const maxHeight=lineHeight*5;
    const isLong=text.scrollHeight>maxHeight+2;
    button.hidden=!isLong;
    if(!isLong)caption.classList.remove("is-clamped");
  });
}

function togglePostText(postId,button){
  const caption=document.getElementById("caption-"+postId);
  if(!caption||!button)return;
  const expanded=caption.classList.toggle("is-expanded");
  caption.classList.toggle("is-clamped",!expanded);
  button.textContent=expanded?"Ver menos":"Ver mais";
  button.setAttribute("aria-expanded",String(expanded));
}

function renderPost(post){
  const avatar=post.avatar_url
    ? `<img src="${esc(post.avatar_url)}" alt="">`
    : initials(post.creatorName || "V");
  const access=post.access_type==="premium" || post.access_type==="exclusive";
  const mediaUrl=access ? safeVibeStorageUrl(post.displayMediaUrl,"premium") : String(post.media_url||"").startsWith("private:") ? safeVibeStorageUrl(post.displayMediaUrl,"private") : safeVibeStorageUrl(post.media_url,"public");
  const previewUrl=safeVibeStorageUrl(post.preview_url,"public");
  const isVideo=post.media_type==="video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(mediaUrl||"");
  const createdAt=post.created_at ? new Date(post.created_at) : null;
  const age=createdAt && !Number.isNaN(createdAt.getTime()) ? Math.max(0,Date.now()-createdAt.getTime()) : 0;
  const timeLabel=!createdAt || Number.isNaN(createdAt.getTime()) ? "" : age<60000 ? "agora" : age<3600000 ? Math.floor(age/60000)+" min" : age<86400000 ? Math.floor(age/3600000)+" h" : Math.floor(age/86400000)+" d";
  const isOwnPost=!!currentUser&&String(post.creator_id)===String(currentUser.id);
  const creatorHead=`<div class="post-head creator-click" onclick="event.stopPropagation();openCreator('${esc(post.creator_id||"")}')"><div class="avatar">${avatar}${vhBadgeMarkup(post.verification_badge,true)}</div><div class="creator-meta"><div class="creator-name">${esc(post.creatorName||"Criador")}${vhBadgeMarkup(post.verification_badge)}</div><div class="creator-handle">${esc(post.creatorUsername?"@"+post.creatorUsername.replace(/^@/,""):"")}${timeLabel ? " · "+timeLabel : ""}</div></div></div>${isOwnPost?'<button class="manage-dots post-owner-dots" type="button" onclick="event.stopPropagation();toggleManageMenu(this);return false;" aria-label="Opções da publicação" title="Opções">⋯</button><div class="manage-menu post-owner-menu"><button type="button" onclick="event.stopPropagation();editPost(\''+esc(post.id)+'\')">Editar</button><button type="button" class="danger" onclick="event.stopPropagation();deletePost(\''+esc(post.id)+'\',this)">Eliminar</button></div>':''}`;
  let media="";
  const titleOverlay = post.title ? `<div class="post-title-overlay">${linkifyPostText(post.title)}</div>` : "";

  if(access && !mediaUrl){
    media=previewUrl
      ? `<div class="post-media premium-preview"><img src="${esc(previewUrl)}" alt="Pré-visualização desfocada de conteúdo Premium" style="filter:blur(30px)!important;-webkit-filter:blur(30px)!important;transform:scale(1.12)!important;"><div class="premium-preview-overlay"><div class="premium-preview-lock">🔒</div><strong>Conteúdo Premium</strong><span>Desbloqueia para ver esta publicação</span></div>${titleOverlay}</div>`
      : `<div class="post-media premium-media" style="display:grid;place-items:center;min-height:180px;background:#171321;color:#d9c8ff"><div style="text-align:center;padding:24px"><div style="font-size:30px">🔒</div><strong>Conteúdo Premium</strong><div style="font-size:13px;margin-top:6px;color:#b9abc9">Desbloqueia para ver esta publicação</div></div>${titleOverlay}</div>`;
  }else if(mediaUrl){
    media=isVideo
      ? `<div class="post-media"><video class="vh-feed-video" autoplay muted loop playsinline preload="none" src="${esc(mediaUrl)}"></video><button class="vh-video-mute" type="button" aria-label="Ativar som" aria-pressed="false" onclick="toggleFeedVideoMute(event,this)"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="vh-speaker" d="M4 10v4h4l5 4V6l-5 4H4Z"/><path class="vh-sound" d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11"/></svg></button>${access?'<div class="premium-badge">🔒 PREMIUM</div>':""}${titleOverlay}</div>`
      : `<div class="post-media"><img src="${esc(mediaUrl)}" alt="${esc(post.title||"Publicação")}" loading="lazy" decoding="async">${access?'<div class="premium-badge">🔒 PREMIUM</div>':""}${titleOverlay}</div>`;
  }

  const price=access && post.price!=null ? `<span class="post-price">${Number(post.price).toFixed(2).replace(".",",")} € · compra individual</span>` : "";
  const captionText=String(post.description || (!post.media_url ? post.title : "") || "");
  const caption=captionText ? `<div class="post-caption is-clamped" id="caption-${esc(post.id)}"><span class="caption-text">${linkifyPostText(captionText)}</span><button class="caption-more" type="button" aria-expanded="false" hidden onclick="togglePostText('${esc(post.id)}',this)">Ver mais</button></div>` : "";
  const likeButton='<button class="vh-like-action '+(post.likedByMe?"liked":"")+'" type="button" onclick="event.stopPropagation();toggleLike(this,\''+esc(post.id)+'\')" aria-label="Gostar" aria-pressed="'+String(!!post.likedByMe)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg><span class="vh-action-label">Gostar</span><span class="vh-action-count">'+Number(post.likeCount||0)+'</span></button>';
  const commentButton='<button type="button" onclick="event.stopPropagation();openComments(\''+esc(post.id)+'\')" aria-label="Comentar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg><span class="vh-action-label">Comentar</span></button>';
  const shareButton='<button type="button" onclick="event.stopPropagation();sharePost(\''+esc(post.id)+'\')" aria-label="Partilhar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m0 0L7 8m5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg><span class="vh-action-label">Partilhar</span></button>';
  const textActions='<div class="actions">'+likeButton+commentButton+(!access?shareButton:"")+'</div>';
  const mediaActions='<div class="vh-media-actions">'+likeButton+commentButton+(!access?shareButton:"")+'</div>';
  return '<article id="post-'+esc(post.id)+'" class="post-card x-style-post '+(access?"premium-post ":"")+(mediaUrl?"media-post ":"")+(!mediaUrl&&captionText?"text-only-post":"")+'">'+
    (media ? media.replace(/(<div class="post-media[^"]*"[^>]*>)/,'$1<div class="vh-media-creator">'+creatorHead+'</div>'+(mediaUrl?mediaActions:"")) : '<div class="post-card-head">'+creatorHead+'</div>')+
    '<div class="post-content">'+caption+'<div class="post-caption-footer">'+price+(access&&!mediaUrl?'<button class="btn primary access-action" onclick="event.stopPropagation();postAction(\'premium\',\''+esc(post.id)+'\')">Obter acesso</button>':"")+'</div>'+(media?"":textActions)+'</div></article>';
}
function openPost(postId){
  const url=new URL(window.location.href);
  url.searchParams.set("post",String(postId));
  window.history.pushState({postId:String(postId)},"",url);
  current="all";
  showHome(false);
  render();
  window.scrollTo({top:0,behavior:"smooth"});
}

function goToOriginalPost(postId){
  const post=posts.find(p=>String(p.id)===String(postId));
  if(!post)return;

  closeModal();
  // Volta sempre ao início/feed para mostrar a publicação original.
  current="all";
  showHome(false);
  render();

  setTimeout(()=>{
    const el=document.getElementById("post-"+String(post.id));
    if(!el)return;
    el.classList.add("original-highlight");
    el.scrollIntoView({behavior:"smooth",block:"start"});
    setTimeout(()=>el.classList.remove("original-highlight"),2200);
  },100);
}

let feedRealtimeChannel=null;
let messageRealtimeChannel=null;

function removeRealtimeChannels(){
  if(supabaseClient && feedRealtimeChannel) supabaseClient.removeChannel(feedRealtimeChannel);
  if(supabaseClient && messageRealtimeChannel) supabaseClient.removeChannel(messageRealtimeChannel);
  feedRealtimeChannel=null;
  messageRealtimeChannel=null;
}

function setupFeedRealtime(){
  if(!supabaseClient || !currentUser || feedRealtimeChannel)return;
  const refreshFeed=async()=>{
    if(!currentUser)return;
    await Promise.all([carregarPosts(),carregarCriadores()]);
    render();
    if(document.getElementById("explorePanel")?.classList.contains("show"))renderExplore();
  };
  const refreshStories=async()=>{if(currentUser)await carregarStories();};
  const refreshNotifications=async()=>{if(currentUser)await carregarNotificacoes();};
  feedRealtimeChannel=supabaseClient
    .channel("vh-feed-"+currentUser.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"posts"},refreshFeed)
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"posts"},refreshFeed)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"likes"},refreshFeed)
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"likes"},refreshFeed)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"comments"},refreshFeed)
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"comments"},refreshFeed)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"follows"},refreshFeed)
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"follows"},refreshFeed)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"stories"},refreshStories)
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"stories"},refreshStories)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications"},refreshNotifications)
    .on("postgres_changes",{event:"UPDATE",schema:"public",table:"notifications"},refreshNotifications)
    .subscribe(status=>{
      if(status==="CHANNEL_ERROR" || status==="TIMED_OUT"){
        console.warn("Atualização automática do feed indisponível:",status);
      }
    });
}

function setupMessagesRealtime(){
  if(!supabaseClient || !currentUser || messageRealtimeChannel)return;
  const userId=String(currentUser.id);
  messageRealtimeChannel=supabaseClient
    .channel("vh-messages-"+userId)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"messages"},async(payload)=>{
      const row=payload.new||{};
      if(String(row.sender_id)!==userId && String(row.receiver_id)!==userId)return;
      const otherId=String(row.sender_id)===userId?String(row.receiver_id):String(row.sender_id);
      if(selectedChatUser && String(selectedChatUser.id)===otherId)await carregarChat();
      await carregarNotificacoes();
    })
    .subscribe(status=>{
      if(status==="CHANNEL_ERROR" || status==="TIMED_OUT"){
        console.warn("Atualização automática das mensagens indisponível:",status);
      }
    });
}

async function migrateOwnPrivateMedia(){
  if(!supabaseClient||!currentUser)return;
  const ownerId=String(currentUser.id||"");
  if(!ownerId||window.vhPrivateMediaMigratedUser===ownerId)return;
  try{
    const settings=await supabaseClient.from("account_settings").select("is_private").eq("user_id",ownerId).maybeSingle();
    if(settings.error)throw settings.error;
    if(!settings.data?.is_private)return;
    const [postRows,storyRows]=await Promise.all([
      supabaseClient.from("posts").select("id,creator_id,media_url").eq("creator_id",ownerId),
      supabaseClient.from("stories").select("id,user_id,media_url,expires_at").eq("user_id",ownerId)
    ]);
    if(postRows.error)throw postRows.error;
    if(storyRows.error)throw storyRows.error;
    // Remove expired stories only after confirming the owner's row deletion.
    for(const story of storyRows.data||[]){
      if(!story.expires_at || new Date(story.expires_at).getTime()>Date.now())continue;
      const paths=new Set();
      const mediaValue=String(story.media_url||"");
      if(mediaValue.startsWith("private:")){
        const privatePath=mediaValue.slice(8);
        if(privatePath.startsWith(ownerId+"/"))paths.add(privatePath);
      }else if(mediaValue.startsWith("http")){
        try{
          const url=new URL(mediaValue);
          const marker="/storage/v1/object/public/media/";
          const index=url.pathname.indexOf(marker);
          if(index>=0&&url.hostname==="nxurfosepxatjsbfqnks.supabase.co"){
            const publicPath=decodeURIComponent(url.pathname.slice(index+marker.length));
            if(publicPath.startsWith(ownerId+"/"))paths.add(publicPath);
          }
        }catch(_){}
      }
      const deleted=await supabaseClient.from("stories").delete()
        .eq("id",story.id).eq("user_id",ownerId).select("id").maybeSingle();
      if(deleted.error)throw deleted.error;
      if(!deleted.data)throw new Error("Não foi possível confirmar a eliminação de um Story expirado.");
      if(paths.size){
        const pathList=[...paths];
        const [publicRemoval,privateRemoval]=await Promise.all([
          supabaseClient.storage.from("media").remove(pathList),
          supabaseClient.storage.from("private-media").remove(pathList)
        ]);
        if(publicRemoval.error)console.warn("Ficheiro público de Story expirado por limpar:",publicRemoval.error.message);
        if(privateRemoval.error)console.warn("Cópia privada de Story expirado por limpar:",privateRemoval.error.message);
      }
    }
    const migrateRows=async(table,ownerColumn,rows)=>{
      for(const row of rows||[]){
        const value=String(row.media_url||"");
        if(value.startsWith("private:")){
          const privatePath=value.slice(8);
          if(privatePath.startsWith(ownerId+"/")){
            const privateFile=await supabaseClient.storage.from("private-media").createSignedUrl(privatePath,60);
            if(!privateFile.error){const cleanup=await supabaseClient.storage.from("media").remove([privatePath]);if(cleanup.error)console.warn("Ficheiro público antigo por remover:",cleanup.error.message);}
          }
          continue;
        }
        if(!value.startsWith("http"))continue;
        let path="";
        try{
          const url=new URL(value);
          const marker="/storage/v1/object/public/media/";
          const index=url.pathname.indexOf(marker);
          if(index<0||url.hostname!=="nxurfosepxatjsbfqnks.supabase.co")continue;
          path=decodeURIComponent(url.pathname.slice(index+marker.length));
        }catch(_){continue;}
        if(!path.startsWith(ownerId+"/"))continue;
        let privateFile=await supabaseClient.storage.from("private-media").createSignedUrl(path,60);
        if(privateFile.error){
          const copied=await supabaseClient.storage.from("media").copy(path,path,{destinationBucket:"private-media"});
          if(copied.error)throw copied.error;
          privateFile=await supabaseClient.storage.from("private-media").createSignedUrl(path,60);
          if(privateFile.error)throw new Error("A cópia privada não pôde ser confirmada: "+privateFile.error.message);
        }
        const updated=await supabaseClient.from(table)
          .update({media_url:"private:"+path})
          .eq("id",row.id).eq(ownerColumn,ownerId)
          .select("id,media_url").maybeSingle();
        if(updated.error)throw updated.error;
        if(!updated.data||updated.data.media_url!=="private:"+path){
          throw new Error("A base de dados não confirmou a atualização; o ficheiro público foi mantido.");
        }
        const removed=await supabaseClient.storage.from("media").remove([path]);
        if(removed.error)console.warn("A cópia privada ficou ativa, mas o ficheiro público antigo não foi removido:",removed.error.message);
      }
    };
    await migrateRows("posts","creator_id",postRows.data);
    await migrateRows("stories","user_id",storyRows.data);
    window.vhPrivateMediaMigratedUser=ownerId;
  }catch(error){
    console.warn("Migração automática de ficheiros de conta privada:",error?.message||error);
    window.vhPrivateMediaMigratedUser=null;
  }
}

async function carregarPosts(){
  if(!supabaseClient){
    posts=[];
    return;
  }

  try{
    const {data,error}=await supabaseClient
      .from("posts")
      .select("*")
      .order("created_at",{ascending:false})
      .limit(50);

    if(error){
      console.error("Erro posts:",error);
      posts=[];
      return;
    }

    let postRows=data||[];
    if(currentUser){
      const [muted,blocks]=await Promise.all([
        supabaseClient.from("user_mutes").select("muted_id").eq("muter_id",currentUser.id),
        supabaseClient.from("user_blocks").select("blocked_id").eq("blocker_id",currentUser.id)
      ]);
      if(!muted.error){
        const mutedIds=new Set((muted.data||[]).map(x=>String(x.muted_id)));
        postRows=postRows.filter(row=>!mutedIds.has(String(row.creator_id)));
      }
      if(!blocks.error){
        const blockedIds=new Set((blocks.data||[]).map(x=>String(x.blocked_id)));
        postRows=postRows.filter(row=>!blockedIds.has(String(row.creator_id)));
      }
      const blockedMe=await supabaseClient.from("user_blocks").select("blocker_id").eq("blocked_id",currentUser.id);
      if(!blockedMe.error){
        const blockedByIds=new Set((blockedMe.data||[]).map(x=>String(x.blocker_id)));
        postRows=postRows.filter(row=>!blockedByIds.has(String(row.creator_id)));
      }
    }
    let followingIds=new Set();
    if(currentUser){
      const followResult=await supabaseClient.from("follows")
        .select("following_id")
        .eq("follower_id",currentUser.id);
      if(followResult.error)console.warn("Não foi possível carregar os seguimentos:",followResult.error.message);
      else followingIds=new Set((followResult.data||[]).map(row=>String(row.following_id)));
    }
    const creatorIds=[...new Set(postRows.map(p=>p.creator_id).filter(Boolean))];
    let creatorProfiles=[];
    if(creatorIds.length){
      const profileResult=await supabaseClient.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").in("id",creatorIds);
      if(profileResult.error) console.warn("Perfis dos criadores não carregados:",profileResult.error.message);
      else creatorProfiles=profileResult.data||[];
    }
    const profilesById=new Map(creatorProfiles.map(p=>[String(p.id),p]));
    posts=postRows.map(p=>{
      const profile=profilesById.get(String(p.creator_id))||{};
      return {
        ...p,
        creatorName:profile.display_name || profile.name || p.creator_name || p.name || p.display_name || "Criador",
        creatorUsername:profile.username || p.creator_username || p.username || "",
        avatar_url:profile.avatar_url || p.avatar_url || p.creator_avatar_url || "",
        verification_badge:profile.verification_badge || "none",
        likeCount:Number(p.like_count ?? p.likes ?? 0),
        commentCount:Number(p.comment_count ?? p.comments_count ?? 0),
        displayMediaUrl:(p.access_type==="premium" || p.access_type==="exclusive" || String(p.media_url||"").startsWith("private:")) ? null : p.media_url,
        following:followingIds.has(String(p.creator_id)),
        likedByMe:false
      };
    });

    await carregarMediaPrivada();
    await carregarMediaPremium();

    // Os contadores vêm da base de dados e são recalculados sempre que
    // a página é carregada, por isso não desaparecem depois de atualizar.
    await carregarContadoresPosts();
    if(currentUser) await carregarLikesDoUtilizador();
  }catch(error){
    console.error(error);
    posts=[];
  }
}

async function carregarMediaPrivada(){
 if(!supabaseClient||!currentUser||!posts.length)return;
 const privatePosts=posts.filter(p=>String(p.media_url||"").startsWith("private:"));
 await Promise.all(privatePosts.map(async post=>{
  const path=String(post.media_url).slice(8);
  const signed=await supabaseClient.storage.from("private-media").createSignedUrl(path,300);
  if(!signed.error&&signed.data?.signedUrl)post.displayMediaUrl=signed.data.signedUrl;
  else console.warn("Mídia privada indisponível:",signed.error?.message);
 }));
}
async function carregarMediaPremium(){
  if(!supabaseClient || !currentUser || !posts.length)return;

  const premium=posts.filter(p=>
    (p.access_type==="premium" || p.access_type==="exclusive") &&
    p.media_url &&
    !/^https?:\/\//i.test(String(p.media_url))
  );
  if(!premium.length)return;

  // A aplicação só pede URLs temporários para compras pagas,
  // assinaturas ativas ou publicações do próprio criador.
  let purchasedPostIds=new Set();
  let subscribedCreatorIds=new Set();
  try{
    const now=new Date().toISOString();
    const [purchasesRes,subscriptionsRes]=await Promise.all([
      supabaseClient.from("post_purchases")
        .select("post_id")
        .eq("buyer_id",currentUser.id)
        .eq("status","paid"),
      supabaseClient.from("creator_subscriptions")
        .select("creator_id")
        .eq("subscriber_id",currentUser.id)
        .eq("status","active")
        .gt("current_period_end",now)
    ]);
    if(purchasesRes.error)throw purchasesRes.error;
    if(subscriptionsRes.error)throw subscriptionsRes.error;
    purchasedPostIds=new Set((purchasesRes.data||[]).map(x=>String(x.post_id)));
    subscribedCreatorIds=new Set((subscriptionsRes.data||[]).map(x=>String(x.creator_id)));
  }catch(e){
    console.warn("Não foi possível confirmar os acessos Premium:",e?.message||e);
    // Em caso de erro, mantém apenas o acesso do próprio criador.
  }

  const entitled=premium.filter(post=>
    String(post.creator_id)===String(currentUser.id) ||
    purchasedPostIds.has(String(post.id)) ||
    subscribedCreatorIds.has(String(post.creator_id))
  );

  await Promise.all(entitled.map(async post=>{
    try{
      const {data,error}=await supabaseClient.storage
        .from("premium-media")
        .createSignedUrl(post.media_url,300);
      if(!error && data?.signedUrl){
        post.displayMediaUrl=data.signedUrl;
      }
    }catch(e){
      console.warn("Conteúdo Premium bloqueado:",e?.message||e);
    }
  }));
}

async function carregarContadoresPosts(){
  if(!supabaseClient || !posts.length)return;

  const ids=posts.map(p=>p.id).filter(Boolean);
  if(!ids.length)return;

  try{
    const [likesRes,commentsRes]=await Promise.all([
      supabaseClient.from("likes").select("post_id").in("post_id",ids),
      supabaseClient.from("comments").select("post_id").in("post_id",ids)
    ]);

    if(likesRes.error){
      console.warn("Contagem de likes:",likesRes.error.message);
    }else{
      const counts={};
      (likesRes.data||[]).forEach(row=>{
        const id=String(row.post_id);
        counts[id]=(counts[id]||0)+1;
      });
      posts=posts.map(p=>({...p,likeCount:counts[String(p.id)]||0}));
    }

    if(commentsRes.error){
      console.warn("Contagem de comentários:",commentsRes.error.message);
    }else{
      const counts={};
      (commentsRes.data||[]).forEach(row=>{
        const id=String(row.post_id);
        counts[id]=(counts[id]||0)+1;
      });
      posts=posts.map(p=>({...p,commentCount:counts[String(p.id)]||0}));
    }
  }catch(e){
    console.warn("Contadores das publicações:",e);
  }
}

async function carregarLikesDoUtilizador(){
  if(!supabaseClient || !currentUser || !posts.length)return;
  try{
    const {data,error}=await supabaseClient
      .from("likes")
      .select("post_id")
      .eq("user_id",currentUser.id);

    if(error){
      console.warn("Likes não carregados:",error.message);
      return;
    }

    const ids=new Set((data||[]).map(x=>String(x.post_id)));
    posts=posts.map(p=>({...p,likedByMe:ids.has(String(p.id))}));
  }catch(e){console.warn(e)}
}

async function carregarCriadores(){
  if(!supabaseClient)return;
  try{
    const [profilesRes,followsRes,blocksOut]=await Promise.all([
      supabaseClient.from("profiles")
        .select("id,display_name,name,username,bio,avatar_url,status_note,is_online,created_at,updated_at,verification_badge")
        .limit(150),
      supabaseClient.from("follows").select("follower_id,following_id,status"),
      currentUser?supabaseClient.from("user_blocks").select("blocked_id").eq("blocker_id",currentUser.id):Promise.resolve({data:[],error:null})
    ]);
    if(profilesRes.error)throw profilesRes.error;
    if(followsRes.error)throw followsRes.error;
    const followerCounts={};
    (followsRes.data||[]).filter(row=>row.status==="accepted").forEach(row=>{
      const id=String(row.following_id||"");
      if(id)followerCounts[id]=(followerCounts[id]||0)+1;
    });
    const followedIds=new Set((followsRes.data||[])
      .filter(row=>String(row.follower_id)===String(currentUser?.id) && (row.status==="accepted"||row.status==="pending"))
      .map(row=>String(row.following_id)));
    const hiddenIds=new Set((blocksOut.data||[]).map(x=>String(x.blocked_id)));
    creators=(profilesRes.data||[]).filter(profile=>!hiddenIds.has(String(profile.id))).map(profile=>({
      ...profile,
      followerCount:followerCounts[String(profile.id)]||0,
      isFollowed:followedIds.has(String(profile.id))
    }));
  }catch(e){
    console.warn("Perfis/ranking de seguidores não carregados:",e?.message||e);
    creators=[];
  }
}

function renderExplore(){
  const grid=document.getElementById("exploreGrid");
  if(!grid)return;

  const query=(document.getElementById("exploreSearch")?.value||"").trim().toLowerCase();
  const topPosts=[...posts]
    .filter(p=>p.access_type!=="premium" && p.access_type!=="exclusive")
    .filter(p=>!query || `${p.title||""} ${p.description||""} ${p.creatorName||""} ${p.creatorUsername||""}`.toLowerCase().includes(query))
    .sort((a,b)=>Number(b.likeCount||0)-Number(a.likeCount||0) || new Date(b.created_at||0)-new Date(a.created_at||0))
    .slice(0,5);
  const topCreators=[...creators]
    .filter(c=>!currentUser||String(c.id)!==String(currentUser.id))
    .filter(c=>!query || `${c.display_name||c.name||""} ${c.username||""}`.toLowerCase().includes(query))
    .sort((a,b)=>Number(b.followerCount||0)-Number(a.followerCount||0))
    .slice(0,3);

  const profileCards=topCreators.map((c,index)=>{
    const name=c.display_name||c.name||c.username||"Utilizador";
    const avatar=c.avatar_url ? `<img src="${esc(c.avatar_url)}" alt="">` : initials(name);
    return `<button class="vh-explore-profile" type="button" onclick="openCreator('${esc(c.id)}')" aria-label="Abrir perfil de ${esc(name)}">
      <span class="vh-explore-profile-avatar">${avatar}${vhBadgeMarkup(c.verification_badge,true)}</span>
      <span class="vh-explore-profile-name">${esc(name)}${vhBadgeMarkup(c.verification_badge)}</span>
      <span class="vh-explore-profile-count">${Number(c.followerCount||0).toLocaleString("pt-PT")} seguidores</span>
    </button>`;
  }).join("");

  const postCards=topPosts.map((p,index)=>{
    const mediaUrl=(p.access_type==="premium"||p.access_type==="exclusive") ? "" : String(p.media_url||"").startsWith("private:") ? safeVibeStorageUrl(p.displayMediaUrl,"private") : safeVibeStorageUrl(p.displayMediaUrl||p.media_url,"public");
    const isVideo=p.media_type==="video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(mediaUrl||"");
    const media=mediaUrl
      ? (isVideo ? `<video src="${esc(mediaUrl)}" muted playsinline preload="metadata"></video>` : `<img src="${esc(mediaUrl)}" alt="${esc(p.title||"Publicação")}" loading="lazy">`)
      : `<span class="vh-explore-post-placeholder">${esc((p.title||p.description||"VibeHub").slice(0,70))}</span>`;
    return `<button class="vh-explore-post vh-explore-post-${index+1}" type="button" onclick="openPost('${esc(p.id)}')" aria-label="Ver publicação de ${esc(p.creatorName||"Criador")}">
      ${media}<span class="vh-explore-post-shade"></span>
      <span class="vh-explore-post-meta"><strong>${esc(p.creatorName||"Criador")}</strong><span>♥ ${Number(p.likeCount||0).toLocaleString("pt-PT")}</span></span>
    </button>`;
  }).join("");

  grid.innerHTML=`
    <section class="vh-explore-section vh-explore-people">
      <div class="vh-explore-heading"><h2>Perfis mais seguidos</h2><span>Top 3 · Mais seguidores</span></div>
      <div class="vh-explore-profile-row">${profileCards||'<div class="vh-explore-empty">Ainda não há perfis suficientes.</div>'}</div>
    </section>
    <section class="vh-explore-section vh-explore-popular">
      <div class="vh-explore-heading"><h2>Publicações populares</h2><span>Top 5 · Mais gostos</span></div>
      <div class="vh-explore-mosaic">${postCards||'<div class="vh-explore-empty">Ainda não há publicações populares.</div>'}</div>
    </section>`;
}
/* =========================
   MODAIS
========================= */

let vhModalScrollY=0;
let vhModalBodyLocked=false;

function lockVhModalBackground(){
  if(vhModalBodyLocked)return;
  vhModalScrollY=window.scrollY||window.pageYOffset||0;
  document.body.classList.add("vh-modal-open");
  document.body.style.position="fixed";
  document.body.style.top=`-${vhModalScrollY}px`;
  document.body.style.left="0";
  document.body.style.right="0";
  document.body.style.width="100%";
  document.body.style.overflow="hidden";
  vhModalBodyLocked=true;
}

function unlockVhModalBackground(){
  if(!vhModalBodyLocked)return;
  document.body.classList.remove("vh-modal-open");
  document.body.style.position="";
  document.body.style.top="";
  document.body.style.left="";
  document.body.style.right="";
  document.body.style.width="";
  document.body.style.overflow="";
  window.scrollTo(0,vhModalScrollY);
  vhModalBodyLocked=false;
}

function openModal(type,data=null){
  const modal=document.getElementById("modal");
  const card=document.getElementById("modalCard");
  if(!modal||!card)return;

  currentModal = {
  type: type,
  data: data
};

  if(type==="login") card.innerHTML=loginHTML();
  else if(type==="signup") card.innerHTML=signupHTML();
  else if(type==="profile") card.innerHTML=profileHTML();
  else if(type==="create") card.innerHTML=createPostHTML(data);
  else if(type==="comments") card.innerHTML=commentsHTML(data);
  else if(type==="notifications") card.innerHTML=notificationsHTML();
  else if(type==="creator") card.innerHTML=creatorHTML(data);
  else if(type==="media") card.innerHTML=mediaViewerHTML(data);
  else if(type==="premium") card.innerHTML=premiumPurchaseHTML(data);
  else if(type==="post") card.innerHTML=postHTML(data);
  else if(type==="share") card.innerHTML=awaitShareHTML(data);
  else if(type==="editPost") card.innerHTML=editPostHTML(data);
  else if(type==="storyCreate") card.innerHTML=storyCreateHTML();
  else if(type==="storyViewer") card.innerHTML=storyViewerHTML(data);
  else card.innerHTML=`<div class="modal-head"><h2>VibeHub</h2><button class="close" onclick="closeModal()">×</button></div>`;

  modal.classList.add("show");
  if(type==="storyViewer"){setupStoryViewerGestures(card);startStoryPlayback(card,data);}else stopStoryPlayback();
  if(type==="login") mountAuthCaptcha("loginCaptcha");
  if(type==="signup") mountAuthCaptcha("signupCaptcha");
}

function closeModal(){
  document.getElementById("modal")?.classList.remove("show");
  unlockVhModalBackground();
  if(currentModal.type==="storyCreate" && storyPreviewObjectUrl){
    URL.revokeObjectURL(storyPreviewObjectUrl);
    storyPreviewObjectUrl=null;
  }
  currentModal = {type:null,data:null};
}

function modalBackdrop(event){
  if(event.target.id==="modal")closeModal();
}

function getRememberedAccounts(){
  try{
    const saved=JSON.parse(localStorage.getItem("vh_recent_accounts")||"[]");
    return Array.isArray(saved)?saved.filter(x=>typeof x==="string"?x.includes("@"):x&&typeof x.email==="string"&&x.email.includes("@")).slice(0,5):[];
  }catch(e){return [];}
}
function userNameFromEmail(){return "Conta";}
function rememberAccountEmail(email){
  const clean=String(email||"").trim().toLowerCase();
  if(!clean||!clean.includes("@"))return;
  try{
    const profile=currentProfile||{};
    const entry={email:clean,name:profile.display_name||profile.name||profile.username||userNameFromEmail(clean),avatar_url:profile.avatar_url||"",verification_badge:profile.verification_badge||"none"};
    const accounts=getRememberedAccounts().filter(x=>(typeof x==="string"?x:x.email).toLowerCase()!==clean);
    accounts.unshift(entry);
    localStorage.setItem("vh_recent_accounts",JSON.stringify(accounts.slice(0,5)));
  }catch(e){console.warn("Não foi possível guardar a lista de contas.");}
}
function selectRememberedAccount(button){
  const email=button?.dataset?.email||"";
  const input=document.getElementById("loginEmail");
  if(input)input.value=email;
  document.getElementById("loginPassword")?.focus();
}
function loginHTML(){
  return `
    <div class="vh-login">
      <div class="vh-login-brand"><span class="vh-login-mark">✦</span><span>VibeHub</span></div>
      <div class="vh-login-intro">
        <h2>Bem-vindo de volta</h2>
        
      </div>
      <form class="vh-login-form" onsubmit="login(event)">
        <div class="form-group">
          <label for="loginEmail">Email</label>
          <input id="loginEmail" type="email" placeholder="O teu email" required autocomplete="email">
        </div>
        <div class="form-group">
          <label for="loginPassword">Palavra-passe</label>
          <div class="password-field"><input id="loginPassword" type="password" placeholder="A tua palavra-passe" required autocomplete="current-password"><button type="button" class="password-toggle" onclick="toggleAuthPassword('loginPassword',this)">Mostrar</button></div>
        </div>
        <div class="vh-login-forgot"><button type="button" onclick="openForgotPassword()">Esqueceste-te da palavra-passe?</button></div>
        <div class="vh-login-security"><label>Verificação de segurança</label><div id="loginCaptcha"></div></div>
        <button type="submit" class="btn primary vh-login-submit">Entrar</button>
        <div class="vh-login-divider"><span>ou</span></div>
        <button type="button" class="btn vh-login-google" onclick="loginWithGoogle()"><span aria-hidden="true">G</span> Continuar com Google</button>
        <div id="loginMsg" class="msg"></div>
        <div class="vh-login-signup">Ainda não tens conta? <button type="button" onclick="openModal('signup')">Criar conta</button></div>
      </form>
    </div>
  `;
}
function signupHTML(){
  return `
    <div class="modal-head">
      <h2>Criar conta</h2>
      <button class="close" onclick="closeModal()">×</button>
    </div>
    <form onsubmit="signup(event)">
      <div class="form-group">
        <label>Nome</label>
        <input id="signupName" type="text" maxlength="60" required>
      </div>
      <div class="form-group">
        <label>Nome de utilizador</label>
        <input id="signupUsername" type="text" maxlength="30" placeholder="ex.: jackson" required>
      </div>
      <div class="form-group">
        <label>Email</label>
        <input id="signupEmail" type="email" required autocomplete="email">
      </div>
      <div class="form-group">
        <label>Palavra-passe</label>
        <div class="password-field"><input id="signupPassword" type="password" minlength="12" required autocomplete="new-password" oninput="updateSignupPasswordStrength(this.value)"><button type="button" class="password-toggle" onclick="toggleAuthPassword('signupPassword',this)">Mostrar</button></div><div class="password-strength"><div class="password-strength-track"><span id="signupStrengthBar"></span></div><small id="signupStrengthText">Usa 12 ou mais caracteres, maiúsculas, minúsculas, números e símbolos.</small></div>
      </div>
      <div class="form-group"><label>Verificação de segurança</label><div id="signupCaptcha" style="min-height:65px;display:flex;align-items:center;justify-content:center;overflow:hidden"></div></div>
      <label class="auth-consent"><input id="signupConsent" type="checkbox" required><span>Li e aceito os <a href="termos.html" target="_blank" rel="noopener">Termos</a>, a <a href="privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a> e as <a href="regras.html" target="_blank" rel="noopener">Regras da Comunidade</a>.</span></label><label class="auth-consent"><input id="signupAge" type="checkbox" required><span>Confirmo que tenho pelo menos 16 anos.</span></label><div id="signupMsg" class="msg"></div>
      <div class="form-actions">
        <button type="button" class="btn ghost" onclick="openModal('login')">Já tenho conta</button>
        <button type="submit" class="btn primary">Criar conta</button>
      </div>
    </form>
  `;
}

async function getProfileStats(userId){
  const stats={likes:0,followers:0,following:0};
  if(!supabaseClient || !userId) return stats;
  try{
    const [followersRes,followingRes,postRes]=await Promise.all([
      supabaseClient.from("follows").select("id",{count:"exact",head:true}).eq("following_id",userId),
      supabaseClient.from("follows").select("id",{count:"exact",head:true}).eq("follower_id",userId),
      supabaseClient.from("posts").select("id").eq("creator_id",userId)
    ]);
    stats.followers=followersRes.count||0;
    stats.following=followingRes.count||0;
    const postIds=(postRes.data||[]).map(x=>x.id).filter(Boolean);
    if(postIds.length){
      const likesRes=await supabaseClient.from("likes").select("id",{count:"exact",head:true}).in("post_id",postIds);
      stats.likes=likesRes.count||0;
    }
  }catch(e){ console.warn("Perfil stats:",e); }
  return stats;
}

async function openMyProfile(){
  if(!currentUser){openModal("login");return;}
  location.href="perfil.html";
}

function profileHTML(){
  if(!currentUser)return loginHTML();
  const p=currentProfile||{};
  const name=p.display_name || p.name || currentUser.user_metadata?.name || "Utilizador";
  const username=p.username || currentUser.user_metadata?.username || "";
  const avatar=p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="">` : initials(name);
  const stats=p._stats||{likes:0,followers:0,following:0};

  return `
    <div class="modal-head profile-modal-head">
      <button class="icon-btn logout-btn profile-logout" onclick="logout()" aria-label="Sair" title="Sair">
        <svg viewBox="0 0 24 24"><path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4"/><path d="M14 8l4 4-4 4"/><path d="M18 12H9"/></svg>
      </button>
      <div></div>
      <button class="close" onclick="closeModal()">×</button>
    </div>
    <div class="profile-info">
      <div class="profile-big-avatar">${avatar}${vhBadgeMarkup(p.verification_badge,true)}</div>
      <div class="profile-edit-row">
        <h3 class="profile-name-small" style="margin:0">${esc(name)}${vhBadgeMarkup(p.verification_badge)}</h3>
        <button class="edit-profile-icon" onclick="openEditProfile()" aria-label="Editar perfil" title="Editar perfil">
          <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
        </button>
      </div>
      <p>${username ? "@"+esc(username.replace(/^@/,"")) : ""}</p>
    </div>
    <div class="profile-stats">
      <div class="stat"><strong>${stats.likes}</strong><span>Curtidas</span></div>
      <div class="stat"><strong>${stats.followers}</strong><span>Seguidores</span></div>
      <div class="stat"><strong>${stats.following}</strong><span>A seguir</span></div>
    </div>
    <div class="profile-menu">
      <button class="btn" onclick="showManagePosts()">Gerir publicação</button>
      <button class="btn" type="button" onclick="openModal('login')" style="display:block;width:auto;min-width:0;margin:9px auto 0;padding:6px 12px;font-size:12px">Conta →</button>
    </div>
  `;
}

function createPostHTML(mode=null){
  return `
    <div class="create-composer">
      <div class="create-composer-head">
        <div><span class="create-kicker">VIBEHUB · NOVA PUBLICAÇÃO</span><h2>Criar post</h2></div>
        <button class="close" type="button" onclick="closeModal()" aria-label="Fechar">×</button>
      </div>
      <form class="create-composer-form" onsubmit="createPost(event)">
        <textarea id="postTitle" maxlength="2000" rows="7" placeholder="O que queres partilhar? Escreve ou cola aqui a tua publicação…" aria-label="Texto da publicação"></textarea>
        <div class="form-group create-access-group vh-premium-paused" id="postAccessGroup" hidden style="opacity:.55;filter:grayscale(1)">
          <label for="postAccess">Tipo de publicação</label>
          <select id="postAccess" class="form-control" disabled aria-disabled="true">
            <option value="free" selected>Público</option>
            <option value="premium" disabled>Premium — temporariamente indisponível</option>
          </select>
        </div>
        <div id="postPremiumFields" class="form-group vh-premium-paused" hidden style="opacity:.45;filter:grayscale(1)">
          <label for="postPrice">Preço Premium</label>
          <input id="postPrice" type="number" value="" placeholder="Temporariamente indisponível" disabled aria-disabled="true">
          <small>As funcionalidades Premium estão temporariamente indisponíveis.</small>
        </div>
        <div class="create-composer-bottom">
          <label class="create-upload" for="postMediaFile" role="button">
            <span class="create-upload-icon">＋</span><span>Adicionar foto ou vídeo</span>
          </label>
          <input id="postMediaFile" type="file" accept="image/*,video/*" hidden onchange="showSelectedMedia(this)">
          <button class="btn create-submit vh-post-paused" type="button" style="background:#555!important;border-color:#555!important;color:#aaa!important;opacity:.75;cursor:pointer" onclick="showToast('Estamos a trabalhar nisso.')">Post</button>
        </div>
        <div id="postMediaPreview" class="vh-media-ready" hidden></div><div id="postMediaName" class="create-file-name" aria-live="polite"></div>
        <div id="postMsg" class="msg" role="status"></div>
      </form>
    </div>`;
}

function togglePostAccessFields(){
  const file=document.getElementById("postMediaFile")?.files?.[0];
  const group=document.getElementById("postAccessGroup");
  const fields=document.getElementById("postPremiumFields");
  if(group)group.hidden=!file;
  // Premium permanece visível como indisponível, mas nunca pode ser selecionado.
  if(fields)fields.hidden=!file;
}

function mediaViewerHTML(post){
  const mediaUrl=String(post?.media_url||"").startsWith("private:")?post.displayMediaUrl:post?.media_url;
  const isVideo=post?.media_type==="video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(mediaUrl||"");
  return `
    <div class="modal-head">
      <h2>${esc(post?.title || "Publicação")}</h2>
      <button class="close" onclick="closeModal()">×</button>
    </div>
    <div class="media-viewer">
      ${mediaUrl ? (isVideo
        ? `<video src="${esc(mediaUrl)}" controls autoplay playsinline></video>`
        : `<img src="${esc(mediaUrl)}" alt="${esc(post.title || "Publicação")}">`) : '<div class="empty">Esta mídia não está disponível.</div>'}
    </div>
  `;
}

function postHTML(post){
  if(!post)return `<div class="empty">Publicação não encontrada.</div>`;
  const access=post.access_type==="premium" || post.access_type==="exclusive";
  const mediaUrl=access ? post.displayMediaUrl : post.media_url;
  const isVideo=post.media_type==="video" || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(mediaUrl||"");
  const media=mediaUrl
    ? `<div class="post-media">${isVideo?`<video controls preload="metadata" src="${esc(mediaUrl)}"></video>`:`<img src="${esc(mediaUrl)}" alt="${esc(post.title||"Publicação")}">`}</div>`
    : access && post.preview_url
      ? `<div class="post-media premium-preview"><img src="${esc(post.preview_url)}" alt="Pré-visualização desfocada de conteúdo Premium"><div class="premium-preview-overlay"><div class="premium-preview-lock">🔒</div><strong>Conteúdo Premium</strong><span>Compra individual ou assinatura mensal para desbloquear.</span></div></div>`
      : access ? `<div class="post-media premium-media" style="display:grid;place-items:center;min-height:180px"><div style="padding:24px;text-align:center">🔒<br><strong>Conteúdo Premium</strong><p>Compra individual ou assinatura mensal para desbloquear.</p></div></div>` : "";
  return `
    <div class="modal-head"><h2>${esc(post.title||"Publicação")}</h2><button class="close" onclick="closeModal()">×</button></div>
    <article class="post-card">${media}<div class="post-content">
      <h2 class="post-title">${esc(post.title||"Sem título")}</h2>
      ${access?`<div class="exclusive-box"><strong>Conteúdo exclusivo</strong><button class="btn primary access-action" onclick="postAction('premium','${esc(post.id)}')">${mediaUrl?"Ver conteúdo":"Ver opções de acesso"}</button></div>`:""}
    </div></article>`;
}

function commentsHTML(postId){
  const post=posts.find(x=>String(x.id)===String(postId));
  return `
    <div class="comments-dialog">
      <div class="modal-head comments-heading">
        <div><span class="comments-kicker">CONVERSA DA COMUNIDADE</span><h2>Comentários</h2><p>Partilha a tua opinião sobre esta publicação.</p></div>
        <button class="close" onclick="closeModal()" aria-label="Fechar">×</button>
      </div>
      <div id="commentsList" class="comments-list">
        <div class="comments-loading"><span class="comments-loader"></span>A carregar comentários...</div>
      </div>
      ${currentUser ? `
        <div id="commentReplyingTo" class="comments-hint" hidden></div>
        <input id="commentParentId" type="hidden" value="">
        <form class="comments-form" onsubmit="addComment(event,'${esc(postId)}')">
          <input id="commentInput" placeholder="Escreve um comentário..." maxlength="1000" required autocomplete="off">
          <button class="comments-send" aria-label="Enviar comentário" title="Enviar">➤</button>
        </form>
        <div class="comments-hint">Sê respeitoso e mantém a conversa positiva.</div>
      ` : `<div class="comments-login-note">Inicia sessão para participar na conversa.</div>`}
    </div>
  `;
}

function notificationsHTML(){
  return `
    <div class="modal-head">
      <div><h2 style="margin:0">Notificações</h2><div style="font-size:11px;color:var(--muted);margin-top:3px">Atividade nas tuas publicações</div></div>
      <button class="close" onclick="closeModal()">×</button>
    </div>
    <div id="notificationsList" class="notifications-list">
      <div class="notification-empty">A carregar...</div>
    </div>
  `;
}

function creatorHTML(profile){
  if(!profile){
    return `<div class="modal-head"><h2>Perfil</h2><button class="close" onclick="closeModal()">×</button></div><div class="empty">Perfil não encontrado.</div>`;
  }
  const name=profile.display_name||profile.name||profile.username||"Utilizador";
  const username=profile.username?"@"+profile.username.replace(/^@/,""):"";
  const avatar=profile.avatar_url?`<img src="${esc(profile.avatar_url)}" alt="">`:initials(name);
  const isMe=currentUser && String(profile.id)===String(currentUser.id);
  const stats=profile._stats||{likes:0,followers:0,following:0};
  return `
    <div class="modal-head"><h2>Perfil</h2><button class="close" onclick="closeModal()">×</button></div>
    <div class="creator-profile-head">
      <div class="avatar">${avatar}${vhBadgeMarkup(profile.verification_badge,true)}</div>
      <div style="min-width:0"><h3>${esc(name)}${vhBadgeMarkup(profile.verification_badge)}</h3><p>${esc(username)}</p></div>
    </div>
    <div class="creator-profile-description">${esc(profile.bio||"")}</div>
    <div class="profile-stats">
      <div class="stat"><strong>${stats.likes}</strong><span>Curtidas</span></div>
      <div class="stat"><strong>${stats.followers}</strong><span>Seguidores</span></div>
      <div class="stat"><strong>${stats.following}</strong><span>A seguir</span></div>
    </div>
    ${!isMe && currentUser ? `<div class="creator-profile-actions"><button id="followProfileBtn" class="btn primary" onclick="toggleFollowProfile(\'${esc(profile.id)}\')">${profile._isFollowing ? "A seguir" : "Seguir"}</button><button class="btn" onclick="startChatFromProfile(\'${esc(profile.id)}\')">Mensagem</button></div>` : ""}
    <button class="btn" style="width:100%;margin-top:9px" onclick="showCreatorPosts('${esc(profile.id)}')">Ver publicações</button>
  `;
}

/* =========================
   AUTH / SESSÃO
========================= */

async function signup(event){
  event.preventDefault();
  if(loginAttemptInProgress)return;

  const msg=document.getElementById("signupMsg");
  const name=document.getElementById("signupName").value.trim();
  const username=document.getElementById("signupUsername").value.trim().replace(/^@/,"").toLowerCase();
  const email=document.getElementById("signupEmail").value.trim();
  const password=document.getElementById("signupPassword").value;

  if(!supabaseClient){
    msg.textContent="Configura primeiro a Publishable/Anon Key do Supabase.";
    msg.className="msg error";
    return;
  }

  if(!document.getElementById("signupConsent")?.checked){msg.textContent="Tens de aceitar os Termos, a Política de Privacidade e as Regras da Comunidade.";msg.className="msg error";return;}
  if(!document.getElementById("signupAge")?.checked){msg.textContent="O VibeHub exige idade mínima de 16 anos.";msg.className="msg error";return;}
  if(!passwordStrongEnough(password)){msg.textContent="Escolhe uma palavra-passe com 12 ou mais caracteres, maiúsculas, minúsculas, números e símbolos.";msg.className="msg error";return;}
  const captchaToken=getAuthCaptchaToken(msg);
  if(!captchaToken)return;
  msg.textContent="A criar conta...";
  msg.className="msg";

  try{
    loginAttemptInProgress=true;
    const result=await supabaseClient.auth.signUp({
      email,
      password,
      options:{
        captchaToken,
        data:{name,username,age_confirmed:true,age_minimum:16,accepted_terms_version:"2026-12",accepted_privacy_version:"2026-12",accepted_community_rules_version:"2026-12"},
        emailRedirectTo:window.location.origin + window.location.pathname
      }
    });
    loginAttemptInProgress=false;
    resetAuthCaptcha();

    if(result.error){
      msg.textContent=result.error.message;
      msg.className="msg error";
      return;
    }

    if(!result.data.session){
      msg.textContent="Conta criada. Confirma o teu email e depois entra na conta.";
      msg.className="msg success";
      return;
    }

    await carregarPerfil(result.data.user);
    await verificarSessao();
    await Promise.all([carregarPosts(),carregarCriadores(),carregarStories()]);
    render();
    closeModal();
    showToast("Conta criada com sucesso!");
  }catch(error){
    loginAttemptInProgress=false;
    resetAuthCaptcha();
    console.error(error);
    msg.textContent=error.message || "Não foi possível criar a conta.";
    msg.className="msg error";
  }
}

async function login(event){
  event.preventDefault();
  if(loginAttemptInProgress)return;

  const msg=document.getElementById("loginMsg");
  const email=document.getElementById("loginEmail").value.trim();
  const password=document.getElementById("loginPassword").value;

  if(!supabaseClient){
    msg.textContent="Configura primeiro a Publishable/Anon Key do Supabase.";
    msg.className="msg error";
    return;
  }

  const captchaToken=getAuthCaptchaToken(msg);
  if(!captchaToken)return;
  msg.textContent="A entrar...";
  msg.className="msg";

  try{
    loginAttemptInProgress=true;
    const result=await supabaseClient.auth.signInWithPassword({
      email,
      password,
      options:{captchaToken}
    });
    resetAuthCaptcha();

    if(result.error){
      loginAttemptInProgress=false;
      msg.textContent="Email ou palavra-passe incorretos. Confirma os dados e tenta novamente.";
      msg.className="msg error";
      return;
    }

    const signedInUser=result.data.user;
    const factors=await supabaseClient.auth.mfa.listFactors();
    if(factors.error){
      loginAttemptInProgress=false;
      await supabaseClient.auth.signOut({scope:"local"});
      msg.textContent="Não foi possível confirmar a proteção da conta. Tenta novamente.";
      msg.className="msg error";
      return;
    }
    const verifiedFactor=(factors.data?.totp||[]).find(x=>x.status==="verified");
    if(verifiedFactor){
      const challenge=await supabaseClient.auth.mfa.challenge({factorId:verifiedFactor.id});
      if(challenge.error){loginAttemptInProgress=false;await supabaseClient.auth.signOut({scope:"local"});msg.textContent="Não foi possível iniciar a verificação de dois fatores. Volta a entrar.";msg.className="msg error";return;}
      showLoginMfaPrompt(verifiedFactor.id,challenge.data.id,signedInUser);
      return;
    }
    loginAttemptInProgress=false;
    await completeLogin(signedInUser);
  }catch(error){
    resetAuthCaptcha();
    loginAttemptInProgress=false;
    console.error(error);
    msg.textContent="Não foi possível iniciar sessão. Confirma os dados e tenta novamente.";
    msg.className="msg error";
  }
}

async function verificarSessao(){
  if(!supabaseClient)return;

  if(!authStateSubscription){
    const {data}=supabaseClient.auth.onAuthStateChange((event,session)=>{
      if(event==="INITIAL_SESSION" || loginAttemptInProgress)return;
      Promise.resolve().then(async()=>{
        if(loginAttemptInProgress)return;
        if(session && await requireMfaForSession(session)){esconderUtilizador();return;}
        currentUser=session?.user || null;
        if(currentUser){
          await carregarPerfil(currentUser);
          await migrateOwnPrivateMedia();
          mostrarUtilizador(currentUser);
          iniciarPresenca();
          await Promise.all([carregarPosts(),carregarCriadores(),carregarStories()]);
          setupFeedRealtime();
          setupMessagesRealtime();
          render();
        }else{
          removeRealtimeChannels();
          pararPresenca();
          currentProfile=null;
          esconderUtilizador();
        }
      }).catch(error=>console.error("Estado de autenticação:",error));
    });
    authStateSubscription=data?.subscription||null;
  }

  try{
    const {data,error}=await supabaseClient.auth.getSession();
    if(error){
      console.error(error);
      return;
    }
    if(data.session && await requireMfaForSession(data.session)){
      esconderUtilizador();
      return;
    }
    currentUser=data.session?.user || null;
    if(currentUser){
      await carregarPerfil(currentUser);
      await migrateOwnPrivateMedia();
      mostrarUtilizador(currentUser);
      iniciarPresenca();
    }else{
      esconderUtilizador();
    }
  }catch(error){
    console.error("Sessão:",error);
  }
}

async function carregarPerfil(user){
  if(!supabaseClient || !user)return null;

  try{
    const {data,error}=await supabaseClient
      .from("profiles")
      .select("id,display_name,name,username,bio,avatar_url,status_note,is_online,created_at,updated_at,verification_badge")
      .eq("id",user.id)
      .maybeSingle();

    if(error){
      console.warn("Perfil:",error.message);
      currentProfile={
        id:user.id,
        display_name:user.user_metadata?.name || "Utilizador",
        username:user.user_metadata?.username || ""
      };
      window.dispatchEvent(new Event("vh:profile-updated"));
      return currentProfile;
    }

    if(data){
      currentProfile=data;
      window.dispatchEvent(new Event("vh:profile-updated"));
      return data;
    }

    const newProfile={
      id:user.id,
      display_name:user.user_metadata?.name || "Utilizador",
      username:user.user_metadata?.username || ""
    };

    const inserted=await supabaseClient
      .from("profiles")
      .insert(newProfile)
      .select("id,display_name,name,username,bio,avatar_url,status_note,is_online,created_at,updated_at,verification_badge")
      .single();

    if(inserted.error){
      console.warn("Não foi possível criar perfil:",inserted.error.message);
      currentProfile=newProfile;
      return newProfile;
    }

    currentProfile=inserted.data;
    return inserted.data;
  }catch(error){
    console.warn(error);
    currentProfile={
      id:user.id,
      display_name:user.user_metadata?.name || "Utilizador",
      username:user.user_metadata?.username || ""
    };
    return currentProfile;
  }
}

function liberarAcesso(){
  const gate=document.getElementById("guestGate");
  const feed=document.getElementById("feed");
  const nav=document.querySelector(".vibe-bottom-nav");

  if(gate)gate.style.display="none";
  if(feed)feed.style.display="";
  if(nav)nav.style.display="";
}

function bloquearAcesso(){
  const gate=document.getElementById("guestGate");
  const feed=document.getElementById("feed");
  const nav=document.querySelector(".vibe-bottom-nav");

  if(gate)gate.style.display="";
  if(feed){
    feed.innerHTML="";
    feed.style.display="none";
  }
  if(nav)nav.style.display="none";
}

function mostrarUtilizador(user){
  const authButtons=document.getElementById("authButtons");
  const userArea=document.getElementById("userArea");
  const notificationsBtn=document.getElementById("notificationsBtn");
  const bottomChat=document.getElementById("bottomChat");

  if(authButtons)authButtons.style.display="none";
  if(userArea)userArea.style.display="flex";
  if(notificationsBtn)notificationsBtn.style.display="flex";
  if(bottomChat)bottomChat.style.display="block";

  liberarAcesso();
  carregarNotificacoes();
}

function esconderUtilizador(){
  const authButtons=document.getElementById("authButtons");
  const userArea=document.getElementById("userArea");
  const notificationsBtn=document.getElementById("notificationsBtn");
  const bottomChat=document.getElementById("bottomChat");

  if(authButtons)authButtons.style.display="flex";
  if(userArea)userArea.style.display="none";
  if(notificationsBtn)notificationsBtn.style.display="none";
  if(bottomChat)bottomChat.style.display="none";

  const count=document.getElementById("notificationCount");
  if(count)count.style.display="none";

  bloquearAcesso();
}

async function logout(){
  try{
    if(supabaseClient){
      try{await supabaseClient.rpc("vh_log_security_event",{p_event_type:"logout"});}catch(e){}
      const {error}=await supabaseClient.auth.signOut();
      if(error)console.warn(error.message);
    }
  }catch(error){
    console.warn(error);
  }

  removeRealtimeChannels();
  pararPresenca();
  currentUser=null;
  currentProfile=null;
  esconderUtilizador();
  closeModal();
  showHome();
  showToast("Sessão terminada.");
}

/* =========================
   PERFIL
========================= */

function openEditProfile(){
  if(!currentUser)return;
  const p=currentProfile||{};
  const name=p.display_name||p.name||"";
  const avatar=p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="">` : initials(name||"V");
  const email=currentUser.email||"";

  document.getElementById("modalCard").innerHTML=`
    <div class="modal-head">
      <h2>Editar perfil</h2>
      <button class="close" onclick="closeModal()">×</button>
    </div>
    <form onsubmit="saveProfile(event)">
      <div class="form-group">
        <label>Foto de perfil</label>
        <div class="avatar-upload">
          <div id="editAvatarPreview" class="avatar-upload-preview">${avatar}</div>
          <div style="flex:1">
            <label class="media-picker" for="editAvatarFile">Adicionar foto</label>
            <input id="editAvatarFile" type="file" accept="image/*" hidden onchange="previewProfileAvatar(this)">
            <div id="editAvatarName" class="media-name">${p.avatar_url ? "Foto atual" : "Nenhuma foto selecionada"}</div>
          </div>
        </div>
      </div>
      <div class="form-group">
        <label>Nome</label>
        <input id="editName" maxlength="60" value="${esc(name)}">
      </div>
      <div class="form-group">
        <label>Nome de utilizador</label>
        <input id="editUsername" maxlength="30" value="${esc(p.username||"")}">
      </div>
      <div class="form-group">
        <label>Bio</label>
        <textarea id="editBio" maxlength="500">${esc(p.bio||"")}</textarea>
      </div>
      <div class="form-group">
        <label>Email</label>
        <input id="editEmail" type="email" value="${esc(email)}" disabled>
        <div class="msg">O email da conta é gerido pelo sistema de autenticação.</div>
      </div>
      <div id="editMsg" class="msg"></div>
      <div class="form-actions">
        <button type="button" class="btn ghost" onclick="openModal('profile')">Cancelar</button>
        <button class="btn primary">Guardar</button>
      </div>
    </form>
  `;
}

function previewProfileAvatar(input){
  const file=input?.files?.[0];
  const preview=document.getElementById("editAvatarPreview");
  const name=document.getElementById("editAvatarName");
  if(!file)return;
  if(!file.type.startsWith("image/")){showToast("Escolhe uma imagem.");return;}
  if(name)name.textContent=mediaSelectionLabel(file);
  if(preview){
    const url=URL.createObjectURL(file);
    preview.innerHTML=`<img src="${url}" alt="Pré-visualização">`;
  }
}

async function saveProfile(event){
  event.preventDefault();
  const msg=document.getElementById("editMsg");
  if(!supabaseClient||!currentUser){msg.textContent="Precisas de estar ligado à conta.";msg.className="msg error";return;}

  const payload={
    display_name:document.getElementById("editName").value.trim(),
    username:document.getElementById("editUsername").value.trim().replace(/^@/,"").toLowerCase(),
    bio:document.getElementById("editBio").value.trim()
  };
const file=document.getElementById("editAvatarFile")?.files?.[0];
  msg.textContent="A guardar...";msg.className="msg";

  try{
    if(file){
      const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const path=`${currentUser.id}/avatar-${Date.now()}-${safeName}`;
      const {error:uploadError}=await supabaseClient.storage.from("media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
      if(uploadError){msg.textContent=uploadError.message;msg.className="msg error";return;}
      const {data}=supabaseClient.storage.from("media").getPublicUrl(path);
      if(data?.publicUrl)payload.avatar_url=data.publicUrl;
    }

    let result=await supabaseClient.from("profiles").update(payload).eq("id",currentUser.id).select("id,display_name,name,username,bio,avatar_url,status_note,is_online,created_at,updated_at,verification_badge").single();
    if(result.error){msg.textContent=result.error.message;msg.className="msg error";return;}

    currentProfile=result.data;
    await carregarPosts();
    await carregarCriadores();
    render();
    closeModal();
    showToast("Perfil atualizado.");
  }catch(error){msg.textContent=error.message||"Não foi possível atualizar o perfil.";msg.className="msg error";}
}

function showManagePosts(){
  if(!currentUser){openModal("login");return;}
  closeModal();
  document.getElementById("feed").style.display="none";
  document.getElementById("creatorBox").style.display="none";
  document.getElementById("explorePanel").classList.remove("show");
  document.getElementById("chatPanel").classList.remove("show");
  document.getElementById("managePanel").classList.add("show");
  setBottomActive("bottomHome");
  renderManagePosts();
}

function renderManagePosts(){
  const grid=document.getElementById("manageGrid");
  if(!grid)return;
  const mine=posts.filter(p=>String(p.creator_id||"")===String(currentUser?.id||""));
  if(!mine.length){grid.innerHTML=`<div class="empty" style="grid-column:1/-1">Ainda não tens publicações.</div>`;return;}
  grid.innerHTML=mine.map(p=>{
    const url=(p.access_type==="premium"||p.access_type==="exclusive"||String(p.media_url||"").startsWith("private:"))?p.displayMediaUrl:p.media_url;
    const isVideo=p.media_type==="video"||/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url||"");
    const media=url?(isVideo?`<video src="${esc(url)}" muted preload="metadata"></video>`:`<img src="${esc(url)}" alt="">`):`<div style="padding:25px;text-align:center">🔒 Premium</div>`;
    const type=(p.access_type==="premium"||p.access_type==="exclusive")?"Premium":"Público";
    return `<div class="manage-card"><div class="manage-card-media">${media}<div class="manage-card-overlay"><div class="manage-card-title">${esc(p.title||"Sem título")}</div><div class="manage-card-type">${type}</div></div></div><button class="manage-dots" type="button" onclick="toggleManageMenu(this);return false;" aria-label="Opções">⋯</button><div class="manage-menu"><button type="button" onclick="event.stopPropagation(); editPost('${esc(p.id)}')">Editar</button><button type="button" class="danger" onclick="event.stopPropagation(); deletePost('${esc(p.id)}')">Eliminar</button></div></div>`;
  }).join("");
}

function toggleManageMenu(button){
  if(!button)return;
  const card=button.closest(".manage-card,.post-card-head");
  const target=card?.querySelector(".manage-menu");
  if(!target)return;

  const wasOpen=target.classList.contains("show");
  document.querySelectorAll(".manage-menu.show").forEach(x=>{x.classList.remove("show");x.style.display="none";});
  if(!wasOpen){
    target.classList.add("show");
    target.style.display="block";
  }
}

document.addEventListener("click",function(event){
  if(event.target.closest(".manage-menu") || event.target.closest(".manage-dots"))return;
  document.querySelectorAll(".manage-menu.show").forEach(x=>{
    x.classList.remove("show");
    x.style.display="none";
  });
});

function editPost(postId){
  const post=posts.find(p=>String(p.id)===String(postId));
  if(!post)return;
  closeModal();
  openModal("editPost",post);
}

function editPostHTML(post){
  const access=post.access_type==="premium"||post.access_type==="exclusive"?"premium":"free";
  return `<div class="modal-head"><h2>Editar publicação</h2><button class="close" onclick="closeModal()">×</button></div>
  <form onsubmit="savePostEdit(event,'${esc(post.id)}')">
    <div class="form-group"><label>Título</label><input id="editPostTitle" maxlength="150" required value="${esc(post.title||"")}"></div>
    <div class="form-group"><label>Mídia atual</label><div class="media-name">${post.media_url?"A publicação já tem uma foto/vídeo. Podes manter ou trocar.":"Sem mídia"}</div></div>
    <div class="form-group"><label>Trocar foto ou vídeo</label><label class="media-picker" for="editPostMediaFile">Adicionar foto ou vídeo</label><input id="editPostMediaFile" type="file" accept="image/*,video/*" hidden onchange="showEditMedia(this)"><div id="editPostMediaName" class="media-name">Manter mídia atual</div><div id="editPostMediaPreview" class="vh-media-ready" hidden></div></div>
    <div class="form-group"><label>Tipo</label><select id="editPostAccess" onchange="toggleEditPostPrice()"><option value="free" ${access==="free"?"selected":""}>Público</option><option value="premium" ${access==="premium"?"selected":""}>Exclusivo</option></select></div>
    <div id="editPostPriceGroup" class="form-group" style="display:${access==="premium"?"block":"none"}"><label>Preço</label><input id="editPostPrice" type="number" min="0.50" max="500" step="0.01" value="${esc(post.price||"")}" placeholder="4,99"></div>
    <div id="editPostMsg" class="msg"></div>
    <div class="form-actions"><button type="button" class="btn ghost" onclick="closeModal()">Cancelar</button><button class="btn primary">Guardar alterações</button></div>
  </form>`;
}

function showEditMedia(input){const f=input?.files?.[0];const n=document.getElementById("editPostMediaName");if(n)n.textContent=f?mediaSelectionLabel(f):"Manter mídia atual";renderMediaReady(f,"editPostMediaPreview");}
function toggleEditPostPrice(){const t=document.getElementById("editPostAccess"),g=document.getElementById("editPostPriceGroup");if(t&&g)g.style.display=t.value==="premium"?"block":"none";}

async function savePostEdit(event,postId){
  event.preventDefault();
  const msg=document.getElementById("editPostMsg");
  const post=posts.find(p=>String(p.id)===String(postId));
  if(!post||!currentUser||String(post.creator_id)!==String(currentUser.id))return;
  const payload={title:document.getElementById("editPostTitle").value.trim(),access_type:document.getElementById("editPostAccess").value};
  const file=document.getElementById("editPostMediaFile")?.files?.[0];
  const priceValue=document.getElementById("editPostPrice")?.value||"";
  const price=payload.access_type==="premium"?Number(priceValue):null;
  const wasPremium=post.access_type==="premium"||post.access_type==="exclusive";
  if(payload.access_type==="premium"&&(!Number.isFinite(price)||price<0.50||price>500)){
    msg.textContent="Define um preço entre 0,50 € e 500 €.";msg.className="msg error";return;
  }
  if(payload.access_type!==(wasPremium?"premium":"free")&&!file){
    msg.textContent="Para mudar entre público e Premium, substitui também a foto ou vídeo para o guardar no local correto.";msg.className="msg error";return;
  }
  if(payload.access_type==="premium")payload.price=price;
  else payload.price=null;
  msg.textContent="A guardar...";msg.className="msg";
  let uploadedBucket=null,uploadedPath=null,previewPath=null;
  if(payload.access_type!=="premium")payload.preview_url=null;
  try{
    if(file){
      if(!file.type.startsWith("image/")&&!file.type.startsWith("video/"))throw new Error("Escolhe uma foto ou vídeo válido.");
      const stamp=Date.now();
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const path=`${currentUser.id}/${stamp}-edit-${safe}`;
      const privacy=await supabaseClient.from("account_settings").select("is_private").eq("user_id",currentUser.id).maybeSingle();
       if(privacy.error)throw privacy.error;
       const isPrivateAccount=!!privacy.data?.is_private;
       const bucket=payload.access_type==="premium"?"premium-media":isPrivateAccount?"private-media":"media";
      uploadedBucket=bucket;uploadedPath=path;
      const up=await supabaseClient.storage.from(bucket).upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
      if(up.error)throw up.error;
      if(bucket==="premium-media"){
        payload.media_url=path;
        previewPath=`${currentUser.id}/premium-previews/${stamp}-edit-preview.jpg`;
        msg.textContent="A preparar pré-visualização desfocada...";
        payload.preview_url=await uploadPremiumPreview(file,previewPath);
      }else if(bucket==="private-media"){
        payload.media_url="private:"+path;
        payload.preview_url=null;
      }else{
        const pub=supabaseClient.storage.from("media").getPublicUrl(path);
        payload.media_url=pub.data?.publicUrl||null;
        payload.preview_url=null;
      }
      payload.media_type=file.type.startsWith("video/")?"video":"image";
      if(!payload.media_url)throw new Error("Não foi possível preparar a mídia.");
    }
    const result=await supabaseClient.from("posts").update(payload).eq("id",postId).eq("creator_id",currentUser.id);
    if(result.error)throw result.error;
    await carregarPosts();
    closeModal();
    renderManagePosts();
    render();
    showToast("Publicação atualizada!");
  }catch(e){
    if(uploadedBucket&&uploadedPath)await supabaseClient.storage.from(uploadedBucket).remove([uploadedPath]).catch(()=>{});
    if(previewPath)await supabaseClient.storage.from("media").remove([previewPath]).catch(()=>{});
    msg.textContent=e.message||"Não foi possível atualizar.";
    msg.className="msg error";
  }
}

const deletingPostIds=new Set();

async function deletePost(postId,button){
  const post=posts.find(p=>String(p.id)===String(postId));
  const key=String(postId);
  if(!post||!currentUser||String(post.creator_id)!==String(currentUser.id)||deletingPostIds.has(key)||button?.disabled)return;
  if(!confirm("Tens a certeza que queres eliminar esta publicação? Esta ação não pode ser desfeita."))return;
  deletingPostIds.add(key);
  const originalText=button?.textContent||"Eliminar";
  if(button){button.disabled=true;button.textContent="A eliminar…";button.setAttribute("aria-busy","true");}
  try{
    const {error}=await supabaseClient.from("posts").delete().eq("id",postId).eq("creator_id",currentUser.id);
    if(error)throw error;
    posts=posts.filter(p=>String(p.id)!==String(postId));
    renderManagePosts();render();
    showToast("Publicação eliminada.");
  }catch(e){
    console.error("Eliminar publicação:",e);
    showToast(e.message||"Não foi possível eliminar a publicação.");
  }finally{
    deletingPostIds.delete(key);
    if(button?.isConnected){button.disabled=false;button.textContent=originalText;button.removeAttribute("aria-busy");}
  }
}

function openCreatePost(mode=null){
  if(!currentUser){
    openModal("login");
    return;
  }
  openModal("create",mode);
}

/* =========================
   PUBLICAÇÕES
========================= */


function mediaSelectionLabel(file){
 if(!file)return "Nenhum ficheiro selecionado";
 const kind=file.type.startsWith("video/")?"Vídeo":"Imagem";
 const size=file.size>=1024*1024?(file.size/1024/1024).toFixed(1)+" MB":Math.max(1,Math.round(file.size/1024))+" KB";
 return kind+" pronta · "+size;
}
function renderMediaReady(file,targetId){
 const target=document.getElementById(targetId);if(!target)return;
 target.replaceChildren();
 if(!file){target.hidden=true;return;}
 const url=URL.createObjectURL(file);
 const media=file.type.startsWith("video/")?document.createElement("video"):document.createElement("img");
 media.src=url;media.className="vh-media-ready-thumb";
 if(media.tagName==="VIDEO"){media.muted=true;media.playsInline=true;media.controls=true;}
 media.alt="Pré-visualização da mídia";
 const details=document.createElement("div");details.className="vh-media-ready-details";
 const title=document.createElement("strong");title.textContent=file.type.startsWith("video/")?"Vídeo pronto":"Imagem pronta";
 const meta=document.createElement("span");meta.textContent=mediaSelectionLabel(file).split(" · ")[1]+" · "+(file.name.split(".").pop()||"ficheiro").toUpperCase();
 details.append(title,meta);target.append(media,details);target.hidden=false;
}

function showSelectedMedia(input){
  const name=document.getElementById("postMediaName");
  const file=input?.files?.[0];
  if(name)name.textContent=file ? mediaSelectionLabel(file) : "Nenhum ficheiro selecionado";
  if(!file){
    const type=document.getElementById("postAccess");
    if(type)type.value="free";
  }
  togglePostAccessFields();
  renderMediaReady(file,"postMediaPreview");
}

function togglePostPrice(){
  const type=document.getElementById("postAccess");
  const group=document.getElementById("postPriceGroup");
  if(!type || !group)return;
  const exclusive=type.value==="premium";
  group.style.display=exclusive ? "block" : "none";
  if(!exclusive){
    const price=document.getElementById("postPrice");
    if(price)price.value="";
  }
}

async function uploadPremiumPreview(file,previewPath){
  const objectUrl=URL.createObjectURL(file);
  let source=null;
  try{
    const isVideo=file.type.startsWith("video/");
    let width=0,height=0;
    if(isVideo){
      source=document.createElement("video");
      source.muted=true;source.playsInline=true;source.preload="auto";
      source.src=objectUrl;
      await new Promise((resolve,reject)=>{
        source.onloadeddata=resolve;
        source.onerror=()=>reject(new Error("Não foi possível criar a pré-visualização deste vídeo."));
      });
      width=source.videoWidth;height=source.videoHeight;
    }else{
      source=new Image();
      source.src=objectUrl;
      await new Promise((resolve,reject)=>{
        source.onload=resolve;
        source.onerror=()=>reject(new Error("Não foi possível criar a pré-visualização desta imagem."));
      });
      width=source.naturalWidth;height=source.naturalHeight;
    }
    if(!width||!height)throw new Error("A mídia não tem dimensões válidas para a pré-visualização.");
    const maxSide=640,scale=Math.min(1,maxSide/Math.max(width,height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(width*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("O navegador não conseguiu preparar a pré-visualização.");
    ctx.filter="blur(18px)";
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.72));
    if(!blob)throw new Error("Não foi possível exportar a pré-visualização.");
    const {error}=await supabaseClient.storage.from("media").upload(previewPath,blob,{
      cacheControl:"3600",upsert:false,contentType:"image/jpeg"
    });
    if(error)throw error;
    const {data}=supabaseClient.storage.from("media").getPublicUrl(previewPath);
    if(!data?.publicUrl)throw new Error("Não foi possível obter a pré-visualização pública.");
    return data.publicUrl;
  }finally{
    URL.revokeObjectURL(objectUrl);
  }
}

async function createPost(event){
  event.preventDefault();
  showToast("Estamos a trabalhar nisso.");
  return;
  const form=event.currentTarget;
  const submitButton=form?.querySelector('button[type="submit"]');
  if(submitButton?.disabled)return;
  const msg=document.getElementById("postMsg");
  if(!supabaseClient||!currentUser){msg.textContent="Entra na tua conta primeiro.";msg.className="msg error";return;}

  const titleInput=document.getElementById("postTitle");
  const title=titleInput?.value.trim()||"";
  const access_type=document.getElementById("postAccess")?.value||"free";
  const fileInput=document.getElementById("postMediaFile");
  const file=fileInput?.files?.[0]||null;
  const priceValue=document.getElementById("postPrice")?.value||"";
  const price=access_type==="premium"?Number(priceValue):null;

  if(!title&&!file){msg.textContent="Escreve uma publicação ou escolhe uma foto/vídeo.";msg.className="msg error";return;}
  const allowedPostTypes=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","video/quicktime"];
  if(file&&!allowedPostTypes.includes(file.type)){
    msg.textContent="Formato não suportado. Usa JPG, PNG, WEBP, GIF, MP4, MOV ou WEBM.";msg.className="msg error";return;
  }
  if(file&&file.size>50*1024*1024){
    msg.textContent="O ficheiro deve ter no máximo 50 MB.";msg.className="msg error";return;
  }
  if(access_type==="premium"&&!file){
    msg.textContent="As publicações Premium precisam de uma foto ou vídeo.";msg.className="msg error";return;
  }
  if(access_type==="premium"&&(!Number.isFinite(price)||price<0.50||price>500)){
    msg.textContent="Define um preço entre 0,50 € e 500 €.";msg.className="msg error";return;
  }

  let uploadedBucket=null,uploadedPath=null,previewPath=null;
  const originalButtonText=submitButton?.textContent||"";
  if(submitButton){submitButton.disabled=true;submitButton.textContent="A publicar…";}
  try{
    let media_url=null,preview_url=null,media_type=null;

    if(file){
      msg.textContent="A enviar a mídia...";msg.className="msg";
      const stamp=Date.now();
      const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const filePath=`${currentUser.id}/${stamp}-${safeName}`;
      let privateAccount=false;
      if(access_type!=="premium"){
        const privacy=await supabaseClient.from("account_settings").select("is_private").eq("user_id",currentUser.id).maybeSingle();
        if(privacy.error)throw privacy.error;
        privateAccount=!!privacy.data?.is_private;
      }
      const bucket=access_type==="premium"?"premium-media":privateAccount?"private-media":"media";
      uploadedBucket=bucket;uploadedPath=filePath;
      const {error:uploadError}=await supabaseClient.storage.from(bucket).upload(filePath,file,{
        cacheControl:"3600",upsert:false,contentType:file.type
      });
      if(uploadError)throw uploadError;

      if(access_type==="premium"){
        previewPath=`${currentUser.id}/premium-previews/${stamp}-preview.jpg`;
        msg.textContent="A preparar pré-visualização desfocada...";
        preview_url=await uploadPremiumPreview(file,previewPath);
        media_url=filePath;
      }else if(privateAccount){
        media_url="private:"+filePath;
      }else{
        const {data:publicData}=supabaseClient.storage.from("media").getPublicUrl(filePath);
        media_url=publicData?.publicUrl||null;
        if(!media_url)throw new Error("Não foi possível obter o endereço da mídia.");
      }
      media_type=file.type.startsWith("video/")?"video":"image";
    }

    msg.textContent="A publicar...";
    const payload={
      creator_id:currentUser.id,
      title:title||(file.name.replace(/\.[^.]+$/,"")||"Publicação"),
      description:null,
      media_url,
      preview_url,
      media_type,
      access_type
    };
    if(access_type==="premium")payload.price=price;
    const {error}=await supabaseClient.from("posts").insert(payload);
    if(error)throw error;

    closeModal();
    await carregarPosts();
    render();
    showToast(file
      ? (access_type==="premium"?"Publicação Premium criada com pré-visualização desfocada.":"Publicação criada!")
      : "Publicação de texto criada!");
  }catch(error){
    if(uploadedBucket&&uploadedPath)await supabaseClient.storage.from(uploadedBucket).remove([uploadedPath]).catch(()=>{});
    if(previewPath)await supabaseClient.storage.from("media").remove([previewPath]).catch(()=>{});
    msg.textContent=error.message||"Erro ao publicar.";
    msg.className="msg error";
  }finally{
    if(submitButton){submitButton.disabled=false;submitButton.textContent=originalButtonText;}
  }
}

const likingPostIds=new Set();

async function toggleLike(button,postId){
  if(!currentUser){
    openModal("login");
    return;
  }
  if(!supabaseClient)return;

  const post=posts.find(p=>String(p.id)===String(postId));
  const key=String(postId);
  if(!post||likingPostIds.has(key))return;

  likingPostIds.add(key);
  const matchingButtons=[...document.querySelectorAll('[data-like-post-id]')].filter(el=>el.dataset.likePostId===key);
  const buttons=matchingButtons.length?matchingButtons:[button];
  buttons.forEach(el=>{el.disabled=true;el.setAttribute("aria-busy","true");});

  try{
    if(post.likedByMe){
      const {error}=await supabaseClient
        .from("likes")
        .delete()
        .eq("post_id",postId)
        .eq("user_id",currentUser.id);

      if(error)throw error;

      post.likedByMe=false;
      post.likeCount=Math.max(0,Number(post.likeCount||0)-1);
    }else{
      const {error}=await supabaseClient
        .from("likes")
        .insert({post_id:postId,user_id:currentUser.id});

      if(error)throw error;

      post.likedByMe=true;
      post.likeCount=Number(post.likeCount||0)+1;

      // A notificação de gosto é criada automaticamente pelo trigger SQL.
    }

    render();
  }catch(error){
    console.error("Like:",error);
    showToast("Não foi possível alterar o gosto.");
  }finally{
    likingPostIds.delete(key);
    buttons.forEach(el=>{el.disabled=false;el.removeAttribute("aria-busy");});
  }
}
function commentTextHTML(value){
  let safe=esc(value);
  safe=safe.replace(/(^|\s)@([a-zA-Z0-9_.]{2,30})/g,(all,space,handle)=>space+'<a class="vh-comment-mention" href="perfil.html?username='+encodeURIComponent(handle)+'">@'+esc(handle)+'</a>');
  safe=safe.replace(/(^|\s)#([\p{L}0-9_]{2,40})/gu,(all,space,tag)=>space+'<a class="vh-comment-hashtag" href="index.html?tag='+encodeURIComponent(tag)+'">#'+esc(tag)+'</a>');
  return safe;
}
function replyToComment(commentId,authorName){
  const parent=document.getElementById("commentParentId");
  const input=document.getElementById("commentInput");
  const label=document.getElementById("commentReplyingTo");
  if(parent)parent.value=commentId;
  if(input){input.placeholder="Responder a "+authorName+"…";input.focus();}
  if(label){label.hidden=false;label.innerHTML='A responder a <strong>'+esc(authorName)+'</strong> <button type="button" onclick="cancelCommentReply()">Cancelar</button>';}
}
function cancelCommentReply(){
  const parent=document.getElementById("commentParentId");
  const input=document.getElementById("commentInput");
  const label=document.getElementById("commentReplyingTo");
  if(parent)parent.value="";
  if(input)input.placeholder="Escreve um comentário...";
  if(label){label.hidden=true;label.textContent="";}
}
async function openComments(postId){
  openModal("comments",postId);
  const list=document.getElementById("commentsList");
  if(!list)return;
  if(!supabaseClient){list.innerHTML='<div class="empty">Supabase não configurado.</div>';return;}
  try{
    const {data,error}=await supabaseClient.from("comments").select("*").eq("post_id",postId).order("created_at",{ascending:true});
    if(error){list.innerHTML='<div class="empty">'+esc(error.message)+'</div>';return;}
    if(!data?.length){list.innerHTML='<div class="comments-empty"><span>✦</span><strong>Ainda não há comentários</strong><small>Sê o primeiro a iniciar a conversa.</small></div>';return;}
    const userIds=[...new Set(data.map(x=>x.user_id).filter(Boolean))];
    let profilesById={};
    if(userIds.length){
      const p=await supabaseClient.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").in("id",userIds);
      if(!p.error)profilesById=Object.fromEntries((p.data||[]).map(x=>[String(x.id),x]));
    }
    const children=new Map();
    data.forEach(item=>{const key=String(item.parent_id||"root");if(!children.has(key))children.set(key,[]);children.get(key).push(item);});
    const renderOne=(item,isReply=false)=>{
      const author=profilesById[String(item.user_id)]||{};
      const authorName=author.display_name||author.name||author.username||"Utilizador";
      const username=author.username?"@"+String(author.username).replace(/^@/,""):"";
      const avatar=author.avatar_url?'<img src="'+esc(author.avatar_url)+'" alt="">':initials(authorName);
      const time=item.created_at?new Date(item.created_at).toLocaleString("pt-PT",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}):"";
      const replies=children.get(String(item.id))||[];
      return '<article class="comment-item '+(isReply?'vh-comment-reply':'')+'"><div class="comment-avatar comment-author-avatar" onclick="location.href=\'perfil.html?id='+encodeURIComponent(item.user_id)+'&source=comment\'">'+avatar+vhBadgeMarkup(author.verification_badge,true)+'</div><div class="comment-body"><div class="comment-bubble"><div class="comment-author-line" onclick="location.href=\'perfil.html?id='+encodeURIComponent(item.user_id)+'&source=comment\'"><strong>'+esc(authorName)+vhBadgeMarkup(author.verification_badge)+'</strong>'+(username?'<span>'+esc(username)+'</span>':'')+'</div><p>'+commentTextHTML(item.content||"")+'</p></div><div class="comment-meta">'+esc(time)+' · <button type="button" class="vh-comment-reply-button" onclick="replyToComment(\''+esc(item.id)+'\',\''+esc(authorName.replace(/'/g,"\\'"))+'\')">Responder</button>'+(currentUser&&String(currentUser.id)!==String(item.user_id)?' · <button type="button" class="vh-comment-reply-button" onclick="reportComment(\''+esc(item.id)+'\')">Denunciar</button>':'')+'</div>'+(replies.length?'<div class="vh-comment-replies">'+replies.map(x=>renderOne(x,true)).join("")+'</div>':'')+'</div></article>';
    };
    list.innerHTML=(children.get("root")||[]).map(x=>renderOne(x)).join("")||'<div class="comments-empty"><strong>Não há comentários principais.</strong></div>';
  }catch(error){console.error("Comentários:",error);list.innerHTML='<div class="comments-empty"><strong>Não foi possível carregar os comentários.</strong><small>Tenta novamente.</small></div>';}
}
async function reportComment(commentId){
  if(!currentUser){openModal("login");return;}
  const details=prompt("Descreve o motivo da denúncia:");
  if(details===null)return;
  const cleanDetails=details.trim();
  if(!cleanDetails){showToast("Escreve um motivo para a denúncia.");return;}
  const {error}=await supabaseClient.from("content_reports").insert({reporter_id:currentUser.id,target_type:"comment",target_id:commentId,reason:"other",details:cleanDetails});
  if(error){console.error("Erro ao denunciar comentário:",error);showToast("Não foi possível enviar a denúncia.");return;}
  showToast("Denúncia enviada à moderação.");
}

async function addComment(event,postId){
  event.preventDefault();
  if(!currentUser||!supabaseClient)return;
  const form=event.currentTarget;
  if(form?.dataset.submitting==="true")return;
  const button=form?.querySelector('button[type="submit"]');
  const input=document.getElementById("commentInput");
  const content=input?.value.trim();
  if(!content)return;
  const parentId=document.getElementById("commentParentId")?.value||null;
  const originalText=button?.textContent||"";
  if(form)form.dataset.submitting="true";
  if(button){button.disabled=true;button.textContent="A enviar…";}
  try{
    const payload={post_id:postId,user_id:currentUser.id,content,parent_id:parentId};
    const {error}=await supabaseClient.from("comments").insert(payload);
    if(error)throw error;
    input.value="";
    cancelCommentReply();
    await carregarPosts();
    render();
    await openComments(postId);
  }catch(error){
    console.error("Comentar:",error);
    showToast(error.message||"Não foi possível comentar.");
  }finally{
    if(form)form.dataset.submitting="false";
    if(button){button.disabled=false;button.textContent=originalText;}
  }
}

async function postAction(type,postId){
  if(!currentUser){openModal("login");return;}
  if(type!=="premium")return;
  const post=posts.find(p=>String(p.id)===String(postId));
  if(!post)return;
  let plan=null;
  try{
    const {data}=await supabaseClient.from("creator_subscription_plans")
      .select("monthly_price,currency,enabled")
      .eq("creator_id",post.creator_id).eq("enabled",true).maybeSingle();
    plan=data||null;
  }catch(e){console.warn("Plano mensal ainda não disponível:",e);}
  openModal("premium",{post,plan});
}

async function comprarPublicacaoPremium(){
  showToast("As compras Premium estão temporariamente indisponíveis.");
}
function premiumPurchaseHTML(data){
  const post=data?.post||{};
  const plan=data?.plan;
  const amount=post.price!=null?Number(post.price).toFixed(2).replace(".",",")+" €":"—";
  const monthly=plan?Number(plan.monthly_price).toFixed(2).replace(".",",")+" € / mês":"Indisponível";
  const name=post.creatorName||"Criador";
  const username=post.creatorUsername?"@"+String(post.creatorUsername).replace(/^@/,""):"Criador Premium";
  const avatar=post.avatar_url?'<img src="'+esc(post.avatar_url)+'" alt="">':initials(name);
  const own=String(post.creator_id)===String(currentUser?.id);
  const buyButton=own?'<button class="btn primary" disabled>A tua publicação</button>':'<button class="btn primary" disabled aria-describedby="premiumPaymentNotice">Compras indisponíveis</button>';
  return '<div class="premium-access">'+
    '<div class="premium-access-top"><div><span class="premium-access-label">VIBEHUB · PREMIUM</span><h2>Aceder ao conteúdo</h2></div><button class="close" onclick="closeModal()" aria-label="Fechar">×</button></div>'+
    '<div class="premium-access-post"><span class="premium-access-lock">✦</span><div class="premium-access-post-info"><span>PUBLICAÇÃO PREMIUM</span><strong>'+esc(post.title||"Conteúdo exclusivo")+'</strong></div></div>'+
    '<div class="premium-access-creator"><div class="premium-access-avatar">'+avatar+'</div><div class="premium-access-creator-info"><strong>'+esc(name)+'</strong><span>'+esc(username)+'</span></div><span class="premium-access-creator-tag">CRIADOR</span></div>'+
    '<div class="premium-access-options">'+
      '<div class="premium-access-option"><div class="premium-access-option-info"><span>COMPRA ÚNICA</span><strong>'+amount+'</strong></div>'+buyButton+'</div>'+
      '<div class="premium-access-option"><div class="premium-access-option-info"><span>ASSINATURA MENSAL</span><strong>'+monthly+'</strong></div><button class="btn" disabled>Em preparação</button></div>'+
    '</div><div id="premiumPaymentNotice" class="premium-access-note">As compras estão temporariamente indisponíveis. A ativação exige gestão e supervisão de um responsável adulto.</div></div>';
}
/* =========================
   NOTIFICAÇÕES
========================= */

let notificationPrefsCache=null;
async function getNotificationPreferences(){
  if(!currentUser||!supabaseClient)return {likes:true,comments:true,follows:true,messages:true,mentions:true};
  if(notificationPrefsCache)return notificationPrefsCache;
  const {data,error}=await supabaseClient.from("account_settings").select("notification_preferences").eq("user_id",currentUser.id).maybeSingle();
  if(error)throw error;
  notificationPrefsCache={likes:true,comments:true,follows:true,messages:true,mentions:true,...(data?.notification_preferences||{})};
  return notificationPrefsCache;
}
function notificationPreferenceKey(n){
  const text=String(n?.message||n?.content||n?.title||"").toLowerCase();
  const type=String(n?.type||"").toLowerCase();
  if(type==="message"||text.includes("mensag"))return "messages";
  if(type==="follow"||text.includes("segui")||text.includes("follow"))return "follows";
  if(text.includes("mencion")||text.includes("@"))return "mentions";
  if(text.includes("coment"))return "comments";
  if(text.includes("gosto")||text.includes("like")||text.includes("curti"))return "likes";
  return "general";
}
function notificationIsEnabled(n,prefs){
  return prefs[notificationPreferenceKey(n)]!==false;
}
async function carregarNotificacoes(){
  const dot=document.getElementById("notificationCount");
  if(!dot||!currentUser||!supabaseClient)return;
  try{
    const prefs=await getNotificationPreferences();
    let unread=0,offset=0,batchSize=500;
    while(true){
      const result=await supabaseClient.from("notifications")
        .select("id,message,content,title,type")
        .eq("user_id",currentUser.id)
        .eq("is_read",false)
        .range(offset,offset+batchSize-1);
      if(result.error)throw result.error;
      const batch=result.data||[];
      unread+=batch.filter(n=>notificationIsEnabled(n,prefs)).length;
      if(batch.length<batchSize)break;
      offset+=batchSize;
    }
    dot.textContent=unread>99?"99+":String(unread);
    dot.style.display=unread>0?"block":"none";
  }catch(error){
    dot.style.display="none";
  }
}

async function openNotifications(){
  if(!currentUser){
    openModal("login");
    return;
  }

  openModal("notifications");

  const list=document.getElementById("notificationsList");
  if(!list)return;

  if(!supabaseClient){
    list.textContent="Supabase não configurado.";
    return;
  }

  try{
    const [result,prefs]=await Promise.all([
      supabaseClient.from("notifications").select("*").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(100),
      getNotificationPreferences()
    ]);
    const {data,error}=result;
    if(error){
      list.innerHTML=`<div class="empty">${esc(error.message)}</div>`;
      return;
    }
    const visibleNotifications=(data||[]).filter(n=>notificationIsEnabled(n,prefs)).slice(0,30);
    if(!visibleNotifications.length){
      list.innerHTML=`<div class="notification-empty">🔔<br><strong style="display:block;color:var(--text);margin-top:7px">Estás em dia</strong><span>Não tens notificações novas.</span></div>`;
      return;
    }

    list.innerHTML=visibleNotifications.map(n=>{
      const text=n.message||n.content||n.title||"Nova atividade";
      const lower=String(text).toLowerCase();
      const icon=lower.includes("coment")?"💬":"♥";
      const unreadDot=n.is_read ? "" : '<span class="notification-unread"></span>';
      const request=n.type==="follow"&&lower.includes("pedido para seguir");
      const actions=request?'<div class="vh-follow-notification-actions"><button type="button" data-modal-follow-accept="'+esc(n.actor_id)+'" data-modal-notification="'+esc(n.id)+'">Aceitar</button><button type="button" data-modal-follow-reject="'+esc(n.actor_id)+'" data-modal-notification="'+esc(n.id)+'">Recusar</button></div>':'';
      return `
        <div class="notification-item ${n.is_read?"":"unread"}" data-modal-notification-card="${esc(n.id)}">
          <div class="notification-icon">${icon}</div>
          <div class="notification-body">
            <div class="notification-text">${esc(text)}</div>
            <small class="notification-time">${esc(formatDate(n.created_at))}</small>
            ${actions}
          </div>
          ${unreadDot}
        </div>`;
    }).join("");

    if(!list.dataset.readHandler){
      list.dataset.readHandler="1";
      list.addEventListener("click",async event=>{
        if(event.target.closest("button"))return;
        const card=event.target.closest("[data-modal-notification-card]");
        if(!card||!card.classList.contains("unread"))return;
        const id=card.dataset.modalNotificationCard;
        const {error:readError}=await supabaseClient.from("notifications").update({is_read:true}).eq("id",id).eq("user_id",currentUser.id);
        if(readError){showToast("Não foi possível marcar a notificação como lida.");return;}
        card.classList.remove("unread");
        card.querySelector(".notification-unread")?.remove();
        await carregarNotificacoes();
      });
    }
    if(!list.dataset.followActionHandler){
      list.dataset.followActionHandler="1";
      list.addEventListener("click",async event=>{
        const accept=event.target.closest("[data-modal-follow-accept]"),reject=event.target.closest("[data-modal-follow-reject]");
        if(!accept&&!reject)return;
        const button=accept||reject,actor=button.dataset.modalFollowAccept||button.dataset.modalFollowReject,noticeId=button.dataset.modalNotification;
        button.disabled=true;
        try{
          const result=accept
            ?await supabaseClient.from("follows").update({status:"accepted"}).eq("follower_id",actor).eq("following_id",currentUser.id).eq("status","pending")
            :await supabaseClient.from("follows").delete().eq("follower_id",actor).eq("following_id",currentUser.id).eq("status","pending");
          if(result.error)throw result.error;
          await supabaseClient.from("notifications").update({is_read:true}).eq("id",noticeId).eq("user_id",currentUser.id);
          list.querySelector('[data-modal-notification-card="'+CSS.escape(noticeId)+'"]')?.remove();
          showToast(accept?"Pedido aceite.":"Pedido recusado.");
          await carregarNotificacoes();
        }catch(error){button.disabled=false;showToast(error.message||"Não foi possível atualizar o pedido.");}
      });
    }

    const dot=document.getElementById("notificationCount");
    await carregarNotificacoes();
  }catch(error){
    list.innerHTML=`<div class="empty">Não foi possível carregar as notificações.</div>`;
  }
}

/* =========================
   CRIADORES
========================= */

function creatorHTML(profile){
  if(!profile){
    return `<div class="modal-head"><h2>Perfil</h2><button class="close" onclick="closeModal()">×</button></div><div class="empty">Perfil não encontrado.</div>`;
  }
  const name=profile.display_name||profile.name||profile.username||"Utilizador";
  const username=profile.username?"@"+profile.username.replace(/^@/,""):"";
  const avatar=profile.avatar_url?`<img src="${esc(profile.avatar_url)}" alt="">`:initials(name);
  const isMe=currentUser && String(profile.id)===String(currentUser.id);
  const stats=profile._stats||{likes:0,followers:0,following:0};
  return `
    <div class="modal-head"><h2>Perfil</h2><button class="close" onclick="closeModal()">×</button></div>
    <div class="creator-profile-head">
      <div class="avatar">${avatar}${vhBadgeMarkup(profile.verification_badge,true)}</div>
      <div style="min-width:0"><h3>${esc(name)}${vhBadgeMarkup(profile.verification_badge)}</h3><p>${esc(username)}</p></div>
    </div>
    <div class="creator-profile-description">${esc(profile.bio||"")}</div>
    <div class="profile-stats">
      <div class="stat"><strong>${stats.likes}</strong><span>Curtidas</span></div>
      <div class="stat"><strong>${stats.followers}</strong><span>Seguidores</span></div>
      <div class="stat"><strong>${stats.following}</strong><span>A seguir</span></div>
    </div>
    ${!isMe && currentUser ? `<div class="creator-profile-actions"><button id="followProfileBtn" class="btn primary" onclick="toggleFollowProfile(\'${esc(profile.id)}\')">${profile._isFollowing ? "A seguir" : "Seguir"}</button><button class="btn" onclick="startChatFromProfile(\'${esc(profile.id)}\')">Mensagem</button></div>` : ""}
    <button class="btn" style="width:100%;margin-top:9px" onclick="showCreatorPosts('${esc(profile.id)}')">Ver publicações</button>
  `;
}

async function getFollowState(id){
  if(!currentUser || !supabaseClient || !id || String(id)===String(currentUser.id)) return null;
  try{
    const {data,error}=await supabaseClient.from("follows")
      .select("id,status")
      .eq("follower_id",currentUser.id)
      .eq("following_id",id)
      .maybeSingle();
    if(error) throw error;
    return data?.status||null;
  }catch(e){
    console.warn("Estado de seguimento:",e.message||e);
    return null;
  }
}

async function toggleFollowProfile(id){
  if(!currentUser||!supabaseClient){openModal("login");return;}
  if(String(id)===String(currentUser.id))return;

  const btn=document.getElementById("followProfileBtn");
  if(btn)btn.disabled=true;

  try{
    const status=await getFollowState(id);
    if(status){
      const r=await supabaseClient.from("follows").delete()
        .eq("follower_id",currentUser.id).eq("following_id",id);
      if(r.error)throw r.error;
      if(btn)btn.textContent="Seguir";
      showToast("Deixaste de seguir este utilizador.");
    }else{
      const r=await supabaseClient.from("follows").insert({follower_id:currentUser.id,following_id:id});
      if(r.error)throw r.error;
      const check=await supabaseClient.from("follows").select("status")
        .eq("follower_id",currentUser.id).eq("following_id",id).maybeSingle();
      if(check.error)throw check.error;
      if(btn)btn.textContent=check.data?.status==="pending"?"Pedido enviado":"A seguir";
      showToast(check.data?.status==="pending"?"Pedido enviado.":"Agora segues este utilizador.");
    }
    await Promise.all([carregarCriadores(),carregarPessoasOnline()]);
  }catch(e){
    console.error("Follow:",e);
    showToast(e.message||"Não foi possível atualizar o seguimento.");
  }finally{
    const b=document.getElementById("followProfileBtn");
    if(b)b.disabled=false;
  }
}

async function startChatFromProfile(id){
  if(!currentUser){openModal("login");return;}
  let p=creators.find(x=>String(x.id)===String(id));
  if(!p&&supabaseClient){const {data}=await supabaseClient.from("profiles").select("id,display_name,name,username,bio,avatar_url,status_note,is_online,created_at,updated_at,verification_badge").eq("id",id).maybeSingle();p=data;}
  if(!p){showToast("Utilizador não encontrado.");return;}
  closeModal();
  selectedChatUser=p;
  showChat();
  setTimeout(()=>selectChatUser(p),50);
}

async function openCreator(id){
  if(!id){showToast("Perfil não disponível.");return;}
  if(currentUser && String(id)===String(currentUser.id)){location.href="perfil.html";return;}
  location.href="perfil.html?id="+encodeURIComponent(id);
}

function showCreatorPosts(id){
  closeModal();
  showHome(false);

  const mine=posts.filter(p=>String(p.creator_id||"")===String(id));
  const feed=document.getElementById("feed");

  feed.innerHTML=mine.length
    ? mine.map(renderPost).join("")
    : `<div class="empty">Este criador ainda não tem publicações.</div>`;
}

/* =========================
   CHAT
========================= */

let selectedChatUser=null;
let selectedChatFile=null;

let presenceTimer=null;

async function atualizarPresenca(online=true){
  if(!currentUser || !supabaseClient)return;
  try{
    const {error}=await supabaseClient.from("profiles")
      .update({
        is_online:!!online,
        last_seen:new Date().toISOString()
      })
      .eq("id",currentUser.id);
    if(error)console.warn("Presença:",error.message);
  }catch(e){console.warn("Presença:",e.message||e);}
}

function iniciarPresenca(){
  if(!currentUser || !supabaseClient)return;
  clearInterval(presenceTimer);
  atualizarPresenca(true);
  presenceTimer=setInterval(()=>atualizarPresenca(true),30000);
}

function pararPresenca(){
  clearInterval(presenceTimer);
  presenceTimer=null;
  if(currentUser && supabaseClient) atualizarPresenca(false);
}

document.addEventListener("visibilitychange",()=>{
  if(!currentUser)return;
  atualizarPresenca(document.visibilityState==="visible");
});
window.addEventListener("beforeunload",()=>{if(currentUser)atualizarPresenca(false);});

async function carregarPessoasOnline(){

  const row=document.getElementById("onlinePeople");
  if(!row || !currentUser || !supabaseClient)return;

  try{
    const {data:follows,error:followError}=await supabaseClient
      .from("follows")
      .select("following_id")
      .eq("follower_id",currentUser.id);

    if(followError){
      row.innerHTML=`<div class="chat-empty-online">Segue criadores no VibeHub para os veres aqui.</div>`;
      return;
    }

    const ids=(follows||[]).map(x=>x.following_id).filter(Boolean);
    if(!ids.length){
      row.innerHTML=`<div class="chat-empty-online">Ainda não segues ninguém.</div>`;
      return;
    }

    const {data:profiles,error:profileError}=await supabaseClient
      .from("profiles")
      .select("id,display_name,name,username,avatar_url,verification_badge,status_note,is_online")
      .in("id",ids);

    if(profileError){
      row.innerHTML=`<div class="chat-empty-online">Não foi possível carregar as pessoas que segues.</div>`;
      return;
    }

    const online=(profiles||[]).filter(p=>{
      if(typeof p.is_online === "boolean") return p.is_online;
      if(p.last_seen || p.updated_at){
        const t=new Date(p.last_seen||p.updated_at).getTime();
        return Number.isFinite(t) && (Date.now()-t)<3*60*1000;
      }
      return false;
    });

    if(!online.length){
      row.innerHTML=`<div class="chat-empty-online">Nenhuma das pessoas que segues está online.</div>`;
      return;
    }

    row.innerHTML=online.map(p=>{
      const name=p.display_name||p.name||p.username||"Utilizador";
      const avatar=p.avatar_url
        ? `<img src="${esc(p.avatar_url)}" alt="">`
        : initials(name);
      const note=p.status_note||"";
      return `
        <div class="online-person" onclick="abrirChatPorId('${esc(p.id)}')" title="${esc(name)}">
          <div class="online-avatar-wrap">
            ${note ? `<div class="online-note">${esc(note)}</div>` : ""}
            <div class="avatar">${avatar}${vhBadgeMarkup(p.verification_badge,true)}</div>
            <span class="online-dot"></span>
          </div>
          <span class="online-name">${esc(name)}${vhBadgeMarkup(p.verification_badge)}</span>
        </div>
      `;
    }).join("");
  }catch(error){
    row.innerHTML=`<div class="chat-empty-online">Não foi possível carregar as pessoas online.</div>`;
  }
}

async function abrirChatPorId(id){
  if(!supabaseClient || !id)return;
  try{
    const {data,error}=await supabaseClient
      .from("profiles")
      .select("id,display_name,name,username,avatar_url,verification_badge")
      .eq("id",id)
      .maybeSingle();
    if(error || !data){
      showToast("Não foi possível abrir esta conversa.");
      return;
    }
    selectChatUser(data);
  }catch(error){
    showToast("Não foi possível abrir esta conversa.");
  }
}

function selectChatUser(profile){
  selectedChatUser=profile;
  const selected=document.getElementById("selectedChat");
  if(selected){
    const name=profile.display_name||profile.name||profile.username||"Utilizador";
    const avatar=profile.avatar_url
      ? `<img src="${esc(profile.avatar_url)}" alt="">`
      : initials(name);
    selected.style.display="flex";
    selected.innerHTML=`<div class="avatar">${avatar}${vhBadgeMarkup(profile.verification_badge,true)}</div><strong>${esc(name)}${vhBadgeMarkup(profile.verification_badge)}</strong>`;
  }
  carregarChat();
}

async function carregarChat(){
  const box=document.getElementById("chatMessages");
  if(!box||!currentUser||!supabaseClient)return;

  if(!selectedChatUser){
    box.innerHTML=`<div class="empty">Seleciona uma pessoa online para começar a conversa.</div>`;
    return;
  }

  try{
    const {data,error}=await supabaseClient
      .from("messages")
      .select("*")
      .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${selectedChatUser.id}),and(sender_id.eq.${selectedChatUser.id},receiver_id.eq.${currentUser.id})`)
      .order("created_at",{ascending:true})
      .limit(100);

    if(error){
      box.innerHTML=`<div class="empty">Não foi possível carregar esta conversa.</div>`;
      return;
    }

    if(!data?.length){
      box.innerHTML=`<div class="empty">Ainda não há mensagens com esta pessoa.</div>`;
      return;
    }

    for(const message of data){
      if(String(message.media_url||"").startsWith("private:")){
        const path=message.media_url.slice(8);
        const signed=await supabaseClient.storage.from("private-messages").createSignedUrl(path,3600);
        message.media_url=signed.data?.signedUrl||null;
      }
    }

    box.innerHTML=data.map(m=>{
      const marker=String(m.content||"").match(/^__VIBEHUB_POST__(.+)$/);
      let sharedPost=marker ? posts.find(p=>String(p.id)===String(marker[1])) : null;

      /* Compatibilidade com partilhas antigas que usavam 📌 título. */
      if(!sharedPost && m.media_url && String(m.content||"").startsWith("📌")){
        sharedPost=posts.find(p=>String(p.media_url||"")===String(m.media_url||""));
      }

      if(sharedPost){
        return `<div class="message ${String(m.sender_id)===String(currentUser.id)?"me":""} shared-post-message" onclick="goToOriginalPost('${esc(sharedPost.id)}')">${renderPost(sharedPost)}</div>`;
      }

      const rawContent=String(m.content||"");
      /* Se já existe media_url, nunca mostramos URLs como texto. */
      // Marcadores internos de anexos nunca devem aparecer como texto da conversa.
      const isMediaMarker=/^__VIBEHUB_MEDIA__(image|video)$/.test(rawContent.trim());
      let text=isMediaMarker ? "" : rawContent
        .replace(/^\s*📎\s*$/,"" )
        .trim();

      const media=m.media_url ? `
        <div style="margin-top:${text?"8px":"0"}">
          ${m.media_type==="video"
            ? `<video src="${esc(m.media_url)}" controls style="max-width:220px;border-radius:10px;display:block"></video>`
            : `<img src="${esc(m.media_url)}" alt="Foto" style="max-width:220px;border-radius:10px;display:block">`}
        </div>` : "";

      return `<div class="message ${String(m.sender_id)===String(currentUser.id)?"me":""} chat-rich-message">${linkifyPostText(text)}${media}</div>`;
    }).join("");
    box.scrollTop=box.scrollHeight;
  }catch(error){
    box.innerHTML=`<div class="empty">Não foi possível carregar a conversa.</div>`;
  }
}

function toggleChatMediaMenu(event){
  event?.stopPropagation();
  document.getElementById("chatMediaMenu")?.classList.toggle("show");
}
function closeChatMediaMenu(){
  document.getElementById("chatMediaMenu")?.classList.remove("show");
}
function chooseChatGallery(){
  closeChatMediaMenu();
  document.getElementById("chatGalleryInput")?.click();
}
let chatCameraStream=null;
let chatCameraFacing="environment";

function chooseChatCamera(){
  closeChatMediaMenu();

  // Abre diretamente a câmara nativa do telemóvel.
  // É mais compatível com Android/Chrome e funciona mesmo quando o site
  // está a ser aberto a partir de um ficheiro/content://.
  const input=document.getElementById("chatCameraInput");
  if(input){
    input.value="";
    input.click();
  }
}

function stopChatCamera(){
  if(chatCameraStream){
    chatCameraStream.getTracks().forEach(t=>t.stop());
    chatCameraStream=null;
  }
}

function closeCamera(){
  const modal=document.getElementById("cameraModal");
  if(modal) modal.style.display="none";
  stopChatCamera();
}

async function switchCamera(){
  chatCameraFacing=chatCameraFacing==="environment"?"user":"environment";
  const video=document.getElementById("chatCameraPreview");
  try{
    stopChatCamera();
    chatCameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:chatCameraFacing}},audio:false});
    video.srcObject=chatCameraStream;
  }catch(err){
    const msg=document.getElementById("cameraMsg");
    if(msg) msg.textContent="Não foi possível trocar a câmara.";
  }
}

function takeChatPhoto(){
  const video=document.getElementById("chatCameraPreview");
  const canvas=document.getElementById("chatCameraCanvas");
  if(!video || !canvas || !video.videoWidth){return;}
  canvas.width=video.videoWidth;
  canvas.height=video.videoHeight;
  canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
  canvas.toBlob(blob=>{
    if(!blob)return;
    selectedChatFile=new File([blob],`vibehub-${Date.now()}.jpg`,{type:"image/jpeg"});
    const label=document.getElementById("chatSelectedFile");
    if(label){label.textContent=`📎 ${selectedChatFile.name}`;label.style.display="block";}
    closeCamera();
  },"image/jpeg",0.92);
}


function selectChatMedia(input){
  const file=input?.files?.[0]||null;
  if(file&&file.size>500*1024*1024){
    showToast("O ficheiro deve ter no máximo 500 MB.");
    input.value="";
    selectedChatFile=null;
    return;
  }
  selectedChatFile=file;
  const label=document.getElementById("chatSelectedFile");
  if(label){
    label.textContent=file ? `📎 ${file.name}` : "";
    label.style.display=file ? "block" : "none";
  }
  closeChatMediaMenu();
}

document.addEventListener("click",(event)=>{
  const wrap=document.querySelector(".chat-media-wrap");
  if(wrap && !wrap.contains(event.target)) closeChatMediaMenu();
});

async function sendChat(event){
  event.preventDefault();

  if(!currentUser){
    openModal("login");
    return;
  }
  if(!selectedChatUser){
    showToast("Seleciona primeiro uma pessoa.");
    return;
  }

  const input=document.getElementById("chatInput");
  const content=(input?.value||"").trim();
  if(!content && !selectedChatFile)return;

  try{
    let media_url=null;
    let media_type=null;

    if(selectedChatFile){
      if(selectedChatFile.size>500*1024*1024){showToast("O ficheiro deve ter no máximo 500 MB.");return;}
      const safeName=selectedChatFile.name.replace(/[^a-zA-Z0-9._-]/g,"_");
      const path=`${currentUser.id}/${selectedChatUser.id}/chat-${Date.now()}-${safeName}`;
      const {error:uploadError}=await supabaseClient.storage
        .from("private-messages")
        .upload(path,selectedChatFile,{cacheControl:"3600",upsert:false,contentType:selectedChatFile.type});
      if(uploadError){showToast("Não foi possível guardar o anexo privado. Confirma a migração de segurança.");return;}
      media_url="private:"+path;
      media_type=selectedChatFile.type.startsWith("video/")?"video":"image";
    }

    // A coluna messages.content é NOT NULL.
    // Quando é enviada apenas uma foto/vídeo, guardamos um marcador interno
    // em vez de null. Esse marcador não será mostrado ao utilizador.
    const storedContent = content || (media_type === "video"
      ? "__VIBEHUB_MEDIA__video"
      : "__VIBEHUB_MEDIA__image");

    let payload={
      sender_id:currentUser.id,
      receiver_id:selectedChatUser.id,
      content:storedContent
    };
    if(media_url){
      payload.media_url=media_url;
      payload.media_type=media_type;
    }

    let result=await supabaseClient.from("messages").insert(payload);

    if(result.error){
      showToast(result.error.message);
      return;
    }

    if(input)input.value="";
    selectedChatFile=null;
    const label=document.getElementById("chatSelectedFile");
    if(label){label.textContent="";label.style.display="none";}
    const g=document.getElementById("chatGalleryInput"); if(g)g.value="";
    const c=document.getElementById("chatCameraInput"); if(c)c.value="";
    await carregarChat();
  }catch(error){
    showToast(error.message||"Não foi possível enviar a mensagem.");
  }
}

/* =========================
   UTILITÁRIOS
========================= */

window.addEventListener("error",(event)=>{
  console.error("VibeHub JS:",event.error || event.message);
});

window.addEventListener("unhandledrejection",(event)=>{
  console.error("VibeHub Promise:",event.reason);
});


// Segurança e recuperação de conta
function toggleAuthPassword(id,button){
  const input=document.getElementById(id);if(!input)return;
  input.type=input.type==="password"?"text":"password";
  button.textContent=input.type==="password"?"Mostrar":"Ocultar";
}
function passwordScore(value){
  let score=0;if(value.length>=8)score++;if(value.length>=12)score++;
  if(/[a-z]/.test(value)&&/[A-Z]/.test(value))score++;
  if(/\d/.test(value))score++;if(/[^A-Za-z0-9]/.test(value))score++;
  return score;
}
function passwordStrongEnough(value){return value.length>=12&&/[a-z]/.test(value)&&/[A-Z]/.test(value)&&/\d/.test(value)&&/[^A-Za-z0-9]/.test(value);}
function updateSignupPasswordStrength(value){
  const score=passwordScore(value),bar=document.getElementById("signupStrengthBar"),label=document.getElementById("signupStrengthText");
  if(!bar||!label)return;
  bar.style.width=(score*20)+"%";
  label.textContent=!value?"Usa pelo menos 8 caracteres.":score<=2?"Palavra-passe fraca":score<=3?"Palavra-passe razoável":"Palavra-passe forte";
  bar.dataset.score=String(score);
}
function openForgotPassword(){
  const card=document.getElementById("modalCard"),modal=document.getElementById("modal");
  card.innerHTML=`<div class="modal-head"><h2>Recuperar palavra-passe</h2><button class="close" onclick="closeModal()">×</button></div><form onsubmit="sendPasswordRecovery(event)"><div class="form-group"><label>Email da tua conta</label><input id="recoveryEmail" type="email" required autocomplete="email"></div><div class="form-group"><label>Verificação de segurança</label><div id="recoveryCaptcha" style="min-height:65px;display:flex;align-items:center;justify-content:center;overflow:hidden"></div></div><div id="recoveryMsg" class="msg"></div><div class="form-actions"><button class="btn ghost" type="button" onclick="openModal('login')">Voltar</button><button class="btn primary" type="submit">Enviar link</button></div></form>`;
  modal.classList.add("show");
  mountAuthCaptcha("recoveryCaptcha");
}
let recoveryRequestInProgress=false;
async function sendPasswordRecovery(event){
  event.preventDefault();
  if(recoveryRequestInProgress)return;
  const msg=document.getElementById("recoveryMsg"),email=document.getElementById("recoveryEmail")?.value.trim();
  const form=event.currentTarget,button=event.submitter||form.querySelector('button[type="submit"]');
  if(!supabaseClient||!msg||!email)return;
  const captchaToken=getAuthCaptchaToken(msg);
  if(!captchaToken)return;
  recoveryRequestInProgress=true;
  if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent="A enviar…";}
  msg.textContent="A enviar…";
  msg.className="msg";
  try{
    const {error}=await supabaseClient.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+(window.location.pathname.startsWith("/vibehub/")?"/vibehub/":"/")+"redefinir-palavra-passe.html",captchaToken});
    if(error)throw error;
    msg.textContent="Se existir uma conta associada, receberás um email com as instruções.";
    msg.className="msg success";
  }catch(error){
    console.error("Recuperação de palavra-passe:",error);
    msg.textContent="Não foi possível enviar o email. Tenta novamente mais tarde.";
    msg.className="msg error";
  }finally{
    recoveryRequestInProgress=false;
    resetAuthCaptcha();
    if(button?.isConnected){button.disabled=false;button.textContent=button.dataset.originalText||"Enviar link";delete button.dataset.originalText;}
  }
}
async function loginWithGoogle(){
  if(!supabaseClient||loginAttemptInProgress)return;
  loginAttemptInProgress=true;
  try{
    const redirectBase=window.location.origin+(window.location.pathname.startsWith("/vibehub/")?"/vibehub/":"/");
    const {error}=await supabaseClient.auth.signInWithOAuth({provider:"google",options:{redirectTo:redirectBase}});
    if(error){
      loginAttemptInProgress=false;
      console.error("Login Google:",error);
      const message=String(error.message||"");
      showToast(/provider.*not.*enabled|unsupported provider/i.test(message)
        ?"Login Google indisponível: é necessário ativar o fornecedor Google nas definições de Auth do Supabase."
        :"Não foi possível iniciar o login Google. Confirma a configuração OAuth no Supabase.");
    }
  }catch(error){
    loginAttemptInProgress=false;
    console.error("Login Google:",error);
    showToast("Não foi possível iniciar o login Google. Tenta novamente.");
  }
}

async function verifyLoginMfa(event){
 event.preventDefault();if(!pendingLoginMfa)return;
 const msg=document.getElementById("loginMfaMsg");msg.textContent="A verificar…";
 const r=await supabaseClient.auth.mfa.verify({factorId:pendingLoginMfa.factorId,challengeId:pendingLoginMfa.challengeId,code:document.getElementById("loginMfaCode").value.trim()});
 if(r.error){msg.textContent="Código incorreto ou expirado. Tenta novamente.";return;}
 const user=pendingLoginMfa.user;pendingLoginMfa=null;loginAttemptInProgress=false;await completeLogin(user);
}
async function completeLogin(user){
 loginAttemptInProgress=false;
 // Limpa os canais e dados da conta anterior antes de trocar de utilizador.
 removeRealtimeChannels();
 pararPresenca();
 posts=[];
 stories=[];
 creators=[];
 currentProfile=null;
 currentUser=user;
 try{await supabaseClient.rpc("vh_log_security_event",{p_event_type:"login"});}catch(e){}
 await carregarPerfil(currentUser);
 await migrateOwnPrivateMedia();
 rememberAccountEmail(user?.email);
 mostrarUtilizador(currentUser);
 iniciarPresenca();
 closeModal();
 await Promise.all([carregarPosts(),carregarCriadores(),carregarStories()]);
 setupFeedRealtime();
 setupMessagesRealtime();
 render();
 showToast("Conta alterada com sucesso!");
}

function showLoginMfaPrompt(factorId,challengeId,user){
 pendingLoginMfa={factorId,challengeId,user};loginAttemptInProgress=true;
 const modal=document.getElementById("modal"),card=document.getElementById("modalCard");
 if(!modal||!card)return;
 card.innerHTML=`<div class="modal-head"><h2>Verificação de segurança</h2></div><form onsubmit="verifyLoginMfa(event)"><p>Introduz o código de seis dígitos da tua aplicação autenticadora.</p><div class="form-group"><label>Código de verificação</label><input id="loginMfaCode" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></div><div id="loginMfaMsg" class="msg"></div><button class="btn primary" type="submit">Verificar e entrar</button></form>`;
 modal.classList.add("show");
}
async function requireMfaForSession(session){
 try{
  const [aal,factors]=await Promise.all([supabaseClient.auth.mfa.getAuthenticatorAssuranceLevel(),supabaseClient.auth.mfa.listFactors()]);
  const factor=(factors.data?.totp||[]).find(x=>x.status==="verified");
  if(!factor||aal.data?.currentLevel==="aal2")return false;
  const challenge=await supabaseClient.auth.mfa.challenge({factorId:factor.id});
  if(challenge.error)throw challenge.error;
  showLoginMfaPrompt(factor.id,challenge.data.id,session.user);
  return true;
 }catch(e){
  console.warn("Verificação MFA:",e.message);loginAttemptInProgress=true;
  const modal=document.getElementById("modal"),card=document.getElementById("modalCard");
  if(modal&&card){card.innerHTML='<div class="modal-head"><h2>Verificação necessária</h2></div><p>Não foi possível validar a autenticação de dois fatores. Atualiza a página e tenta novamente.</p><button class="btn primary" onclick="location.reload()">Tentar novamente</button>';modal.classList.add("show");}
  return true;
 }
}


/* ============================================================
   STORIES — duração configurada de 30 dias
   ============================================================ */
async function carregarStories(){
  const bar=document.getElementById("storiesBar");
  if(!supabaseClient||!currentUser){
    stories=[];
    if(bar)bar.innerHTML="";
    return;
  }
  try{
    const {data,error}=await supabaseClient
      .from("stories")
      .select("id,user_id,media_url,media_type,caption,created_at,expires_at")
      .gt("expires_at",new Date().toISOString())
      .order("created_at",{ascending:false});
    if(error)throw error;
    let rows=data||[];
    const [muted,blocked,blockedMe]=await Promise.all([
      supabaseClient.from("user_mutes").select("muted_id").eq("muter_id",currentUser.id),
      supabaseClient.from("user_blocks").select("blocked_id").eq("blocker_id",currentUser.id),
      supabaseClient.from("user_blocks").select("blocker_id").eq("blocked_id",currentUser.id)
    ]);
    if(muted.error)throw muted.error;
    if(blocked.error)throw blocked.error;
    if(blockedMe.error)throw blockedMe.error;
    const hiddenIds=new Set([
      ...(muted.data||[]).map(x=>String(x.muted_id)),
      ...(blocked.data||[]).map(x=>String(x.blocked_id)),
      ...(blockedMe.data||[]).map(x=>String(x.blocker_id))
    ]);
    rows=rows.filter(x=>!hiddenIds.has(String(x.user_id)));
    const ids=[...new Set(rows.map(x=>x.user_id).filter(Boolean))];
    let profiles=[];
    if(ids.length){
      const result=await supabaseClient
        .from("profiles")
        .select("id,display_name,name,username,avatar_url,verification_badge")
        .in("id",ids);
      if(result.error)throw result.error;
      profiles=result.data||[];
    }
    const byId=new Map(profiles.map(p=>[String(p.id),p]));
    const storyIds=rows.map(story=>story.id).filter(Boolean);
    let storyLikes=[];
    if(storyIds.length){
      const likesResult=await supabaseClient.from("story_likes").select("story_id,user_id").in("story_id",storyIds);
      if(likesResult.error)throw likesResult.error;
      storyLikes=likesResult.data||[];
    }
    const likeStats=new Map();
    storyLikes.forEach(like=>{
      const key=String(like.story_id);
      const stat=likeStats.get(key)||{count:0,likedByMe:false};
      stat.count++;
      if(String(like.user_id)===String(currentUser.id))stat.likedByMe=true;
      likeStats.set(key,stat);
    });
    stories=await Promise.all(rows.map(async story=>{
      const profile=byId.get(String(story.user_id))||{};
      const stats=likeStats.get(String(story.id))||{count:0,likedByMe:false};
      let mediaUrl=story.media_url;
      if(String(mediaUrl||"").startsWith("private:")){
        const signed=await supabaseClient.storage.from("private-media").createSignedUrl(String(mediaUrl).slice(8),300);
        mediaUrl=!signed.error?signed.data?.signedUrl||null:null;
      }
      return {
        ...story,media_url:mediaUrl,
        creatorName:profile.display_name||profile.name||profile.username||"Utilizador",
        username:profile.username||"",avatar_url:profile.avatar_url||"",
        verification_badge:profile.verification_badge||"none",
        likeCount:stats.count,likedByMe:stats.likedByMe
      };
    }));
    renderStories();
  }catch(error){
    console.error("Stories:",error);
    if(bar)bar.innerHTML='<div class="stories-empty">Não foi possível carregar os Stories.</div>';
  }
}

function renderStories(){
  const bar=document.getElementById("storiesBar");
  if(!bar||!currentUser)return;
  const groups=new Map();
  stories.forEach(story=>{const key=String(story.user_id);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(story);});
  const viewed=readVhSet(VH_VIEWED_STORIES_KEY());
  const ownProfile=currentProfile||{};
  const ownName=ownProfile.display_name||ownProfile.name||ownProfile.username||"O teu story";
  const ownAvatar=ownProfile.avatar_url?'<img src="'+esc(ownProfile.avatar_url)+'" alt="">':esc(initials(ownName));
  const ownButton='<button class="story-item story-add" type="button" onclick="openCreateStory()" aria-label="Adicionar Story"><span class="story-ring"><span class="story-avatar">'+ownAvatar+vhBadgeMarkup(ownProfile.verification_badge,true)+'</span><span class="story-plus">+</span></span><span class="story-name">O teu story'+vhBadgeMarkup(ownProfile.verification_badge)+'</span></button>';
  const people=[...groups.entries()].filter(([id])=>id!==String(currentUser.id)).map(([id,items])=>({id,items,first:items[0]}));
  const ownStories=groups.get(String(currentUser.id));
  const ownUnseen=(ownStories||[]).some(item=>!viewed.has(String(item.id)));
  const ownView=ownStories?.length?'<button class="story-item" type="button" onclick="openStoryViewer(\''+esc(currentUser.id)+'\')"><span class="story-ring '+(ownUnseen?'':'story-seen')+'"><span class="story-avatar">'+ownAvatar+'</span></span><span class="story-name">Tu</span></button>':"";
  bar.innerHTML=ownButton+ownView+people.map(group=>{
    const item=group.first;
    const unseen=group.items.some(story=>!viewed.has(String(story.id)));
    const avatar=item.avatar_url?'<img src="'+esc(item.avatar_url)+'" alt="">':esc(initials(item.creatorName));
    return '<button class="story-item" type="button" onclick="openStoryViewer(\''+esc(group.id)+'\')"><span class="story-ring '+(unseen?'':'story-seen')+'"><span class="story-avatar">'+avatar+'</span></span><span class="story-name">'+esc(item.creatorName)+vhBadgeMarkup(item.verification_badge)+'</span></button>';
  }).join("");
}
function openCreateStory(){
  if(!currentUser){openModal("login");return;}
  openModal("storyCreate");
}

function storyCreateHTML(){
  return '<div class="modal-head"><h2>Novo Story</h2><button class="close" type="button" onclick="closeModal()">×</button></div>'+
    '<form onsubmit="createStory(event)">'+
      '<div class="form-group"><label>Foto ou vídeo</label>'+
        '<label class="media-picker" for="storyMediaFile">Escolher da galeria</label>'+
        '<input id="storyMediaFile" type="file" accept="image/*,video/*" hidden onchange="previewStoryFile(this)">'+
        '<div id="storyFileName" class="media-name">Nenhum ficheiro selecionado</div>'+
        '<div id="storyPreview" class="story-preview"></div></div>'+
      '<div class="form-group"><label>Legenda (opcional)</label><input id="storyCaption" maxlength="250" placeholder="Escreve uma legenda..."></div>'+
      '<div id="storyMsg" class="msg"></div>'+
      '<div class="form-actions"><button class="btn ghost" type="button" onclick="closeModal()">Cancelar</button><button class="btn primary" type="submit">Publicar Story</button></div>'+
    '</form>';
}

function previewStoryFile(input){
  const file=input.files?.[0];
  const name=document.getElementById("storyFileName");
  const preview=document.getElementById("storyPreview");
  if(name)name.textContent=file?file.name:"Nenhum ficheiro selecionado";
  if(!preview)return;
  if(!file){if(storyPreviewObjectUrl){URL.revokeObjectURL(storyPreviewObjectUrl);storyPreviewObjectUrl=null;}preview.innerHTML="";return;}
  if(storyPreviewObjectUrl)URL.revokeObjectURL(storyPreviewObjectUrl);
  storyPreviewObjectUrl=URL.createObjectURL(file);
  preview.innerHTML=file.type.startsWith("video/")
    ? '<video src="'+storyPreviewObjectUrl+'" controls muted playsinline></video>'
    : '<img src="'+storyPreviewObjectUrl+'" alt="Pré-visualização do Story">';
}

async function createStory(event){
  event.preventDefault();
  const form=event.currentTarget;if(form.dataset.submitting==="true")return;
  const msg=document.getElementById("storyMsg");
  const file=document.getElementById("storyMediaFile")?.files?.[0];
  const caption=document.getElementById("storyCaption")?.value.trim()||"";
  if(!currentUser||!supabaseClient){if(msg){msg.textContent="Entra na tua conta primeiro.";msg.className="msg error";}return;}
  if(!file){if(msg){msg.textContent="Escolhe uma foto ou vídeo.";msg.className="msg error";}return;}
  const allowedTypes=["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","video/quicktime"];
  if(!allowedTypes.includes(file.type)){
    if(msg){msg.textContent="Formato não suportado. Usa JPG, PNG, WEBP, GIF, MP4, MOV ou WEBM.";msg.className="msg error";}return;
  }
  if(file.size>50*1024*1024){
    if(msg){msg.textContent="O ficheiro deve ter no máximo 50 MB.";msg.className="msg error";}return;
  }
  form.dataset.submitting="true";
  const submit=form.querySelector("button[type='submit']");
  const originalLabel=submit?.textContent||"Publicar Story";
  if(submit){submit.disabled=true;submit.textContent="A publicar…";}
  if(msg){msg.textContent="A carregar Story...";msg.className="msg";}
  let uploadedPath=null,storyBucket="media";
  try{
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-80)||"story";
    const path=currentUser.id+"/stories/"+Date.now()+"-"+safeName;
    uploadedPath=path;
    const privacy=await supabaseClient.from("account_settings").select("is_private").eq("user_id",currentUser.id).maybeSingle();
    if(privacy.error)throw privacy.error;
    const privateStory=!!privacy.data?.is_private;
    storyBucket=privateStory?"private-media":"media";
    const {error:uploadError}=await supabaseClient.storage.from(storyBucket).upload(path,file,{
      cacheControl:"3600",upsert:false,contentType:file.type
    });
    if(uploadError)throw uploadError;
    const {data:publicData}=privateStory?{data:null}:supabaseClient.storage.from("media").getPublicUrl(path);
    const storyUrl=privateStory?"private:"+path:publicData?.publicUrl;
    if(!storyUrl)throw new Error("Não foi possível obter o endereço da mídia.");
    const storyLifetimeMs=30*24*60*60*1000;
    const expiresAt=new Date(Date.now()+storyLifetimeMs).toISOString();
    const {error:insertError}=await supabaseClient.from("stories").insert({
      user_id:currentUser.id,
      media_url:storyUrl,
      media_type:file.type.startsWith("video/")?"video":"image",
      caption,
      expires_at:expiresAt
    });
    if(insertError)throw insertError;
    closeModal();
    await carregarStories();
    showToast("Story publicado!");
  }catch(error){
    console.error("Publicar Story:",error);
    if(uploadedPath){try{await supabaseClient.storage.from(storyBucket||"media").remove([uploadedPath]);}catch(cleanupError){console.warn("Limpeza da mídia Story:",cleanupError);}}
    if(msg){msg.textContent=error.message||"Não foi possível publicar o Story.";msg.className="msg error";}
    form.dataset.submitting="false";
    if(submit){submit.disabled=false;submit.textContent=originalLabel;}
  }
}

function getStoryGroup(userId){
  return stories
    .filter(story=>String(story.user_id)===String(userId))
    .sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
}

function openStoryViewer(userId){
  const group=getStoryGroup(userId);
  if(!group.length)return;
  openModal("storyViewer",{userId:String(userId),index:0});
}

function getStoryGroups(){
  const groups=new Map();
  stories.forEach(story=>{
    const id=String(story.user_id);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(story);
  });
  return [...groups.entries()].map(([id,items])=>({id,items:items.sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0))}));
}

function storyViewerHTML(data){
  const group=getStoryGroup(data?.userId);
  const index=Math.max(0,Math.min(Number(data?.index)||0,group.length-1));
  const story=group[index];
  if(!story)return '<div class="empty">Este Story já não está disponível.</div>';
  markVhSeen(VH_VIEWED_STORIES_KEY(),story.id);
  renderStories();
  const avatar=story.avatar_url
    ? '<img src="'+esc(story.avatar_url)+'" alt="">'
    : esc(initials(story.creatorName));
  const media=!story.media_url
    ? '<div class="story-media-unavailable" role="status">Não foi possível carregar este conteúdo.</div>'
    : story.media_type==="video"
      ? '<video src="'+esc(story.media_url)+'" autoplay muted playsinline></video>'
      : '<img src="'+esc(story.media_url)+'" alt="Story de '+esc(story.creatorName)+'">';
  const progress=group.map((item,i)=>'<span class="story-progress-track"><i class="'+(i===index?'story-progress-current':'')+'" style="width:'+(i<index?'100%':'0%')+'"></i></span>').join('');
  const heart=story.likedByMe?'♥':'♡';
  const isOwnStory=!!currentUser&&String(story.user_id)===String(currentUser.id);
  return '<div class="story-viewer" data-story-user="'+esc(story.user_id)+'">'+
    '<div class="story-progress">'+progress+'</div>'+
    '<div class="story-viewer-head"><a class="story-viewer-user" href="perfil.html?id='+encodeURIComponent(story.user_id)+'"><span class="story-viewer-avatar">'+avatar+'</span><span><strong>'+esc(story.creatorName)+'</strong><small>@'+esc(String(story.username||'').replace(/^@/,''))+'</small></span></a>'+
    '<span style="display:flex;align-items:center;gap:8px">'+(isOwnStory?'<button class="story-delete-button" type="button" onclick="deleteOwnStory(\''+esc(story.id)+'\')" style="border:1px solid rgba(255,255,255,.35);border-radius:18px;padding:7px 11px;background:rgba(190,35,65,.82);color:#fff;font-size:12px;font-weight:700">Apagar</button>':'')+
    '<button class="close" type="button" onclick="closeModal()" aria-label="Fechar">×</button></span></div>'+
    '<div class="story-viewer-media">'+media+'</div>'+
    '<button class="story-like-button'+(story.likedByMe?' is-liked':'')+'" type="button" onclick="toggleStoryLike(\''+esc(story.id)+'\',this)" aria-pressed="'+String(!!story.likedByMe)+'" aria-label="'+(story.likedByMe?'Retirar gosto':'Gostar do Story')+'"><span class="story-like-heart">'+heart+'</span><span class="story-like-count">'+Number(story.likeCount||0)+'</span></button>'+
    (story.caption?'<p class="story-viewer-caption">'+esc(story.caption)+'</p>':'')+
    '<span class="story-viewer-count">'+(index+1)+' / '+group.length+'</span></div>';
}


function stopStoryPlayback(){
  if(storyAdvanceTimer){clearTimeout(storyAdvanceTimer);storyAdvanceTimer=null;}
}
function startStoryPlayback(card,data){
  stopStoryPlayback();
  const group=getStoryGroup(data?.userId);
  const index=Math.max(0,Math.min(Number(data?.index)||0,group.length-1));
  if(!group[index])return;
  const fill=card.querySelector(".story-progress-current");
  const video=card.querySelector(".story-viewer-media video");
  const advance=()=>{if(currentModal.type==="storyViewer")stepStory(1);};
  if(video){
    const setDuration=()=>{
      const duration=Number(video.duration);
      if(!Number.isFinite(duration)||duration<=0)return;
      if(fill){fill.style.animationDuration=duration+"s";fill.style.animationName="vhStoryFill";}
      stopStoryPlayback();
      storyAdvanceTimer=setTimeout(advance,duration*1000);
    };
    video.addEventListener("loadedmetadata",setDuration,{once:true});
    video.addEventListener("ended",advance,{once:true});
    if(video.readyState>=1)setDuration();
    else storyAdvanceTimer=setTimeout(advance,30000);
  }else{
    if(fill){fill.style.animationDuration="6s";fill.style.animationName="vhStoryFill";}
    storyAdvanceTimer=setTimeout(advance,6000);
  }
}
function setupStoryViewerGestures(card){
  const media=card?.querySelector('.story-viewer-media');
  if(!media)return;
  let start=null;
  media.addEventListener('pointerdown',event=>{
    if(event.button!==undefined&&event.button!==0)return;
    start={x:event.clientX,y:event.clientY};
    try{media.setPointerCapture(event.pointerId);}catch(e){}
  });
  media.addEventListener('pointerup',event=>{
    if(!start)return;
    const dx=event.clientX-start.x,dy=event.clientY-start.y;
    const rect=media.getBoundingClientRect();
    start=null;
    if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.15){
      event.preventDefault();
      stepStoryPerson(dx<0?1:-1);
      return;
    }
    if(Math.abs(dy)>35)return;
    event.preventDefault();
    stepStory(event.clientX>=rect.left+rect.width/2?1:-1);
  });
  media.addEventListener('pointercancel',()=>{start=null;});
}

async function toggleStoryLike(storyId,button){
  if(!currentUser||!supabaseClient){openModal("login");return;}
  const key=String(storyId);
  const story=stories.find(item=>String(item.id)===key);
  if(!story||button?.disabled||likingStoryIds.has(key))return;
  likingStoryIds.add(key);
  if(button)button.disabled=true;
  try{
    if(story.likedByMe){
      const {error}=await supabaseClient.from("story_likes").delete()
        .eq("story_id",storyId).eq("user_id",currentUser.id);
      if(error)throw error;
      story.likedByMe=false;
      story.likeCount=Math.max(0,Number(story.likeCount||0)-1);
    }else{
      const {error}=await supabaseClient.from("story_likes").insert({story_id:storyId,user_id:currentUser.id});
      if(error)throw error;
      story.likedByMe=true;
      story.likeCount=Number(story.likeCount||0)+1;
    }
    const data={...currentModal.data};
    openModal("storyViewer",data);
  }catch(error){
    console.error("Story like:",error);
    showToast("Não foi possível gostar deste Story.");
    if(button)button.disabled=false;
  }finally{
    likingStoryIds.delete(key);
  }
}

async function deleteOwnStory(storyId){
  if(!currentUser||!supabaseClient)return;
  const story=stories.find(item=>String(item.id)===String(storyId));
  if(!story||String(story.user_id)!==String(currentUser.id)||deletingStoryIds.has(String(storyId)))return;
  if(!window.confirm("Queres mesmo apagar este Story? Esta ação não pode ser desfeita."))return;
  deletingStoryIds.add(String(storyId));
  try{
    const {error}=await supabaseClient.from("stories").delete()
      .eq("id",storyId).eq("user_id",currentUser.id);
    if(error)throw error;
    stories=stories.filter(item=>String(item.id)!==String(storyId));
    const mediaUrl=String(story.media_url||"");
    let mediaCleanupFailed=false;
    try{
      let cleanupResult=null;
      if(mediaUrl.startsWith("private:")){
        cleanupResult=await supabaseClient.storage.from("private-media").remove([mediaUrl.slice(8)]);
      }else{
        const parsed=new URL(mediaUrl),marker="/object/public/media/",position=parsed.pathname.indexOf(marker);
        if(position>=0){const storagePath=decodeURIComponent(parsed.pathname.slice(position+marker.length));if(storagePath)cleanupResult=await supabaseClient.storage.from("media").remove([storagePath]);}
      }
      if(cleanupResult?.error)throw cleanupResult.error;
    }catch(storageError){
      mediaCleanupFailed=true;
      console.warn("Não foi possível remover o ficheiro do Story:",storageError);
    }
    const group=getStoryGroup(story.user_id);
    if(!group.length){
      closeModal();
    }else{
      const previousIndex=Number(currentModal.data?.index)||0;
      openModal("storyViewer",{userId:String(currentUser.id),index:Math.min(previousIndex,group.length-1)});
    }
    renderStories();
    showToast(mediaCleanupFailed
      ?"Story apagado, mas não foi possível remover o ficheiro do armazenamento."
      :"Story apagado.");
  }catch(error){
    console.error("Apagar Story:",error);
    showToast("Não foi possível apagar o Story. Verifica a ligação e tenta novamente.");
  }finally{
    deletingStoryIds.delete(String(storyId));
  }
}

function stepStory(direction){
  if(currentModal.type!=="storyViewer")return;
  const userId=currentModal.data?.userId;
  const group=getStoryGroup(userId);
  const next=Number(currentModal.data?.index||0)+direction;
  if(next<0){stepStoryPerson(-1);return;}
  if(next>=group.length){stepStoryPerson(1);return;}
  openModal("storyViewer",{userId:String(userId),index:next});
}

function stepStoryPerson(direction){
  if(currentModal.type!=="storyViewer")return;
  const groups=getStoryGroups();
  const currentId=String(currentModal.data?.userId||'');
  const index=groups.findIndex(group=>group.id===currentId);
  const next=groups[index+direction];
  if(!next){closeModal();return;}
  openModal("storyViewer",{userId:next.id,index:0});
}

/* Stories agrupadas e expiração personalizada + feed media cleanup 2026-12-11 */
