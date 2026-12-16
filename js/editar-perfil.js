(()=>{
"use strict";
const db=window.vibeSupabase,$=id=>document.getElementById(id),msg=$("profileMessage");
let user=null,existingProfile=null;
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
 const publicUrl=db.storage.from("media").getPublicUrl(path).data.publicUrl;
 return {path,url:publicUrl};
}
async function init(){
 if(!db){say("Não foi possível ligar ao serviço.",true);return;}
 try{
  const session=await window.vibeSession?.();user=session?.user||null;
  if(!user){say("Inicia sessão para editar o perfil.",true);$("profileForm").hidden=true;return;}
  const {data,error}=await db.from("profiles").select("id,display_name,name,bio,avatar_url,cover_url,website_url").eq("id",user.id).maybeSingle();
  if(error||!data)throw error||new Error("Não foi possível carregar o perfil.");
  existingProfile=data;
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
  const displayName=$("displayName").value.trim();
  const bio=$("bio").value.trim();
  const website=$("websiteUrl").value.trim();
  if(!displayName)throw new Error("Indica o nome que queres apresentar no perfil.");
  if(displayName.length>60)throw new Error("O nome pode ter até 60 caracteres.");
  if(bio.length>500)throw new Error("A bio pode ter até 500 caracteres.");
  if(website){let parsed;try{parsed=new URL(website);}catch(_){throw new Error("Introduz um endereço de site válido.");}if(!["http:","https:"].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password)throw new Error("O link deve ser um endereço http:// ou https:// válido.");}
  const payload={display_name:displayName,bio,website_url:website||null};
  const uploaded=[];
  try{
   const avatar=await uploadImage($("avatarFile").files?.[0],"avatar");
   if(avatar){uploaded.push(avatar.path);payload.avatar_url=avatar.url;}
   const cover=await uploadImage($("coverFile").files?.[0],"cover");
   if(cover){uploaded.push(cover.path);payload.cover_url=cover.url;}
   const result=await db.from("profiles").update(payload).eq("id",user.id).select("id").single();
   if(result.error)throw result.error;
  }catch(error){
   if(uploaded.length){const cleanup=await db.storage.from("media").remove(uploaded);if(cleanup.error)console.warn("Não foi possível limpar os novos ficheiros após a falha:",cleanup.error.message);}
   if(/row-level security|permission|not authorized/i.test(error.message||""))throw new Error("Não foi possível enviar a imagem. Confirma que tens a verificação em dois passos ativa.");
   throw error;
  }
  const oldPaths=[existingProfile?.avatar_url,existingProfile?.cover_url].filter(Boolean).map(url=>{
   try{
    const pathname=new URL(url).pathname;
    const marker="/storage/v1/object/public/media/";
    const index=pathname.indexOf(marker);
    if(index<0)return null;
    const objectPath=decodeURIComponent(pathname.slice(index+marker.length));
    return objectPath.startsWith(user.id+"/")?objectPath:null;
   }catch(_){return null;}
  }).filter(Boolean).filter(path=>!uploaded.includes(path));
  if(oldPaths.length){const cleanup=await db.storage.from("media").remove([...new Set(oldPaths)]);if(cleanup.error)console.warn("Perfil atualizado, mas não foi possível limpar imagens antigas:",cleanup.error.message);}
  window.dispatchEvent(new Event("vh:profile-updated"));
  say("Perfil atualizado.");
  location.href="perfil.html?id="+encodeURIComponent(user.id);
 }catch(error){say(error.message||"Não foi possível guardar as alterações.",true);}
 finally{button.disabled=false;button.textContent="Guardar alterações";}
});
init();
})();