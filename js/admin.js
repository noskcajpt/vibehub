(()=>{
"use strict";
const db=window.vibeSupabase;
const $=id=>document.getElementById(id);
let role="user";
let postsCache=[];
let commentsByPost=new Map();
let profilesById=new Map();
let profileSearchTimer=null;
let postSearchTimer=null;
let staffStatsTimer=null;
let staffStatsChannel=null;
let badgeTarget=null,badgeChoice=null;

function badgeMarkup(value){
 const badge=value==="blue"||value==="purple"?value:"";
 return badge?'<span class="vh-verification-badge vh-badge-'+badge+'" title="'+(badge==="blue"?"Conta verificada":"Conta com distinção especial")+'" aria-label="'+(badge==="blue"?"Conta verificada":"Conta com distinção especial")+'">✓</span>':"";
}
const esc=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const shortId=value=>String(value||"").slice(0,8);
function withTimeout(promise,ms,message){return Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(message)),ms))]);}
function profileLabel(id){const p=profilesById.get(id);return p?.display_name||p?.name||(p?.username?"@"+p.username:"Utilizador "+shortId(id));}
function profileLine(id){const p=profilesById.get(id);return p?.username?"@"+p.username:"ID "+shortId(id);}
function dateLabel(value){return value?new Date(value).toLocaleString("pt-PT"):"";}
function flashLocated(node){if(!node)return;node.scrollIntoView({behavior:"smooth",block:"center"});node.classList.remove("staff-flash");void node.offsetWidth;node.classList.add("staff-flash");setTimeout(()=>node.classList.remove("staff-flash"),3000);}
function postMarkup(post){
 const comments=commentsByPost.get(post.id)||[];
 return '<article class="staff-post" data-post-id="'+esc(post.id)+'"><div class="staff-post-head"><div class="staff-meta"><strong>'+esc(post.title||post.description||"Publicação sem título")+'</strong><small>Por '+esc(profileLabel(post.creator_id))+badgeMarkup(profilesById.get(post.creator_id)?.verification_badge)+' · '+esc(dateLabel(post.created_at))+'</small>'+(post.description&&post.title?'<p>'+esc(post.description)+'</p>':"")+'</div><div class="staff-actions"><button class="btn danger" data-action="delete-post" data-id="'+esc(post.id)+'">Remover publicação</button></div></div><div class="staff-comments">'+(comments.length?comments.map(comment=>'<div class="staff-comment" data-comment-id="'+esc(comment.id)+'"><div class="staff-meta"><strong>'+esc(profileLabel(comment.user_id))+badgeMarkup(profilesById.get(comment.user_id)?.verification_badge)+'</strong><small>'+esc(dateLabel(comment.created_at))+'</small><p>'+esc(comment.content)+'</p></div><button class="btn danger" data-action="delete-comment" data-id="'+esc(comment.id)+'">Remover</button></div>').join(""):'<p class="staff-empty">Ainda sem comentários.</p>')+'</div></article>';
}

async function refreshSiteStats(){
 const onlineEl=$("staffOnlineCount"),totalEl=$("staffTotalCount"),updatedEl=$("staffStatsUpdated");
 if(!onlineEl||!totalEl)return;
 const cutoff=new Date(Date.now()-90000).toISOString();
 const [online,total]=await Promise.all([
  db.from("profiles").select("id",{count:"exact",head:true}).eq("is_online",true).gt("last_seen",cutoff),
  db.from("profiles").select("id",{count:"exact",head:true})
 ]);
 if(online.error||total.error){
  onlineEl.textContent="—";totalEl.textContent="—";
  if(updatedEl)updatedEl.textContent="Não foi possível atualizar os dados.";
  return;
 }
 onlineEl.textContent=Number(online.count||0).toLocaleString("pt-PT");
 totalEl.textContent=Number(total.count||0).toLocaleString("pt-PT");
 if(updatedEl)updatedEl.textContent="Atualizado às "+new Date().toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
}
function startSiteStats(){
 refreshSiteStats();
 clearInterval(staffStatsTimer);
 staffStatsTimer=setInterval(refreshSiteStats,10000);
 try{
  if(staffStatsChannel)db.removeChannel(staffStatsChannel);
  staffStatsChannel=db.channel("vh-staff-live-stats")
   .on("postgres_changes",{event:"*",schema:"public",table:"profiles"},()=>refreshSiteStats())
   .subscribe();
 }catch(error){console.warn("Atualização em tempo real indisponível:",error);}
}
window.addEventListener("pagehide",()=>{clearInterval(staffStatsTimer);if(staffStatsChannel)db.removeChannel(staffStatsChannel);});

