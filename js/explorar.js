(()=>{
const db=window.vibeSupabase;
let user=null,profiles=[];
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const name=p=>p.display_name||p.name||p.username||"Utilizador";
const safeAvatar=value=>{
 try{
  const url=new URL(String(value||""),location.origin);
  if(url.protocol!=="https:"||url.hostname!=="nxurfosepxatjsbfqnks.supabase.co")return "";
  if(!url.pathname.startsWith("/storage/v1/object/public/media/"))return "";
  return url.href;
 }catch{return "";}
};
const avatar=p=>{
 const url=safeAvatar(p.avatar_url);
 return url?'<img src="'+esc(url)+'" alt="">':esc(name(p).trim().split(/\\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()||"V");
};
function render(){
 const q=$("searchInput").value.trim().toLowerCase();
 const results=$("exploreResults");
 if(!q){results.innerHTML="";return;}
 const people=profiles.filter(p=>(name(p)+" "+(p.username||"")).toLowerCase().includes(q));
 results.innerHTML=people.length
  ? people.map(p=>'<a class="result-card person-result" href="perfil.html?id='+encodeURIComponent(p.id)+'" aria-label="Abrir perfil de '+esc(name(p))+'"><span class="avatar">'+avatar(p)+'</span><strong>'+esc(name(p))+'</strong></a>').join("")
  : '<div class="empty">Não foram encontrados resultados.</div>';
}
async function init(){
 const results=$("exploreResults");
 results.innerHTML="";
 if(!db){$("exploreNotice").textContent="Não foi possível ligar à base de dados.";return;}
 const session=await window.vibeSession();
 user=session?.user||null;
 if(!user){$("exploreNotice").textContent="Inicia sessão na aplicação principal para pesquisar pessoas.";return;}
 const pr=await db.from("profiles").select("id,display_name,name,username,avatar_url").limit(500);
 if(pr.error){$("exploreNotice").textContent="Não foi possível carregar as pessoas. Verifica as permissões da tabela de perfis.";return;}
 profiles=pr.data||[];
 render();
}
$("searchForm").addEventListener("submit",e=>{e.preventDefault();render();});
$("searchInput").addEventListener("input",render);
init().catch(e=>{$("exploreResults").innerHTML="";$("exploreNotice").textContent="Não foi possível carregar a pesquisa. Atualiza a página e tenta novamente.";console.error("VibeHub explorar:",e);});
})();