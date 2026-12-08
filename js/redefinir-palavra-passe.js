(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);
$("resetForm").addEventListener("submit",async e=>{
 e.preventDefault();const p=$("newPassword").value,c=$("confirmPassword").value,msg=$("resetMessage");
 if(p.length<8||!/[A-Za-z]/.test(p)||!/[0-9]/.test(p)){msg.textContent="Usa pelo menos 8 caracteres, incluindo letras e números.";return;}
 if(p!==c){msg.textContent="As palavras-passe não coincidem.";return;}
 msg.textContent="A atualizar…";
 const {error}=await db.auth.updateUser({password:p});
 if(error){msg.textContent="O link pode ter expirado. Pede um novo email de recuperação.";return;}
 msg.textContent="Palavra-passe atualizada. Já podes entrar no VibeHub.";
 $("resetForm").reset();
});
})();