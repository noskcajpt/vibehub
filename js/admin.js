(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);let user=null,role="user";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function init(){
 try {
  if(!db){$("staffStatus").textContent="Não foi possível iniciar o Supabase. Atualiza a página.";return;}
  $("staffStatus").textContent="A confirmar a sessão…";
  const session=await Promise.race([
   window.vibeSession(),
   new Promise((_,reject)=>setTimeout(()=>reject(new Error("Tempo limite ao carregar a sessão. Atualiza a página e inicia sessão novamente.")),10000))
  ]);
  user=session?.user;
  if(!user){$("staffStatus").textContent="Não foi encontrada uma sessão ativa. Inicia sessão novamente.";return;}
  $("staffStatus").textContent="Sessão encontrada. A verificar permissões…";
  const checks=await Promise.race([
   Promise.all([db.rpc("vh_is_admin"),db.rpc("vh_is_moderator")]),
   new Promise((_,reject)=>setTimeout(()=>reject(new Error("Tempo limite ao verificar permissões. Verifica a ligação e tenta atualizar a página.")),12000))
  ]);
  const [adminCheck,moderatorCheck]=checks;
  if(adminCheck.error||moderatorCheck.error){
   $("staffStatus").textContent="Erro ao verificar permissões: "+(adminCheck.error?.message||moderatorCheck.error?.message);
   return;
  }
  role=adminCheck.data===true?"admin":moderatorCheck.data===true?"moderator":"user";
  if(!["admin","moderator"].includes(role)){$("staffStatus").textContent="A sessão atual não tem permissões de administração. Confirma que entraste na conta Pampas.";return;}
  $("staffStatus").textContent=role==="admin"?"Sessão de administrador. Podes moderar conteúdos e gerir papéis.":"Sessão de moderador. Podes moderar conteúdos.";
  await Promise.all([loadPosts(),loadComments()]);
  if(role==="admin"){$("rolePanel").hidden=false;await loadUsers();}
 } catch(error) {
  console.error("VibeHub admin:",error);
  $("staffStatus").textContent="Falha ao validar a sessão/permissões: "+(error?.message||"erro desconhecido");
 }
}
async function loadPosts(){
 const box=$("staffPosts"),r=await db.from("posts").select("id,title,creator_id,created_at").order("created_at",{ascending:false}).limit(50);
 if(r.error){box.textContent="Não foi possível carregar publicações.";return;}
 box.innerHTML=(r.data||[]).map(p=>'<div class="staff-row"><div class="staff-meta"><strong>'+esc(p.title)+'</strong><small>Autor: '+esc(p.creator_id)+' · '+new Date(p.created_at).toLocaleString("pt-PT")+'</small></div><div class="staff-actions"><button class="btn danger" onclick="moderateDeletePost(\\''+p.id+'\\')">Remover</button></div></div>').join("")||"Sem publicações.";
}
async function loadComments(){
 const box=$("staffComments"),r=await db.from("comments").select("id,content,user_id,created_at").order("created_at",{ascending:false}).limit(50);
 if(r.error){box.textContent="Não foi possível carregar comentários.";return;}
 box.innerHTML=(r.data||[]).map(p=>'<div class="staff-row"><div class="staff-meta"><strong>'+esc(p.content)+'</strong><small>Autor: '+esc(p.user_id)+' · '+new Date(p.created_at).toLocaleString("pt-PT")+'</small></div><div class="staff-actions"><button class="btn danger" onclick="moderateDeleteComment(\\''+p.id+'\\')">Remover</button></div></div>').join("")||"Sem comentários.";
}
async function loadUsers(){
 const box=$("staffUsers"),r=await db.rpc("vh_admin_list_profiles");
 if(r.error){box.textContent="Não foi possível carregar utilizadores. Verifica a função vh_admin_list_profiles.";return;}
 box.innerHTML=(r.data||[]).map(p=>'<div class="staff-row"><div class="staff-meta"><strong>'+esc(p.display_name||p.name||p.username||"Utilizador")+'</strong><small>'+esc(p.username||"")+' · '+esc(p.id)+'</small></div><div class="staff-actions"><select class="field" id="role-'+p.id+'"><option value="user" '+(p.role==="user"?"selected":"")+' >Utilizador</option><option value="moderator" '+(p.role==="moderator"?"selected":"")+' >Moderador</option><option value="admin" '+(p.role==="admin"?"selected":"")+' >Administrador</option></select><button class="btn" onclick="saveRole(\\''+p.id+'\\')">Guardar</button></div></div>').join("")||"Sem utilizadores.";
}
window.moderateDeletePost=async id=>{if(!confirm("Remover esta publicação?"))return;const r=await db.from("posts").delete().eq("id",id);if(r.error){alert("Não foi possível remover.");return;}await loadPosts();};
window.moderateDeleteComment=async id=>{if(!confirm("Remover este comentário?"))return;const r=await db.from("comments").delete().eq("id",id);if(r.error){alert("Não foi possível remover.");return;}await loadComments();};
window.saveRole=async id=>{
 if(role!=="admin")return;
 const control=$("role-"+id);if(!control)return;
 const r=await db.rpc("vh_admin_set_profile_role",{p_user_id:id,p_role:control.value});
 if(r.error){alert("Não foi possível alterar o papel: "+r.error.message);return;}
 alert("Papel atualizado.");
 await loadUsers();
};
init();
})();