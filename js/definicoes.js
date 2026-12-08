(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);let user=null;
async function init(){const s=await window.vibeSession();user=s?.user||null;$("settingsEmail").textContent=user?.email||"Não tens sessão iniciada.";$("passwordForm").hidden=!user;$("logoutBtn").disabled=!user;}
$("logoutBtn").addEventListener("click",async()=>{if(!user)return;const r=await db.auth.signOut();if(r.error){$("settingsMessage").textContent=r.error.message;return;}location.href="index.html";});
$("passwordForm").addEventListener("submit",async e=>{e.preventDefault();const p=$("newPassword").value,c=$("confirmPassword").value,msg=$("settingsMessage");if(p.length<6){msg.textContent="A palavra-passe deve ter pelo menos 6 caracteres.";return;}if(p!==c){msg.textContent="As palavras-passe não coincidem.";return;}const r=await db.auth.updateUser({password:p});if(r.error){msg.textContent="Não foi possível atualizar: "+r.error.message;return;}msg.textContent="Palavra-passe atualizada."; $("passwordForm").reset();});
init();
})();