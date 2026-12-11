(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);let user=null,totpFactor=null,pendingFactor=null;
const msg=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
async function logEvent(type){try{await db.rpc("vh_log_security_event",{p_event_type:type});}catch(e){console.warn("Registo de segurança indisponível:",e.message);}}
async function init(){
 if(!db){msg("settingsEmail","Não foi possível ligar ao serviço de autenticação.");return;}
 let s=null;try{s=await window.vibeSession();}catch(e){msg("settingsEmail","Não foi possível verificar a sessão. Atualiza a página.");return;}user=s?.user||null;
 msg("settingsEmail",user?.email||"Não tens sessão iniciada.");
 if(user){
  const [adminCheck,moderatorCheck]=await Promise.all([
   db.rpc("vh_is_admin"),
   db.rpc("vh_is_moderator")
  ]);
  const canAccess=adminCheck.data===true||moderatorCheck.data===true;
  const staffLink=$("staffLink");
  if(staffLink){
   staffLink.hidden=!canAccess;
   staffLink.style.display=canAccess?"inline-flex":"none";
  }
 }
 const logoutBtn=$("logoutBtn"),logoutAllBtn=$("logoutAllBtn");if(logoutBtn){logoutBtn.hidden=!user;logoutBtn.disabled=!user;logoutBtn.style.setProperty("display",user?"inline-flex":"none","important");}if(logoutAllBtn){logoutAllBtn.hidden=!user;logoutAllBtn.disabled=!user;logoutAllBtn.style.setProperty("display",user?"inline-flex":"none","important");}
 ["emailForm","passwordForm","deleteAccountForm"].forEach(id=>{$(id).hidden=!user;$(id).style.setProperty("display",user?"grid":"none","important");});
 $("mfaEnableBtn").hidden=!user;$("mfaEnableBtn").style.setProperty("display",user?"inline-flex":"none","important");
 if(s&&$("sessionInfo")){const expiry=s.expires_at?new Date(s.expires_at*1000).toLocaleString("pt-PT"):"não disponível";msg("sessionInfo","Sessão atual ativa · expira: "+expiry);}
 await loadMfa();if($("securityEvents"))await loadEvents();
}
if($("logoutBtn"))$("logoutBtn").addEventListener("click",async()=>{if(!user)return;await logEvent("logout");const r=await db.auth.signOut({scope:"local"});if(r.error){msg("settingsMessage","Não foi possível terminar sessão.");return;}location.href="index.html";});
if($("logoutAllBtn"))$("logoutAllBtn").addEventListener("click",async()=>{if(!user)return;if(!confirm("Queres terminar todas as sessões desta conta em todos os dispositivos?"))return;const r=await db.auth.signOut({scope:"global"});if(r.error){msg("settingsMessage","Não foi possível terminar todas as sessões.");return;}location.href="index.html";});
$("passwordForm").addEventListener("submit",async e=>{
 e.preventDefault();const p=$("newPassword").value,c=$("confirmPassword").value;
 if(p.length<8||!/[A-Za-z]/.test(p)||!/[0-9]/.test(p)){msg("settingsMessage","Usa pelo menos 8 caracteres, incluindo letras e números.");return;}
 if(p!==c){msg("settingsMessage","As palavras-passe não coincidem.");return;}
 msg("settingsMessage","A atualizar…");const r=await db.auth.updateUser({password:p});
 if(r.error){msg("settingsMessage","Não foi possível atualizar a palavra-passe. Tenta novamente.");return;}
 await logEvent("password_changed");msg("settingsMessage","Palavra-passe atualizada com sucesso.");$("passwordForm").reset();
});
$("emailForm").addEventListener("submit",async e=>{
 e.preventDefault();const email=$("newEmail").value.trim();msg("emailMessage","A enviar pedido…");
 const r=await db.auth.updateUser({email});
 if(r.error){msg("emailMessage","Não foi possível pedir a alteração de email. Verifica o endereço e tenta novamente.");return;}
 await logEvent("email_change_requested");msg("emailMessage","Pedido enviado. Confirma a alteração através dos emails de confirmação enviados pelo Supabase.");$("emailForm").reset();
});
async function loadMfa(){
 if(!user){msg("mfaStatus","Inicia sessão para gerir a autenticação de dois fatores.");$("mfaEnableBtn").hidden=true;return;}
 try{
  const {data,error}=await db.auth.mfa.listFactors();if(error)throw error;
  totpFactor=(data?.totp||[]).find(x=>x.status==="verified")||null;
  $("mfaEnableBtn").hidden=!!totpFactor;$("mfaEnableBtn").style.setProperty("display",totpFactor?"none":"inline-flex","important");$("mfaDisable").hidden=!totpFactor;
  msg("mfaStatus",totpFactor?"2FA ativa através de aplicação autenticadora.":"2FA ainda não está ativa.");
 }catch(e){msg("mfaStatus","Não foi possível consultar o estado de 2FA: "+e.message);}
}
$("mfaEnableBtn").addEventListener("click",async()=>{
 msg("mfaMessage","A preparar configuração…");
 try{
  const {data,error}=await db.auth.mfa.enroll({factorType:"totp",friendlyName:"VibeHub"});
  if(error)throw error;pendingFactor=data;
  $("mfaQr").src=data.totp.qr_code;$("mfaSecret").textContent="Chave manual: "+data.totp.secret;
  $("mfaSetup").hidden=false;$("mfaEnableBtn").hidden=true;msg("mfaMessage","Digitaliza o QR code e introduz o código gerado.");
 }catch(e){msg("mfaMessage","Não foi possível iniciar 2FA. Confirma se MFA TOTP está disponível no projeto Supabase.");}
});
$("mfaVerifyForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!pendingFactor)return;msg("mfaMessage","A verificar código…");
 try{
  const challenge=await db.auth.mfa.challenge({factorId:pendingFactor.id});if(challenge.error)throw challenge.error;
  const verified=await db.auth.mfa.verify({factorId:pendingFactor.id,challengeId:challenge.data.id,code:$("mfaCode").value.trim()});
  if(verified.error)throw verified.error;
  await logEvent("mfa_enabled");$("mfaSetup").hidden=true;$("mfaCode").value="";pendingFactor=null;
  msg("mfaMessage","Autenticação de dois fatores ativada.");await loadMfa();
 }catch(e){msg("mfaMessage","Código inválido ou configuração expirada. Tenta novamente.");}
});
$("mfaDisableBtn").addEventListener("click",async()=>{
 if(!totpFactor||!confirm("Queres desativar a autenticação de dois fatores?"))return;
 try{const r=await db.auth.mfa.unenroll({factorId:totpFactor.id});if(r.error)throw r.error;await logEvent("mfa_disabled");msg("mfaMessage","2FA desativada.");await loadMfa();}
 catch(e){msg("mfaMessage","Não foi possível desativar 2FA. Tenta novamente.");}
});
$("deleteAccountForm").addEventListener("submit",async e=>{
 e.preventDefault();if($("deleteConfirm").value.trim()!=="ELIMINAR"){msg("deleteMessage","Escreve ELIMINAR exatamente para confirmar.");return;}
 if(!confirm("Esta ação é permanente e não pode ser revertida. Continuar?"))return;
 msg("deleteMessage","A eliminar a conta…");
 const r=await db.rpc("vh_delete_my_account");
 if(r.error){msg("deleteMessage","A eliminação não foi concluída. Confirma se executaste o ficheiro SQL de funcionalidades de conta.");return;}
 await db.auth.signOut({scope:"local"});location.href="index.html";
});
async function loadEvents(){
 if(!user){$("securityEvents").textContent="Inicia sessão para consultar a atividade de segurança.";return;}const box=$("securityEvents");
 try{
  const {data,error}=await db.from("security_events").select("event_type,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(15);
  if(error)throw error;
  const names={login:"Início de sessão",logout:"Fim de sessão",password_changed:"Palavra-passe alterada",email_change_requested:"Alteração de email pedida",mfa_enabled:"2FA ativada",mfa_disabled:"2FA desativada",account_deleted:"Conta eliminada"};
  box.innerHTML=(data||[]).length?(data||[]).map(x=>'<div class="event-row">'+(names[x.event_type]||"Atividade")+' · '+new Date(x.created_at).toLocaleString("pt-PT")+'</div>').join(""):"Ainda não existem eventos registados.";
 }catch(e){box.textContent="Executa o SQL security-account-features.sql para ativar o registo de eventos.";}
}
init();
})();