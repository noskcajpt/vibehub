document.addEventListener("DOMContentLoaded",async()=>{
 const page=document.body.dataset.page;
 document.querySelectorAll("[data-link]").forEach(a=>{if(a.dataset.link===page)a.classList.add("active")});
 const session=await window.vibeSession?.();
 document.querySelectorAll("#accountLabel").forEach(label=>{
  label.textContent=session?.user?.email || "Não ligado";
 });
 const login=document.getElementById("loginLink");
 if(login) login.hidden=!!session;
 const logout=document.getElementById("logoutBtn");
 if(logout){logout.hidden=!session;logout.addEventListener("click",async()=>{await window.vibeSupabase.auth.signOut();location.href="index.html"})}
});