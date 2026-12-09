(() => {
  const page = document.body.dataset.page || (location.pathname.endsWith("/") || location.pathname.endsWith("index.html") ? "home" : "");
  const supported = ["home","explorar","criar","mensagens","notificacoes","perfil","monetizacao","definicoes","admin","premium"];
  if (!supported.includes(page)) return;

  const icons = {
    home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5M9 21v-6h6v6"/>',
    search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
    plus:'<path d="M12 4v16M4 12h16"/>',
    chat:'<path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.6-.8L4 20l1.2-3.8A7.2 7.2 0 0 1 4 11.5 7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 7.5Z"/>',
    bell:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    user:'<circle cx="12" cy="8" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>',
    crown:'<path d="m2 8 5 4 5-8 5 8 5-4-2 12H4L2 8Z"/><path d="M4 21h16"/>',
    gear:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z"/>',
    shield:'<path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/>',
    logout:'<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>'
  };
  const svg = name => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(icons[name]||'')+'"/></svg>';
  const main = [
    ["home","index.html","home","Início"],
    ["explorar","explorar.html","search","Explorar"],
    ["criar","criar.html","plus","Criar"],
    ["mensagens","mensagens.html","chat","Mensagens"],
    ["notificacoes","notificacoes.html","bell","Notificações"]
  ];
  const shortcuts = [
    ["monetizacao","monetizacao.html","crown","Monetização"],
    ["definicoes","definicoes.html","gear","Definições"],
    ["admin","admin.html","shield","Área de moderação"]
  ];
  let bar=document.querySelector("aside.side");
  if(!bar){bar=document.createElement("aside");document.body.insertBefore(bar,document.body.firstChild);}
  bar.className="side vh-glass-sidebar";
  bar.setAttribute("aria-label","Navegação principal");
  const link=p=>'<a class="row vh-item" data-page-link="'+p[0]+'" data-tip="'+p[3]+'" href="'+p[1]+'"><span class="ic">'+svg(p[2])+'</span><span class="txt">'+p[3]+'</span></a>';
  bar.innerHTML=
    '<div class="vh-brand row"><span class="ic"><span class="vh-mark">V</span></span><span class="txt"><b>VibeHub</b><small>A tua comunidade</small></span></div>'+
    '<button class="vh-toggle" type="button" aria-label="Recolher menu" title="Recolher menu">‹</button>'+
    '<label class="row vh-search" data-tip="Pesquisar páginas"><span class="ic">'+svg("search")+'</span><input id="vhNavSearch" type="search" placeholder="Pesquisar páginas…" aria-label="Pesquisar páginas"><kbd>Ctrl K</kbd></label>'+
    '<div class="vh-scroll"><nav class="vh-nav" aria-label="Páginas"><h6>PRINCIPAL</h6>'+main.map(link).join("")+
    '<div class="vh-nav-divider"></div><h6>ATALHOS</h6>'+shortcuts.map(link).join("")+
    '<div class="vh-pill" aria-hidden="true"></div></nav></div>'+
    '<button class="row vh-account" type="button" data-tip="O meu perfil" aria-label="Abrir o meu perfil"><span class="ic"><span class="vh-avatar">V</span></span></button>'+
    '<button class="row vh-logout" type="button" data-tip="Terminar sessão"><span class="ic">'+svg("logout")+'</span><span class="txt">Terminar sessão</span></button>';

  const items=[...bar.querySelectorAll(".vh-item")];
  const adminLink=bar.querySelector('[data-page-link="admin"]');
  const db=window.vibeSupabase;
  const refreshAccess=async()=>{
    try{
      const session=await window.vibeSession?.();
      if(!session?.user||!db){adminLink.hidden=true;return;}
      const [a,m]=await Promise.all([db.rpc("vh_is_admin"),db.rpc("vh_is_moderator")]);
      adminLink.hidden=!(a.data===true||m.data===true);
    }catch(_){adminLink.hidden=true;}
  };
  refreshAccess();

  const messageLink=bar.querySelector('[data-page-link="mensagens"]');
  if(messageLink){
    const dot=document.createElement("span");dot.className="vh-message-dot";dot.setAttribute("aria-label","Mensagens não lidas");dot.hidden=true;messageLink.appendChild(dot);
    const refreshMessageDot=async()=>{
      try{
        const session=await window.vibeSession?.();const user=session?.user;
        if(!db||!user){dot.hidden=true;return;}
        const {data,error}=await db.from("notifications").select("id").eq("user_id",user.id).eq("type","message").eq("is_read",false).limit(1);
        dot.hidden=!!error||!(data&&data.length);
      }catch(_){dot.hidden=true;}
    };
    refreshMessageDot();
    window.addEventListener("vh:messages-read",refreshMessageDot);
    window.addEventListener("focus",refreshMessageDot);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshMessageDot();});
    window.setInterval(refreshMessageDot,30000);
  }

  const account=bar.querySelector(".vh-account");
  const accountAvatar=bar.querySelector(".vh-avatar");
  const refreshAccountAvatar=async()=>{
    try{
      const session=await window.vibeSession?.();
      if(!session?.user||!db){accountAvatar.textContent="V";return;}
      const {data}=await db.from("profiles").select("display_name,name,username,avatar_url").eq("id",session.user.id).maybeSingle();
      const label=data?.display_name||data?.name||data?.username||"V";
      accountAvatar.innerHTML=data?.avatar_url?'<img src="'+String(data.avatar_url).replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'" alt="">':String(label).trim().split(/\\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
    }catch(_){accountAvatar.textContent="V";}
  };
  refreshAccountAvatar();
  window.addEventListener("vh:profile-updated",refreshAccountAvatar);
  account.addEventListener("click",()=>{
    if(typeof window.openMyProfile==="function") window.openMyProfile();
    else location.href="perfil.html";
  });
  const pill=bar.querySelector(".vh-pill"),tip=document.createElement("div");tip.className="vh-tip";tip.setAttribute("role","tooltip");document.body.appendChild(tip);
  let active=items.find(a=>a.dataset.pageLink===page)||null;
  const movePill=()=>{if(!active||active.hidden){pill.style.opacity="0";return;}pill.style.transform="translateY("+active.offsetTop+"px)";pill.style.opacity="1";};
  const setMini=mini=>{
    bar.classList.toggle("mini",mini);document.body.classList.toggle("vh-nav-mini",mini);
    bar.querySelector(".vh-toggle").textContent=mini?"›":"‹";
    bar.querySelector(".vh-toggle").setAttribute("aria-label",mini?"Expandir menu":"Recolher menu");
    tip.style.opacity="0";requestAnimationFrame(movePill);
  };
  bar.querySelector(".vh-toggle").addEventListener("click",()=>{setMini(!bar.classList.contains("mini"));bar.dataset.userExpanded=bar.classList.contains("mini")?"":"1";});
  items.forEach(a=>{if(a===active)a.classList.add("current");a.addEventListener("click",()=>{active=a;items.forEach(x=>x.classList.toggle("current",x===a));movePill();});});
  const input=bar.querySelector("#vhNavSearch");
  input.addEventListener("input",()=>{const q=input.value.trim().toLocaleLowerCase("pt-PT");items.forEach(a=>{a.hidden=!a.dataset.tip.toLocaleLowerCase("pt-PT").includes(q);});movePill();});
  bar.querySelector(".vh-search").addEventListener("click",()=>{if(bar.classList.contains("mini")){setMini(false);input.focus();}});
  bar.querySelectorAll("[data-tip]").forEach(el=>{
    el.addEventListener("mouseenter",()=>{if(!bar.classList.contains("mini"))return;const r=el.getBoundingClientRect();tip.textContent=el.dataset.tip;tip.style.left=(r.right+12)+"px";tip.style.top=(r.top+r.height/2)+"px";tip.style.opacity="1";});
    el.addEventListener("mouseleave",()=>tip.style.opacity="0");
  });
  bar.querySelector(".vh-logout").addEventListener("click",async()=>{
    if(!db)return;const result=await db.auth.signOut({scope:"local"});if(!result.error)location.href="index.html";
  });
  document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setMini(false);input.focus();}});
  document.querySelectorAll("nav.bottom,nav.vibe-bottom-nav").forEach(n=>n.remove());
  const syncResponsiveNav=()=>{
    if(!bar.dataset.userExpanded)setMini(window.innerWidth<=760);
  };
  syncResponsiveNav();
  window.addEventListener("resize",syncResponsiveNav);
  requestAnimationFrame(()=>requestAnimationFrame(movePill));
})();