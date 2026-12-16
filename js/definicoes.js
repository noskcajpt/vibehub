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
if($("logoutAllBtn"))$("logoutAllBtn").addEventListener("click",async()=>{if(!user)return;if(!confirm("Queres terminar todas as sessões desta conta em todos os dispositivos?"))return;const button=$("logoutAllBtn");button.disabled=true;const original=button.textContent;button.textContent="A terminar…";try{const r=await db.auth.signOut({scope:"global"});if(r.error)throw r.error;location.href="index.html";}catch(error){console.warn("Terminar todas as sessões:",error);msg("settingsMessage","Não foi possível terminar todas as sessões. Tenta novamente.");button.disabled=false;button.textContent=original;}});
$("passwordForm").addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]');if(button.disabled)return;
 const p=$("newPassword").value,c=$("confirmPassword").value;
 if(p.length<12||!/[a-z]/.test(p)||!/[A-Z]/.test(p)||!/[0-9]/.test(p)||!/[^A-Za-z0-9]/.test(p)){msg("settingsMessage","Usa 12 ou mais caracteres, incluindo maiúsculas, minúsculas, números e símbolos.");return;}
 if(p!==c){msg("settingsMessage","As palavras-passe não coincidem.");return;}
 button.disabled=true;const original=button.textContent;button.textContent="A atualizar…";msg("settingsMessage","A atualizar…");
 try{
  const r=await db.auth.updateUser({password:p});if(r.error)throw r.error;
  await logEvent("password_changed");msg("settingsMessage","Palavra-passe atualizada com sucesso.");form.reset();
 }catch(error){console.warn("Alteração de palavra-passe:",error);msg("settingsMessage","Não foi possível atualizar a palavra-passe. Tenta novamente.");}
 finally{button.disabled=false;button.textContent=original;}
});
$("emailForm").addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]');if(button.disabled)return;
 const email=$("newEmail").value.trim();if(!email||!$("newEmail").checkValidity()){$("newEmail").reportValidity();return;}
 button.disabled=true;const original=button.textContent;button.textContent="A enviar…";msg("emailMessage","A enviar pedido…");
 try{
  const r=await db.auth.updateUser({email},{emailRedirectTo:window.location.origin+"/editar-definicoes.html"});if(r.error)throw r.error;
  await logEvent("email_change_requested");msg("emailMessage","Pedido enviado. Confirma a alteração através dos emails de confirmação enviados pelo Supabase.");form.reset();
 }catch(error){console.warn("Alteração de email:",error);msg("emailMessage","Não foi possível pedir a alteração de email. Verifica o endereço e tenta novamente.");}
 finally{button.disabled=false;button.textContent=original;}
});
async function loadMfa(){
 if(!user){msg("mfaStatus","Inicia sessão para gerir a proteção da conta.");$("mfaEnableBtn").hidden=true;return;}
 try{
  const {data,error}=await db.auth.mfa.listFactors();if(error)throw error;
  totpFactor=(data?.totp||[]).find(x=>x.status==="verified")||null;
  const status=$("mfaStatus");
  status.classList.toggle("is-active",!!totpFactor);
  status.innerHTML='<span class="vh-mfa-dot"></span><span></span>';
  status.querySelector("span:last-child").textContent=totpFactor?"Proteção ativa · aplicação autenticadora ligada":"Proteção ainda não está ativa";
  $("mfaEnableBtn").hidden=!!totpFactor;
  $("mfaEnableBtn").style.display=totpFactor?"none":"inline-flex";
  $("mfaDisable").hidden=!totpFactor;
 }catch(e){msg("mfaStatus","Não foi possível consultar a proteção. Atualiza a página e tenta novamente.");}
}
$("mfaEnableBtn").addEventListener("click",async()=>{
 const button=$("mfaEnableBtn");button.disabled=true;button.textContent="A preparar…";msg("mfaMessage","");
 try{
  const {data,error}=await db.auth.mfa.enroll({factorType:"totp",friendlyName:"VibeHub"});
  if(error)throw error;
  pendingFactor=data;
  $("mfaQr").src=data.totp.qr_code;
  $("mfaSecret").textContent=data.totp.secret;
  $("mfaSetup").hidden=false;button.hidden=true;
  $("mfaCode").value="";
  $("mfaCode").focus();
  msg("mfaMessage","Configuração iniciada. Conclui os dois passos para ativar a proteção.");
 }catch(e){msg("mfaMessage","Não foi possível iniciar a configuração. Tenta novamente mais tarde.");}
 finally{button.disabled=false;button.textContent="Ativar verificação em dois passos";}
});
function getOtpAuthUri(){
 const secret=pendingFactor?.totp?.secret;if(!secret)return "";
 const label=encodeURIComponent("VibeHub:"+(user?.email||"conta"));
 return "otpauth://totp/"+label+"?secret="+encodeURIComponent(secret)+"&issuer="+encodeURIComponent("VibeHub")+"&algorithm=SHA1&digits=6&period=30";
}
$("mfaCopySecret").addEventListener("click",async()=>{
 const secret=pendingFactor?.totp?.secret;if(!secret)return;
 try{await navigator.clipboard.writeText(secret);msg("mfaMessage","Chave copiada. Na aplicação autenticadora, escolhe adicionar conta por chave de configuração e cola-a. Mantém-na privada.");}
 catch(_){msg("mfaMessage","Copia a chave apresentada e escolhe adicionar conta por chave de configuração na aplicação autenticadora.");}
});
$("mfaOpenApp").addEventListener("click",()=>{
 const uri=getOtpAuthUri();if(!uri)return;
 window.location.href=uri;
});
$("mfaCode").addEventListener("input",e=>{e.target.value=e.target.value.replace(/\D/g,"").slice(0,6);});
$("mfaVerifyForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!pendingFactor)return;
 const code=$("mfaCode").value.trim();if(!/^[0-9]{6}$/.test(code)){msg("mfaMessage","Introduz os seis dígitos apresentados pela aplicação.");return;}
 const button=$("mfaVerifyBtn");button.disabled=true;button.textContent="A confirmar…";msg("mfaMessage","A confirmar o código…");
 try{
  const challenge=await db.auth.mfa.challenge({factorId:pendingFactor.id});if(challenge.error)throw challenge.error;
  const verified=await db.auth.mfa.verify({factorId:pendingFactor.id,challengeId:challenge.data.id,code});
  if(verified.error)throw verified.error;
  await logEvent("mfa_enabled");
  $("mfaSetup").hidden=true;$("mfaCode").value="";pendingFactor=null;
  msg("mfaMessage","Verificação em dois passos ativada com sucesso.");
  await loadMfa();
 }catch(e){msg("mfaMessage","O código não foi aceite ou expirou. Confirma o código atual e tenta novamente.");$("mfaCode").select();}
 finally{button.disabled=false;button.textContent="Confirmar e ativar";}
});
$("mfaCancelBtn").addEventListener("click",async()=>{
 if(pendingFactor){
  try{await db.auth.mfa.unenroll({factorId:pendingFactor.id});}catch(e){console.warn("Não foi possível cancelar o fator pendente:",e.message);}
 }
 pendingFactor=null;$("mfaSetup").hidden=true;$("mfaQr").removeAttribute("src");$("mfaSecret").textContent="";$("mfaCode").value="";
 $("mfaEnableBtn").hidden=!!totpFactor;$("mfaEnableBtn").style.display=totpFactor?"none":"inline-flex";
 msg("mfaMessage","Configuração cancelada.");
});
$("mfaDisableBtn").addEventListener("click",async()=>{
 if(!totpFactor||!confirm("Queres desativar a verificação em dois passos nesta conta?"))return;
 const button=$("mfaDisableBtn");button.disabled=true;button.textContent="A desativar…";
 try{
  const r=await db.auth.mfa.unenroll({factorId:totpFactor.id});if(r.error)throw r.error;
  await logEvent("mfa_disabled");msg("mfaMessage","Verificação em dois passos desativada.");await loadMfa();
 }catch(e){msg("mfaMessage","Não foi possível desativar. Poderá ser necessário confirmar primeiro a sessão com um código de verificação.");}
 finally{button.disabled=false;button.textContent="Desativar verificação em dois passos";}
});
$("deleteAccountForm").addEventListener("submit",async e=>{
 e.preventDefault();const button=$("deleteAccountForm").querySelector('button[type="submit"]');if(button.disabled)return;if($("deleteConfirm").value.trim()!=="ELIMINAR"){msg("deleteMessage","Escreve ELIMINAR exatamente para confirmar.");return;}
 if(!confirm("Esta ação é permanente e não pode ser revertida. Continuar?"))return;
 const original=button.textContent;button.disabled=true;button.textContent="A eliminar…";msg("deleteMessage","A eliminar a conta…");
 try{
  const {data,error}=await db.functions.invoke("delete-my-account",{body:{}});
  if(error)throw error;
  if(!data?.success)throw new Error(data?.error||"A eliminação não foi concluída.");
  await db.auth.signOut({scope:"local"});
  location.href="index.html";
 }catch(error){
  console.error("Eliminação da conta:",error);
  msg("deleteMessage",error?.context?.error||error?.message||"Não foi possível eliminar a conta. Os ficheiros não foram removidos se a operação não foi concluída.");
 }finally{button.disabled=false;button.textContent=original;}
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