function renderPosts(list=postsCache){$("staffPosts").innerHTML=list.map(postMarkup).join("")||'<p class="staff-empty">Sem publicações.</p>';}
async function loadPostsAndComments(){
 const box=$("staffPosts");
 box.textContent="A carregar publicações e comentários…";
 const [postResult,commentResult]=await Promise.all([
  db.from("posts").select("id,title,description,creator_id,created_at").order("created_at",{ascending:false}).limit(100),
  db.from("comments").select("id,post_id,user_id,content,created_at").order("created_at",{ascending:true}).limit(500)
 ]);
 if(postResult.error){box.textContent="Não foi possível carregar publicações: "+postResult.error.message;return;}
 if(commentResult.error){box.textContent="Não foi possível carregar comentários: "+commentResult.error.message;return;}
 postsCache=postResult.data||[];
 commentsByPost=new Map();
 for(const comment of commentResult.data||[]){if(!commentsByPost.has(comment.post_id))commentsByPost.set(comment.post_id,[]);commentsByPost.get(comment.post_id).push(comment);}
 const ids=[...new Set([...postsCache.map(p=>p.creator_id),...(commentResult.data||[]).map(c=>c.user_id)].filter(Boolean))];
 if(ids.length){
  const people=await db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").in("id",ids);
  if(!people.error)for(const person of people.data||[])profilesById.set(person.id,person);
 }
 renderPosts();
}
async function searchAll(value){
 const box=$("searchResults"),term=value.trim();
 if(term.length<2){box.innerHTML='<p class="staff-empty">Escreve pelo menos 2 caracteres para pesquisar.</p>';return;}
 box.textContent="A pesquisar…";
 const safe=term.replace(/[,%()]/g," ").trim();
 const [profiles,posts,comments]=await Promise.all([
  db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").or("username.ilike.%"+safe+"%,display_name.ilike.%"+safe+"%,name.ilike.%"+safe+"%").limit(20),
  db.from("posts").select("id,title,description,creator_id,created_at").or("title.ilike.%"+safe+"%,description.ilike.%"+safe+"%").order("created_at",{ascending:false}).limit(20),
  db.from("comments").select("id,post_id,user_id,content,created_at").ilike("content","%"+safe+"%").order("created_at",{ascending:false}).limit(20)
 ]);
 if(profiles.error||posts.error||comments.error){box.textContent="Erro na pesquisa: "+(profiles.error?.message||posts.error?.message||comments.error?.message);return;}
 const foundProfiles=profiles.data||[],foundPosts=posts.data||[],foundComments=comments.data||[];
 const relatedPostIds=[...new Set(foundComments.map(c=>c.post_id).filter(Boolean))];
 const relatedUserIds=[...new Set([...foundComments.map(c=>c.user_id),...foundPosts.map(p=>p.creator_id)].filter(Boolean))];
 if(relatedPostIds.length){
  const related=await db.from("posts").select("id,title,description,creator_id,created_at").in("id",relatedPostIds);
  if(!related.error)for(const post of related.data||[])if(!postsCache.some(p=>p.id===post.id))postsCache.push(post);
 }
 if(relatedUserIds.length){
  const people=await db.from("profiles").select("id,display_name,name,username,avatar_url,verification_badge").in("id",relatedUserIds);
  if(!people.error)for(const person of people.data||[])profilesById.set(person.id,person);
 }
 const sections=[];
 if(foundProfiles.length){
  const profileItems=foundProfiles.map(person=>'<div class="staff-row" id="search-profile-'+esc(person.id)+'"><div class="staff-profile">'+(person.avatar_url?'<img class="staff-avatar" src="'+esc(person.avatar_url)+'" alt="">':'<span class="staff-avatar"></span>')+'<div class="staff-meta"><strong>'+esc(person.display_name||person.name||person.username||"Utilizador")+badgeMarkup(person.verification_badge)+'</strong><small>@'+esc(person.username||"sem-username")+' · '+esc(shortId(person.id))+'</small></div></div><div class="staff-actions"><button class="btn" data-action="focus-profile" data-id="'+esc(person.id)+'">Localizar</button><button class="btn danger" data-action="delete-profile" data-id="'+esc(person.id)+'">Eliminar perfil</button></div></div>').join("");
  sections.push('<section class="staff-search-section"><h3>Perfis encontrados</h3>'+profileItems+'</section>');
 }
 if(foundPosts.length){
  const postItems=foundPosts.map(post=>'<div class="staff-row" id="search-post-'+esc(post.id)+'"><div class="staff-meta"><strong>'+esc(post.title||post.description||"Publicação sem título")+'</strong><small>Por '+esc(profileLabel(post.creator_id))+' · '+esc(dateLabel(post.created_at))+'</small></div><button class="btn" data-action="focus-post" data-id="'+esc(post.id)+'">Localizar</button></div>').join("");
  sections.push('<section class="staff-search-section"><h3>Publicações encontradas</h3>'+postItems+'</section>');
 }
 if(foundComments.length){
  const commentItems=foundComments.map(comment=>{
   const parent=postsCache.find(p=>p.id===comment.post_id);
   return '<div class="staff-row" id="search-comment-'+esc(comment.id)+'"><div class="staff-meta"><strong>'+esc(profileLabel(comment.user_id))+'</strong><p>'+esc(comment.content)+'</p><small>Na publicação: '+esc(parent?.title||parent?.description||"Publicação")+' · '+esc(dateLabel(comment.created_at))+'</small></div><button class="btn" data-action="focus-comment" data-id="'+esc(comment.id)+'">Localizar</button></div>';
  }).join("");
  sections.push('<section class="staff-search-section"><h3>Comentários encontrados</h3>'+commentItems+'</section>');
 }
 box.innerHTML=sections.join("")||'<p class="staff-empty">Não foram encontrados perfis, publicações nem comentários.</p>';
}
const reportReasonLabels={spam:"Spam",harassment:"Assédio",hate:"Discurso de ódio",nudity:"Conteúdo sexual",violence:"Violência",fraud:"Fraude",underage:"Menor em risco",other:"Outro"};
const reportStatusLabels={open:"Por analisar",reviewed:"Analisada",actioned:"Medida aplicada",dismissed:"Sem violação"};
async function loadReports(){
 const box=$("staffReports");
 if(!box)return;
 box.textContent="A carregar denúncias…";
 const result=await db.from("content_reports").select("id,reporter_id,target_type,target_id,reason,details,status,created_at").order("created_at",{ascending:false}).limit(100);
 if(result.error){box.textContent="Não foi possível carregar denúncias: "+result.error.message;return;}
 const rows=result.data||[];
 const reporterIds=[...new Set(rows.map(r=>r.reporter_id).filter(Boolean))];
 const postIds=[...new Set(rows.filter(r=>r.target_type==="post").map(r=>r.target_id).filter(Boolean))];
 const commentIds=[...new Set(rows.filter(r=>r.target_type==="comment").map(r=>r.target_id).filter(Boolean))];
 const profileIds=[...new Set(rows.filter(r=>r.target_type==="profile").map(r=>r.target_id).filter(Boolean))];
 const [people,posts,comments,targetProfiles]=await Promise.all([
  reporterIds.length?db.from("profiles").select("id,display_name,name,username").in("id",reporterIds):Promise.resolve({data:[],error:null}),
  postIds.length?db.from("posts").select("id,title,description,creator_id").in("id",postIds):Promise.resolve({data:[],error:null}),
  commentIds.length?db.from("comments").select("id,content,user_id,post_id").in("id",commentIds):Promise.resolve({data:[],error:null}),
  profileIds.length?db.from("profiles").select("id,display_name,name,username").in("id",profileIds):Promise.resolve({data:[],error:null})
 ]);
 if(!people.error)for(const person of people.data||[])profilesById.set(person.id,person);
 const postMap=new Map((posts.data||[]).map(item=>[String(item.id),item]));
 const commentMap=new Map((comments.data||[]).map(item=>[String(item.id),item]));
 const profileMap=new Map((targetProfiles.data||[]).map(item=>[String(item.id),item]));
 const targetAuthorIds=[...new Set([...(posts.data||[]).map(item=>item.creator_id),...(comments.data||[]).map(item=>item.user_id)].filter(Boolean))];
 if(targetAuthorIds.length){
  const authors=await db.from("profiles").select("id,display_name,name,username").in("id",targetAuthorIds);
  if(!authors.error)for(const person of authors.data||[])profilesById.set(person.id,person);
 }
 box.innerHTML=rows.map(report=>{
  const status=report.status||"open";
  const reason=reportReasonLabels[report.reason]||report.reason;
  const reporter=profileLabel(report.reporter_id);
  const targetType=({post:"publicação",comment:"comentário",profile:"perfil"})[report.target_type]||report.target_type;
  const post=postMap.get(String(report.target_id));
  const comment=commentMap.get(String(report.target_id));
  const profile=profileMap.get(String(report.target_id));
  const preview=report.target_type==="post"&&post
   ? "Publicação: "+(post.title||post.description||"Sem texto")+" · Autor: "+profileLabel(post.creator_id)
   : report.target_type==="comment"&&comment
    ? "Comentário: "+comment.content+" · Autor: "+profileLabel(comment.user_id)
    : report.target_type==="profile"&&profile
     ? "Perfil: "+(profile.display_name||profile.name||profile.username||"Utilizador")+" · @"+(profile.username||"sem username")
     : "Conteúdo não visível nesta conta ou já indisponível.";
  const removeAction=report.target_type==="post"&&post
   ? '<button class="btn danger" data-action="delete-post" data-id="'+esc(report.target_id)+'" data-report-id="'+esc(report.id)+'">Remover publicação</button>'
   : report.target_type==="comment"&&comment
    ? '<button class="btn danger" data-action="delete-comment" data-id="'+esc(report.target_id)+'" data-report-id="'+esc(report.id)+'">Remover comentário</button>'
    : "";
  const actions=status==="open"
   ? '<button class="btn" data-action="report-status" data-status="reviewed" data-id="'+esc(report.id)+'">Marcar analisada</button><button class="btn" data-action="report-status" data-status="dismissed" data-id="'+esc(report.id)+'">Sem violação</button><button class="btn danger" data-action="report-status" data-status="actioned" data-id="'+esc(report.id)+'">Medida aplicada</button>'
   : '<button class="btn" data-action="report-status" data-status="open" data-id="'+esc(report.id)+'">Reabrir</button>';
  return '<article class="staff-post" data-report-id="'+esc(report.id)+'"><div class="staff-post-head"><div class="staff-meta"><strong>'+esc(reason)+' · '+esc(targetType)+'</strong><small>Denunciante: '+esc(reporter)+' · '+esc(dateLabel(report.created_at))+'</small><p>'+esc(preview)+'</p><small>ID do conteúdo: '+esc(report.target_id)+'</small>'+(report.details?'<p>Detalhes: '+esc(report.details)+'</p>':"")+'<small>Estado: '+esc(reportStatusLabels[status]||status)+'</small></div><div class="staff-actions">'+removeAction+actions+'</div></div></article>';
 }).join("")||'<p class="staff-empty">Não existem denúncias.</p>';
}
async function loadUsers(){
 const box=$("staffUsers"),result=await db.rpc("vh_admin_list_profiles");
 if(result.error){box.textContent="Não foi possível carregar utilizadores: "+result.error.message;return;}
 window.__vhAdminPeople=result.data||[];
 box.innerHTML=(result.data||[]).map(person=>'<div class="staff-row" id="user-'+esc(person.id)+'"><div class="staff-meta"><strong>'+esc(person.display_name||person.name||person.username||"Utilizador")+badgeMarkup(person.verification_badge)+'</strong><small>'+esc(person.username||"")+' · '+esc(person.id)+'</small></div><div class="staff-actions"><select class="field" data-role-user="'+esc(person.id)+'"><option value="user" '+(person.role==="user"?"selected":"")+' >Utilizador</option><option value="moderator" '+(person.role==="moderator"?"selected":"")+' >Moderador</option><option value="admin" '+(person.role==="admin"?"selected":"")+' >Administrador</option></select><select class="field" data-badge-user="'+esc(person.id)+'"><option value="none" '+(person.verification_badge==="none"||!person.verification_badge?"selected":"")+'>Sem selo</option><option value="blue" '+(person.verification_badge==="blue"?"selected":"")+'>Azul</option><option value="purple" '+(person.verification_badge==="purple"?"selected":"")+'>Roxo</option></select><button class="btn" data-action="assign-badge" data-id="'+esc(person.id)+'">Aplicar selo</button><button class="btn" data-action="save-role" data-id="'+esc(person.id)+'">Guardar</button><button class="btn danger" data-action="delete-profile" data-id="'+esc(person.id)+'">Eliminar perfil</button></div></div>').join("")||"Sem utilizadores.";
}
function openBadgeDialog(id,badge){
 if(role!=="admin")return;
 badgeTarget=id;badgeChoice=badge;
 const person=(window.__vhAdminPeople||[]).find(p=>String(p.id)===String(id));
 const name=person?.display_name||person?.name||person?.username||"este utilizador";
 $("badgeDialogTitle").textContent=badge==="none"?"Retirar selo":"Atribuir selo "+(badge==="blue"?"azul":"roxo");
 $("badgeDialogDescription").textContent="Conta: "+name+". Só a administração pode gerir selos.";
 const items=badge==="blue"?[
  "É uma figura pública/conhecida ou um criador com presença relevante.",
  "Tem uma comunidade/audiência significativa e participação consistente.",
  "Contribui positivamente para o crescimento do VibeHub."
 ]:badge==="purple"?[
  "Tem um impacto excecional e um contributo muito relevante.",
  "Demonstra confiança, integridade e histórico consistente.",
  "Esta distinção rara está devidamente justificada pela administração."
 ]:["Confirmo que quero retirar o selo atual desta conta."];
 $("badgeRequirements").innerHTML=items.map((item,i)=>'<label><input type="checkbox" data-badge-check="'+i+'"><span>'+item+'</span></label>').join("");
 $("confirmBadge").disabled=true;
 $("confirmBadge").textContent=badge==="none"?"Confirmar remoção":"Confirmar atribuição";
 $("badgeDialogStatus").textContent="";
 $("badgeDialog").hidden=false;
}
function closeBadgeDialog(){
 $("badgeDialog").hidden=true;badgeTarget=null;badgeChoice=null;
}
function refreshBadgeConfirm(){
 const checks=[...$("badgeRequirements").querySelectorAll("[data-badge-check]")];
 $("confirmBadge").disabled=!checks.length||!checks.every(check=>check.checked);
}
async function init(){
 const status=$("staffStatus");
 try{
  if(!db){status.textContent="Não foi possível iniciar o Supabase. Atualiza a página.";return;}
  status.textContent="A confirmar a sessão…";
  const session=await withTimeout(window.vibeSession(),10000,"Tempo limite ao carregar a sessão. Inicia sessão novamente.");
  if(!session?.user){status.textContent="Não foi encontrada uma sessão ativa. Inicia sessão novamente.";return;}
  status.textContent="Sessão encontrada. A verificar permissões…";
  const [adminCheck,moderatorCheck]=await withTimeout(Promise.all([db.rpc("vh_is_admin"),db.rpc("vh_is_moderator")]),12000,"Tempo limite ao verificar permissões. Atualiza a página.");
  if(adminCheck.error||moderatorCheck.error){status.textContent="Erro ao verificar permissões: "+(adminCheck.error?.message||moderatorCheck.error?.message);return;}
  role=adminCheck.data===true?"admin":moderatorCheck.data===true?"moderator":"user";
  if(role!=="admin"&&role!=="moderator"){status.textContent="Esta conta não tem permissões de administração. Confirma que estás na conta correta.";return;}
  const factors=await db.auth.mfa.listFactors();
  if(factors.error){status.textContent="Não foi possível consultar a proteção da conta. Atualiza a página.";return;}
  const factor=(factors.data?.totp||[]).find(item=>item.status==="verified");
  if(!factor){status.textContent="A área de moderação exige verificação em dois passos. Vai a Definições → Editar definições e ativa a 2FA antes de continuar.";return;}
  const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if(assurance.error){status.textContent="Não foi possível confirmar a autenticação de dois fatores. Atualiza a página e tenta novamente.";return;}
  if(assurance.data?.currentLevel!=="aal2"){
    status.textContent="Confirma o código da aplicação autenticadora para entrar na área de moderação.";
    const challenge=await db.auth.mfa.challenge({factorId:factor.id});
    if(challenge.error){status.textContent="Não foi possível iniciar a confirmação 2FA. Volta a iniciar sessão e tenta novamente.";return;}
    const form=document.createElement("form");
    form.className="staff-mfa-form";
    form.innerHTML='<label for="staffMfaCode">Código de seis dígitos</label><input id="staffMfaCode" class="field" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required><button class="btn primary" type="submit">Confirmar e entrar</button><p class="staff-empty" id="staffMfaMessage" role="status"></p>';
    status.insertAdjacentElement("afterend",form);
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      const code=$("staffMfaCode").value.trim(),message=$("staffMfaMessage"),button=form.querySelector("button");
      if(!/^[0-9]{6}$/.test(code)){message.textContent="Introduz os seis dígitos.";return;}
      button.disabled=true;message.textContent="A confirmar…";
      try{
        const verified=await db.auth.mfa.verify({factorId:factor.id,challengeId:challenge.data.id,code});
        if(verified.error)throw verified.error;
        form.remove();
        init();
      }catch(error){message.textContent="Código incorreto ou expirado. Confirma o código atual e tenta novamente."; $("staffMfaCode").select();}
      finally{button.disabled=false;}
    });
    return;
  }
  status.textContent=role==="admin"?"Acesso autorizado · Administrador":"Acesso autorizado · Moderador";
  startSiteStats();
  document.querySelectorAll("main.wrap > section.panel").forEach(section=>{if(section.id!=="rolePanel")section.hidden=false;});
  await loadPostsAndComments();
  await loadReports();
  if(role==="admin"){$("rolePanel").hidden=false;await loadUsers();}
 }catch(error){console.error("VibeHub admin:",error);status.textContent="Falha ao validar a sessão/permissões: "+(error?.message||"erro desconhecido");}
}
$("staffSearch").addEventListener("input",()=>{clearTimeout(profileSearchTimer);profileSearchTimer=setTimeout(()=>searchAll($("staffSearch").value),300);});
document.addEventListener("click",async event=>{
 const button=event.target.closest("button[data-action]");if(!button)return;
 const id=button.dataset.id,action=button.dataset.action;
 if(action==="focus-post"){const node=document.querySelector('.staff-post[data-post-id="'+CSS.escape(id)+'"]')||$("search-post-"+id);flashLocated(node);return;}
 if(action==="focus-profile"){const node=document.getElementById("user-"+id)||$("search-profile-"+id);flashLocated(node);return;}
 if(action==="focus-comment"){const node=document.querySelector('.staff-comment[data-comment-id="'+CSS.escape(id)+'"]')||$("search-comment-"+id);flashLocated(node);return;}
 if(action==="report-status"){
  if(role!=="admin"&&role!=="moderator")return;
  const nextStatus=button.dataset.status;
  button.disabled=true;
  const result=await db.rpc("vh_moderator_set_report_status",{p_report_id:id,p_status:nextStatus});
  if(result.error){alert("Não foi possível atualizar a denúncia: "+result.error.message);button.disabled=false;return;}
  await loadReports();
  return;
 }
 if(action==="delete-profile"){
  if(role!=="admin"&&role!=="moderator")return;
  const person=(window.__vhAdminPeople||[]).find(p=>String(p.id)===String(id));
  const label=person?.display_name||person?.name||person?.username||shortId(id);
  if(!confirm("ATENÇÃO: queres eliminar permanentemente a conta de "+label+"? Esta ação não pode ser anulada e remove também os dados associados pela eliminação da conta."))return;
  button.disabled=true;button.textContent="A eliminar…";
  try{
   const session=await db.auth.getSession();
   const token=session.data?.session?.access_token;
   if(!token)throw new Error("A sessão expirou. Inicia sessão novamente.");
   const {data:result,error:functionError}=await db.functions.invoke("moderation-delete-user",{body:{userId:id}});
   if(functionError){
    let detail=functionError.message||"Não foi possível eliminar a conta.";
    try{const payload=await functionError.context?.json();if(payload?.error)detail=payload.error;}catch(_){}
    throw new Error(detail);
   }
   if(result?.error)throw new Error(result.error);
   if(!result?.success)throw new Error("Não foi possível confirmar a eliminação da conta.");
   alert("Conta eliminada com sucesso.");
   await searchAll($("staffSearch").value);
   if(role==="admin")await loadUsers();
  }catch(error){alert(error.message||"Erro ao eliminar a conta.");button.disabled=false;button.textContent="Eliminar perfil";}
  return;
 }
 if(action==="delete-post"||action==="delete-comment"){
  if(role!=="admin"&&role!=="moderator")return;
  const isPost=action==="delete-post";
  if(!confirm("Queres remover "+(isPost?"esta publicação e os comentários associados?":"este comentário")+"?"))return;
  const table=isPost?"posts":"comments",result=await db.from(table).delete().eq("id",id);
  if(result.error){alert("Não foi possível remover: "+result.error.message);return;}
  if(button.dataset.reportId){
   const statusResult=await db.rpc("vh_moderator_set_report_status",{p_report_id:button.dataset.reportId,p_status:"actioned"});
   if(statusResult.error)alert("Conteúdo removido, mas não foi possível atualizar o estado da denúncia: "+statusResult.error.message);
   await loadReports();
  }
  await loadPostsAndComments();
 }
 if(action==="assign-badge"){
  if(role!=="admin")return;
  const select=document.querySelector('[data-badge-user="'+CSS.escape(id)+'"]');if(!select)return;
  openBadgeDialog(id,select.value);return;
 }
 if(action==="cancel-badge"){closeBadgeDialog();return;}
 if(action==="confirm-badge"){
  if(role!=="admin"||!badgeTarget||!badgeChoice)return;
  const checks=[...$("badgeRequirements").querySelectorAll("[data-badge-check]")];
  if(!checks.length||!checks.every(check=>check.checked))return;
  const confirmButton=$("confirmBadge");confirmButton.disabled=true;$("badgeDialogStatus").textContent="A guardar…";
  const result=await db.rpc("vh_admin_set_profile_badge",{p_user_id:badgeTarget,p_badge:badgeChoice});
  if(result.error){$("badgeDialogStatus").textContent="Não foi possível atualizar o selo: "+result.error.message;refreshBadgeConfirm();return;}
  closeBadgeDialog();await loadUsers();return;
 }
 if(action==="save-role"){
  if(role!=="admin")return;
  const select=document.querySelector('[data-role-user="'+CSS.escape(id)+'"]');if(!select)return;
  const result=await db.rpc("vh_admin_set_profile_role",{p_user_id:id,p_role:select.value});
  if(result.error){alert("Não foi possível alterar o papel: "+result.error.message);return;}
  alert("Papel atualizado.");await loadUsers();
 }
});
$("badgeRequirements").addEventListener("change",refreshBadgeConfirm);
$("badgeDialog").addEventListener("click",event=>{if(event.target===$("badgeDialog"))closeBadgeDialog();});
init();
})();