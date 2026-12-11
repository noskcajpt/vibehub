(()=>{
"use strict";
const db=window.vibeSupabase;
const $=id=>document.getElementById(id);
const msg=$("profileMessage");
let user=null;
const say=(text,error=false)=>{msg.textContent=text;msg.style.color=error?"#ff8c97":"";};
async function init(){
 if(!db){say("Não foi possível ligar ao serviço.",true);return;}
 try{
  const session=await window.vibeSession?.();user=session?.user||null;
  if(!user){say("Inicia sessão para editar o perfil.",true);$("profileForm").hidden=true;return;}
  const {data,error}=await db.from("profiles").select("id,display_name,name,username,bio,avatar_url").eq("id",user.id).maybeSingle();
  if(error||!data)throw error||new Error("Não foi possível carregar o perfil.");
  $("displayName").value=data.display_name||data.name||"";
  $("username").value=data.username||"";
  $("bio").value=data.bio||"";
 }catch(error){say(error.message||"Não foi possível carregar o perfil.",true);}
}
$("profileForm").addEventListener("submit",async event=>{
 event.preventDefault();if(!user)return;
 const button=$("profileForm").querySelector('button[type="submit"]');
 button.disabled=true;button.textContent="A guardar…";say("A guardar alterações…");
 try{
  const payload={display_name:$("displayName").value.trim(),username:$("username").value.trim().replace(/^@/,"").toLowerCase(),bio:$("bio").value.trim()};
  const file=$("avatarFile").files?.[0];
  if(file){
   if(!file.type.startsWith("image/"))throw new Error("Escolhe uma imagem válida.");
   if(file.size>5*1024*1024)throw new Error("A imagem deve ter até 5 MB.");
   const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90)||"avatar";
   const path=user.id+"/avatar-"+Date.now()+"-"+safeName;
   const upload=await db.storage.from("media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
   if(upload.error)throw upload.error;
   payload.avatar_url=db.storage.from("media").getPublicUrl(path).data.publicUrl;
  }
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