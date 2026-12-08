(()=>{
"use strict";
const db=window.vibeSupabase;
const $=id=>document.getElementById(id);
let role="user";

const esc=value=>String(value??"").replace(/[&<>"']/g,char=>({
 "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[char]));

function withTimeout(promise,ms,message){
 return Promise.race([
  promise,
  new Promise((_,reject)=>setTimeout(()=>reject(new Error(message)),ms))
 ]);
}

async function init(){
 const status=$("staffStatus");
 try{
  if(!db){
   status.textContent="Não foi possível iniciar o Supabase. Atualiza a página.";
   return;
  }
  status.textContent="A confirmar a sessão…";
  const session=await withTimeout(
   window.vibeSession(),
   10000,
   "Tempo limite ao carregar a sessão. Inicia sessão novamente."
  );
  if(!session?.user){
   status.textContent="Não foi encontrada uma sessão ativa. Inicia sessão novamente.";
   return;
  }

  status.textContent="Sessão encontrada. A verificar permissões…";
  const checks=await withTimeout(
   Promise.all([db.rpc("vh_is_admin"),db.rpc("vh_is_moderator")]),
   12000,
   "Tempo limite ao verificar permissões. Atualiza a página."
  );
  const [adminCheck,moderatorCheck]=checks;
  if(adminCheck.error||moderatorCheck.error){
   status.textContent="Erro ao verificar permissões: "+(adminCheck.error?.message||moderatorCheck.error?.message);
   return;
  }

  role=adminCheck.data===true?"admin":moderatorCheck.data===true?"moderator":"user";
  if(role!=="admin"&&role!=="moderator"){
   status.textContent="Esta conta não tem permissões de administração. Confirma que entraste na conta Pampas.";
   return;
  }

  status.textContent=role==="admin"
   ?"Sessão de administrador. Podes moderar conteúdos e gerir papéis."
   :"Sessão de moderador. Podes moderar conteúdos.";

  await Promise.all([loadPosts(),loadComments()]);
  if(role==="admin"){
   $("rolePanel").hidden=false;
   await loadUsers();
  }
 }catch(error){
  console.error("VibeHub admin:",error);
  status.textContent="Falha ao validar a sessão/permissões: "+(error?.message||"erro desconhecido");
 }
}

async function loadPosts(){
 const box=$("staffPosts");
 const result=await db.from("posts")
  .select("id,title,creator_id,created_at")
  .order("created_at",{ascending:false}).limit(50);
 if(result.error){box.textContent="Não foi possível carregar publicações: "+result.error.message;return;}
 box.innerHTML=(result.data||[]).map(post=>
  '<div class="staff-row"><div class="staff-meta"><strong>'+esc(post.title)+'</strong><small>Autor: '+esc(post.creator_id)+' · '+new Date(post.created_at).toLocaleString("pt-PT")+'</small></div><div class="staff-actions"><button class="btn danger" data-action="delete-post" data-id="'+esc(post.id)+'">Remover</button></div></div>'
 ).join("")||"Sem publicações.";
}

async function loadComments(){
 const box=$("staffComments");
 const result=await db.from("comments")
  .select("id,content,user_id,created_at")
  .order("created_at",{ascending:false}).limit(50);
 if(result.error){box.textContent="Não foi possível carregar comentários: "+result.error.message;return;}
 box.innerHTML=(result.data||[]).map(comment=>
  '<div class="staff-row"><div class="staff-meta"><strong>'+esc(comment.content)+'</strong><small>Autor: '+esc(comment.user_id)+' · '+new Date(comment.created_at).toLocaleString("pt-PT")+'</small></div><div class="staff-actions"><button class="btn danger" data-action="delete-comment" data-id="'+esc(comment.id)+'">Remover</button></div></div>'
 ).join("")||"Sem comentários.";
}

async function loadUsers(){
 const box=$("staffUsers");
 const result=await db.rpc("vh_admin_list_profiles");
 if(result.error){box.textContent="Não foi possível carregar utilizadores: "+result.error.message;return;}
 box.innerHTML=(result.data||[]).map(person=>
  '<div class="staff-row"><div class="staff-meta"><strong>'+esc(person.display_name||person.name||person.username||"Utilizador")+'</strong><small>'+esc(person.username||"")+' · '+esc(person.id)+'</small></div><div class="staff-actions"><select class="field" data-role-user="'+esc(person.id)+'"><option value="user" '+(person.role==="user"?"selected":"")+'>Utilizador</option><option value="moderator" '+(person.role==="moderator"?"selected":"")+'>Moderador</option><option value="admin" '+(person.role==="admin"?"selected":"")+'>Administrador</option></select><button class="btn" data-action="save-role" data-id="'+esc(person.id)+'">Guardar</button></div></div>'
 ).join("")||"Sem utilizadores.";
}

document.addEventListener("click",async event=>{
 const button=event.target.closest("button[data-action]");
 if(!button)return;
 const id=button.dataset.id;
 const action=button.dataset.action;

 if(action==="delete-post"||action==="delete-comment"){
  if(role!=="admin"&&role!=="moderator")return;
  const kind=action==="delete-post"?"publicação":"comentário";
  if(!confirm("Queres remover esta "+kind+"?"))return;
  const table=action==="delete-post"?"posts":"comments";
  const result=await db.from(table).delete().eq("id",id);
  if(result.error){alert("Não foi possível remover: "+result.error.message);return;}
  if(table==="posts")await loadPosts();else await loadComments();
 }

 if(action==="save-role"){
  if(role!=="admin")return;
  const select=document.querySelector('[data-role-user="'+CSS.escape(id)+'"]');
  if(!select)return;
  const result=await db.rpc("vh_admin_set_profile_role",{p_user_id:id,p_role:select.value});
  if(result.error){alert("Não foi possível alterar o papel: "+result.error.message);return;}
  alert("Papel atualizado.");
  await loadUsers();
 }
});

init();
})();