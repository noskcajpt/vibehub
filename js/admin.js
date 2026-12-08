(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);let user=null,role="user";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function init(){
 const session=await window.vibeSession();user=session?.user;
 if(!user){$("staffStatus").textContent="Inicia sessão para continuar.";return;}
 const me=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();
 role=me.data?.role||"user";
 if(!["admin","moderator"].includes(role)){$("staffStatus").textContent="Não tens permissões para aceder a esta área.";return;}
 $("staffStatus").textContent=role==="admin"?"Sessão de administrador. Podes moderar conteúdos e gerir papéis.":"Sessão de moderador. Podes moderar conteúdos.";
 await Promise.all([loadPosts(),loadComments()]);
 if(role==="admin"){$("rolePanel").hidden=false;await loadUsers();}
}
async function loadPosts(){
 const box=$("staffPosts"),r=await db.from("posts").select("id,title,creator_id,created_at").order("created_at",{ascending:false}).limit(50);
 if(r.error){box.textContent="Não foi possível carregar publicações.";return;}
 box.innerHTML=(r.data||[]).map(p=>'<div class="staff-row"><div class="staff-meta"><strong>'+esc(p.title)+'</strong><small>Autor: '+esc(p.creator_id)+' · '+new Date(p.created_at).toLocaleString("pt-PT")+'</small></div><div class="staff-actions"><button class="btn danger" onclick="moderateDeletePost(\''+p.id+'\')">Remover</button></div></div>').join("")||"Sem publicações.";
}
async function loadComments(){
 const box=$("staffComments"),r=await db.from("comments").select("id,content,user_id,created_at").order("created_at",{ascending:false}).limit(50);
 if(r.error){box.textContent="Não foi possível carregar comentários.";return;}
 box.innerHTML=(r.data||[]).map(p=>'<div class="staff-row"><div class="staff-meta"><strong>'+esc(p.content)+'</strong><small>Autor: '+esc(p.user_id)+' · '+new Date(p.created_at).toLocaleString("pt-PT")+'</small></div><div class="staff-actions"><button class="btn danger" onclick="moderateDeleteComment(\''+p.id+'\')">Remover</button></div></div>').join("")||"Sem comentários.";
}
async function loadUsers(){
 const box=$("staffUsers"),r=await db.from("profiles").select("id,display_name,name,username,role").order("created_at",{ascending:false}).limit(100);
 if(r.error){box.textContent="Não foi possível carregar utilizadores.";return;}
 box.innerHTML=(r.data||[]).map(p=>'<div class="staff-row"><div class="staff-meta"><strong>'+esc(p.display_name||p.name||p.username||"Utilizador")+'</strong><small>'+esc(p.username||"")+' · '+esc(p.id)+'</small></div><div class="staff-actions"><select class="field" id="role-'+p.id+'"><option value="user" '+(p.role==="user"?"selected":"")+'>Utilizador</option><option value="moderator" '+(p.role==="moderator"?"selected":"")+'>Moderador</option><option value="admin" '+(p.role==="admin"?"selected":"")+'>Administrador</option></select><button class="btn" onclick="saveRole(\''+p.id+'\')">Guardar</button></div></div>').join("")||"Sem utilizadores.";
}
window.moderateDeletePost=async id=>{if(!confirm("Remover esta publicação?"))return;const r=await db.from("posts").delete().eq("id",id);if(r.error){alert("Não foi possível remover.");return;}await loadPosts();};
window.moderateDeleteComment=async id=>{if(!confirm("Remover este comentário?"))return;const r=await db.from("comments").delete().eq("id",id);if(r.error){alert("Não foi possível remover.");return;}await loadComments();};
window.saveRole=async id=>{if(role!=="admin")return;const value=$("role-"+id).value;const r=await db.from("profiles").update({role:value}).eq("id",id);if(r.error){alert("Não foi possível alterar o papel. Confirma que a migração SQL está ativa.");return;}alert("Papel atualizado.");};
init();
})();