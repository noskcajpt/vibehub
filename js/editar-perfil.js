(()=>{
"use strict";
const db=window.vibeSupabase,$=id=>document.getElementById(id),msg=$("profileMessage");
let user=null;
const say=(text,error=false)=>{msg.textContent=text;msg.style.color=error?"#ff8c97":"";};
function bindImage(inputId,previewId,nameId,label){
 $(inputId).addEventListener("change",()=>{
  const file=$(inputId).files?.[0];if(!file)return;
  if(!file.type.startsWith("image/")){say("Escolhe uma imagem válida.",true);$(inputId).value="";return;}
  if(file.size>5*1024*1024){say("A imagem deve ter até 5 MB.",true);$(inputId).value="";return;}
  $(previewId).src=URL.createObjectURL(file);$(previewId).hidden=false;
  $(nameId).textContent=label+" pronta · "+(file.size/1024/1024).toFixed(1)+" MB";say("");
 });
}
bindImage("avatarFile","avatarPreview","avatarFileName","Foto");
bindImage("coverFile","coverPreview","coverFileName","Capa");
async function uploadImage(file,folder){
 if(!file)return null;
 if(!file.type.startsWith("image/")||file.size>5*1024*1024)throw new Error("Cada imagem deve ter até 5 MB.");
 const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90)||folder;
 const path=user.id+"/"+folder+"-"+Date.now()+"-"+safeName;
 const upload=await db.storage.from("media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
 if(upload.error)throw upload.error;
 return db.storage.from("media").getPublicUrl(path).data.publicUrl;
}
async function init(){
 if(!db){say("Não foi possível ligar ao serviço.",true);return;}
 try{
  const session=await window.vibeSession?.();user=session?.user||null;
  if(!user){say("Inicia sessão para editar o perfil.",true);$("profileForm").hidden=true;return;}
  const {data,error}=await db.from("profiles").select("id,display_name,name,bio,avatar_url,cover_url,website_url").eq("id",user.id).maybeSingle();
  if(error||!data)throw error||new Error("Não foi possível carregar o perfil.");
  $("displayName").value=data.display_name||data.name||"";
  $("bio").value=data.bio||"";
  $("websiteUrl").value=data.website_url||"";
  if(data.avatar_url){$("avatarPreview").src=data.avatar_url;$("avatarPreview").hidden=false;$("avatarFileName").textContent="Foto de perfil atual";}
  if(data.cover_url){$("coverPreview").src=data.cover_url;$("coverPreview").hidden=false;$("coverFileName").textContent="Capa atual";}
 }catch(error){say(error.message||"Não foi possível carregar o perfil.",true);}
}
$("profileForm").addEventListener("submit",async event=>{
 event.preventDefault();if(!user)return;
 const button=$("profileForm").querySelector('button[type="submit"]');
 button.disabled=true;button.textContent="A guardar…";say("A guardar alterações…");
 try{
  const website=$("websiteUrl").value.trim();
  if(website){const parsed=new URL(website);if(!["http:","https:"].includes(parsed.protocol))throw new Error("O link deve começar por https:// ou http://");}
  const payload={display_name:$("displayName").value.trim(),bio:$("bio").value.trim(),website_url:website||null};
  const avatar=await uploadImage($("avatarFile").files?.[0],"avatar");
  const cover=await uploadImage($("coverFile").files?.[0],"cover");
  if(avatar)payload.avatar_url=avatar;
  if(cover)payload.cover_url=cover;
  const result=await db.from("profiles").update(payload).eq("id",user.id).select("id").single();
  if(result.error)throw result.error;
  window.dispatchEvent(new Event("vh:profile-updated"));
  say("Perfil atualizado.");
  location.href="perfil.html?id="+encodeURIComponent(user.id);
 }catch(error){say(error.message||"Não foi possível guardar as alterações.",true);}
 finally{button.disabled=false;button.textContent="Guardar alterações";}
});
init();
})();