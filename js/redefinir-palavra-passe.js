(()=>{
const db=window.vibeSupabase,$=id=>document.getElementById(id);
$("resetForm").addEventListener("submit",async e=>{
 e.preventDefault();const p=$("newPassword").value,c=$("confirmPassword").value,msg=$("resetMessage");
 if(p.length<12||!/[A-Z]/.test(p)||!/[a-z]/.test(p)||!/[0-9]/.test(p)||!/[^A-Za-z0-9]/.test(p)){msg.textContent="Usa pelo menos 12 caracteres, com maiúscula, minúscula, número e símbolo.";return;}
 if(p!==c){msg.textContent="As palavras-passe não coincidem.";return;}
 msg.textContent="A atualizar…";
 const {error}=await db.auth.updateUser({password:p});
 if(error){msg.textContent="O link pode ter expirado. Pede um novo email de recuperação.";return;}
 msg.textContent="Palavra-passe atualizada. Por segurança, termina a sessão e volta a entrar.";
 $("resetForm").reset();
 const out=await db.auth.signOut({scope:"global"});
 if(out.error){msg.textContent="Palavra-passe atualizada, mas não foi possível terminar todas as sessões. Termina-as nas definições.";return;}
 setTimeout(()=>location.href="index.html",1200);
});
})();