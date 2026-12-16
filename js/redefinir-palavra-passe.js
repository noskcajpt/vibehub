(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);
let submitting=false;
$("resetForm").addEventListener("submit",async e=>{
 e.preventDefault();
 if(submitting)return;
 const form=e.currentTarget,p=$("newPassword").value,c=$("confirmPassword").value,msg=$("resetMessage"),button=form.querySelector('button[type="submit"]');
 if(!db){msg.textContent="Não foi possível ligar ao serviço de autenticação. Tenta novamente mais tarde.";return;}
 if(p.length<12||!/[A-Z]/.test(p)||!/[a-z]/.test(p)||!/[0-9]/.test(p)||!/[^A-Za-z0-9]/.test(p)){msg.textContent="Usa pelo menos 12 caracteres, com maiúscula, minúscula, número e símbolo.";return;}
 if(p!==c){msg.textContent="As palavras-passe não coincidem.";return;}
 submitting=true;
 if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent="A atualizar…";}
 msg.textContent="A atualizar…";
 try{
  const {error}=await db.auth.updateUser({password:p});
  if(error)throw error;
  msg.textContent="Palavra-passe atualizada. A terminar as sessões…";
  form.reset();
  const out=await db.auth.signOut({scope:"global"});
  if(out.error){
   msg.textContent="Palavra-passe atualizada, mas não foi possível terminar todas as sessões. Termina-as nas definições.";
   return;
  }
  msg.textContent="Palavra-passe atualizada. A regressar ao início…";
  location.href="index.html";
 }catch(error){
  console.error("Redefinição de palavra-passe:",error);
  msg.textContent="O link pode ter expirado ou a atualização falhou. Pede um novo email de recuperação.";
 }finally{
  submitting=false;
  if(button?.isConnected){button.disabled=false;button.textContent=button.dataset.originalText||"Guardar palavra-passe";delete button.dataset.originalText;}
 }
});
})();