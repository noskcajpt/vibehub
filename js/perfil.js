(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);
let user=null,profile=null,own=false,following=false,profilePosts=[];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=name=>String(name||"V").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()||"V";
const displayName=p=>p?.display_name||p?.name||p?.username||"Utilizador";
const avatarMarkup=p=>p?.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':esc(initials(displayName(p)));
function postCard(post){
 const media=post.media_url?(post.media_type==="video"?'<video src="'+esc(post.media_url)+'" muted playsinline preload="metadata"></video>':'<img src="'+esc(post.media_url)+'" alt="">'):'<div class="vh-profile-text-post">'+esc(post.description||post.title||"Publicação")+'</div>';
 const title=post.media_url?(post.title||post.description||""):"";
 return '<article class="vh-profile-post">'+media+(title?'<span class="vh-profile-post-title">'+esc(title)+'</span>':'')+'</article>';
}
async function load(){
 if(!db){$("profileContent").textContent="Não foi possível ligar ao serviço.";return;}
 const session=await window.vibeSession?.();user=session?.user||null;
 if(!user){$("profileContent").innerHTML='<div class="vh-profile-empty">Inicia sessão para consultar perfis.<a href="index.html">Entrar</a></div>';return;}
 const targetId=new URLSearchParams(location.search).get("id")||user.id;own=String(targetId)===String(user.id);
 const result=await db.from("profiles").select("id,display_name,name,username,bio,avatar_url,created_at").eq("id",targetId).maybeSingle();
 if(result.error||!result.data){$("profileContent").innerHTML='<div class="vh-profile-empty">Este perfil não está disponível.</div>';return;}
 profile=result.data;
 if(own){$("editProfilePanel").hidden=false;$("displayName").value=profile.display_name||profile.name||"";$("username").value=profile.username||"";$("bio").value=profile.bio||"";}
 const [followersRes,followingRes,postsRes,followState]=await Promise.all([
  db.from("follows").select("id",{count:"exact",head:true}).eq("following_id",targetId),
  db.from("follows").select("id",{count:"exact",head:true}).eq("follower_id",targetId),
  db.from("posts").select("*").eq("creator_id",targetId).order("created_at",{ascending:false}),
  own?Promise.resolve({data:null}):db.from("follows").select("id").eq("follower_id",user.id).eq("following_id",targetId).maybeSingle()
 ]);
 profilePosts=postsRes.data||[];
 const postIds=profilePosts.map(p=>p.id).filter(Boolean);let likes=0;
 if(postIds.length){const lr=await db.from("likes").select("id",{count:"exact",head:true}).in("post_id",postIds);likes=lr.count||0;}
 following=!!followState.data;
 render({followers:followersRes.count||0,following:followingRes.count||0,likes,posts:profilePosts.length});
}
function render(stats){
 const name=displayName(profile),username=profile.username?"@"+String(profile.username).replace(/^@/,""):"";
 const postsHtml=profilePosts.length?profilePosts.map(postCard).join(""):'<div class="vh-profile-empty vh-profile-no-posts">Ainda não existem publicações.</div>';
 $("profileContent").innerHTML='<div class="vh-profile-hero"><div class="vh-profile-avatar">'+avatarMarkup(profile)+'</div><div class="vh-profile-identity"><h1>'+esc(name)+'</h1><p>'+esc(username)+'</p></div></div>'+
 (profile.bio?'<p class="vh-profile-bio">'+esc(profile.bio)+'</p>':'')+
 '<div class="vh-profile-stats"><div><strong>'+stats.followers+'</strong><span>Seguidores</span></div><div><strong>'+stats.following+'</strong><span>A seguir</span></div><div><strong>'+stats.likes+'</strong><span>Curtidas</span></div></div>'+
 (!own?'<div class="vh-profile-actions"><button id="profileFollowBtn" class="vh-profile-primary" type="button">'+(following?"A seguir":"Seguir")+'</button><button class="vh-profile-secondary" type="button" onclick="location.href=\'conversa.html?id='+encodeURIComponent(profile.id)+'\'">Mensagem</button></div>':'<div class="vh-profile-actions"><button class="vh-profile-secondary" type="button" onclick="document.getElementById(\'editProfilePanel\').scrollIntoView({behavior:\'smooth\'})">Editar perfil</button></div>')+
 '<div class="vh-profile-posts-head"><h2>Publicações</h2><span>'+stats.posts+'</span></div><div class="vh-profile-post-grid">'+postsHtml+'</div>';
 $("profileFollowBtn")?.addEventListener("click",toggleFollow);
}
async function toggleFollow(){
 const button=$("profileFollowBtn");if(!button||!user||!profile)return;button.disabled=true;
 try{
  if(following){const r=await db.from("follows").delete().eq("follower_id",user.id).eq("following_id",profile.id);if(r.error)throw r.error;following=false;}
  else{const r=await db.from("follows").insert({follower_id:user.id,following_id:profile.id});if(r.error)throw r.error;following=true;}
  button.textContent=following?"A seguir":"Seguir";
  const count=$("profileContent").querySelector(".vh-profile-stats div:first-child strong");
  if(count)count.textContent=String(Math.max(0,Number(count.textContent)+(following?1:-1)));
 }catch(e){button.textContent="Tentar novamente";console.warn("Seguir perfil:",e.message);}
 finally{button.disabled=false;}
}
$("profileForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!user||!own)return;
 const msg=$("profileMessage"),payload={display_name:$("displayName").value.trim(),username:$("username").value.trim().replace(/^@/,"").toLowerCase(),bio:$("bio").value.trim()};
 msg.textContent="A guardar…";
 try{
  const file=$("avatarFile").files[0];
  if(file){if(!file.type.startsWith("image/"))throw new Error("Escolhe uma imagem válida.");const path=user.id+"/avatar-"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");const up=await db.storage.from("media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(up.error)throw up.error;payload.avatar_url=db.storage.from("media").getPublicUrl(path).data.publicUrl;}
  const r=await db.from("profiles").update(payload).eq("id",user.id).select("id,display_name,name,username,bio,avatar_url,created_at").single();if(r.error)throw r.error;profile=r.data;msg.textContent="Perfil atualizado.";await load();
 }catch(error){msg.textContent=error.message||"Não foi possível guardar as alterações.";}
});
load();
})();