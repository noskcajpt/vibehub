(async () => {
  const requestedView = new URLSearchParams(location.search).get("view");
  const page = requestedView === "criar" ? "criar" : (document.body.dataset.page || (location.pathname.endsWith("/") || location.pathname.endsWith("index.html") ? "home" : ""));
  const supported = ["home","explorar","criar","mensagens","notificacoes","curtidas","perfil","monetizacao","definicoes","admin","premium","privacidade","termos","regras","redefinir","contas"];
  const authClient = window.vibeSupabase;
  if (authClient?.auth?.onAuthStateChange) {
    authClient.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        document.querySelectorAll(".vh-home-nav-toggle, aside.vh-glass-sidebar, .tabs.home-only, nav.bottom, nav.vibe-bottom-nav, .vh-tip").forEach(el => el.remove());
        document.body.classList.remove("vh-home-nav-open", "vh-nav-mini");
        document.documentElement.style.overflow = "";
        document.body.style.position = ""; document.body.style.top = "";
        document.body.style.left = ""; document.body.style.right = ""; document.body.style.width = "";
      }
    });
  }
  if (!supported.includes(page)) return;

  // A navegação e os separadores do feed só existem com uma sessão autenticada.
  // Isto impede que o botão flutuante e a barra "Para ti" fiquem visíveis após logout.
  let activeSession = null;
  try {
    if (typeof window.vibeSession === "function") activeSession = await window.vibeSession();
    else if (window.vibeSupabase?.auth) {
      const sessionResult = await window.vibeSupabase.auth.getSession();
      activeSession = sessionResult.data?.session || null;
    }
  } catch (_) { activeSession = null; }
  if (!activeSession?.user) {
    document.querySelectorAll(".vh-home-nav-toggle, aside.vh-glass-sidebar, .tabs.home-only, nav.bottom, nav.vibe-bottom-nav").forEach(el => el.remove());
    document.body.classList.remove("vh-home-nav-open", "vh-nav-mini");
    return;
  }

  const icons = {
    home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5M9 21v-6h6v6"/>',
    search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
    plus:'<path d="M12 4v16M4 12h16"/>',
    chat:'<path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.6-.8L4 20l1.2-3.8A7.2 7.2 0 0 1 4 11.5 7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 7.5Z"/>',
    bell:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    heart:'<path d="M20.8 8.8c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.8 4.8 0 0 1 12 6.4a4.8 4.8 0 0 1 8.8 2.4Z"/>',
    user:'<circle cx="12" cy="8" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>',
    crown:'<path d="m2 8 5 4 5-8 5 8 5-4-2 12H4L2 8Z"/><path d="M4 21h16"/>',
    gear:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z"/>',
    shield:'<path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/>',
    logout:'<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>'
  };
  const svg = name => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke">'+(icons[name]||'<circle cx="12" cy="12" r="8"/>')+'</svg>';
  const main = [
    ["perfil","perfil.html","user","Perfil"],
    ["home","index.html","home","Início"],
    ["explorar","explorar.html","search","Explorar"],
    ["criar","index.html?view=criar","plus","Criar"],
    ["mensagens","mensagens.html","chat","Mensagens"],
    ["notificacoes","notificacoes.html","bell","Notificações"],
    ["curtidas","curtidas.html","heart","Publicações curtidas"]
  ];
  const shortcuts = [
    ["monetizacao","monetizacao.html","crown","Monetização"],
    ["premium","#","crown","Premium"],
    ["definicoes","definicoes.html","gear","Definições"],
    ["admin","admin.html","shield","Área de moderação"],
    ["regras","regras.html","shield","Regras da Comunidade"]
  ];
  let bar=document.querySelector("aside.side");
  if(!bar){bar=document.createElement("aside");document.body.insertBefore(bar,document.body.firstChild);}
  bar.className="side vh-glass-sidebar";
  bar.setAttribute("aria-label","Navegação principal");

  let homeScrollY = 0;
  const lockHomeBackground = () => {
    homeScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = "-" + homeScrollY + "px";
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
  };
  const unlockHomeBackground = () => {
    document.documentElement.style.overflow = "";
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    window.scrollTo(0, homeScrollY);
  };
  const link=p=>'<a class="row vh-item'+(p[0]==="premium"?" vh-coming-soon":"") +'" data-page-link="'+p[0]+'" data-tip="'+p[3]+'" href="'+p[1]+'" '+(p[0]==="premium"?'aria-disabled="true" tabindex="0" title="Em desenvolvimento" style="opacity:.45;filter:grayscale(1);cursor:default"':'')+'><span class="ic">'+svg(p[2])+'</span><span class="txt">'+p[3]+'</span>'+(p[0]==="notificacoes"?'<span class="vh-notification-count" id="vhNotificationCount" hidden aria-label="Notificações não lidas"></span>':'')+'</a>';

  bar.innerHTML=
    '<div class="vh-brand row"><span class="ic"><span class="vh-mark">V</span></span><span class="txt"><b>VibeHub</b><small>A tua comunidade</small></span></div>'+
    '<button class="vh-toggle" type="button" aria-label="Recolher menu" title="Recolher menu">‹</button>'+
    '<label class="row vh-search" data-tip="Pesquisar páginas"><span class="ic">'+svg("search")+'</span><input id="vhNavSearch" type="search" placeholder="Pesquisar páginas…" aria-label="Pesquisar páginas"><kbd>Ctrl K</kbd></label>'+
    '<div class="vh-scroll"><nav class="vh-nav" aria-label="Páginas"><h6>PRINCIPAL</h6>'+main.map(link).join("")+
    '<div class="vh-nav-divider"></div><h6>ATALHOS</h6>'+shortcuts.map(link).join("")+
    '<div class="vh-pill" aria-hidden="true"></div></nav></div>'+

    '<button class="row vh-logout" type="button" data-tip="Mudar de conta"><span class="ic">'+svg("logout")+'</span><span class="txt">Mudar de conta</span></button>';

  // Contador de notificações não lidas, sincronizado em tempo real e respeitando preferências.
  const notificationBadge=bar.querySelector("#vhNotificationCount");
  if(notificationBadge&&window.vibeSupabase&&activeSession?.user){
    const notificationLink=notificationBadge.closest(".vh-item");
    if(notificationLink)notificationLink.style.position="relative";
    notificationBadge.style.cssText="position:absolute;left:29px;top:3px;min-width:17px;height:17px;padding:0 4px;border-radius:999px;background:#a855f7;color:#fff;font:700 10px/17px system-ui;text-align:center;box-sizing:border-box;z-index:2;";
    const notificationDb=window.vibeSupabase;
    const notificationUser=activeSession.user;
    let notificationChannel=null;
    let navNotificationPreferences={likes:true,comments:true,follows:true,messages:true,mentions:true};
    const navNotificationCategory=n=>{
      const text=String(n?.message||n?.content||n?.title||"").toLowerCase();
      const type=String(n?.type||"").toLowerCase();
      if(type==="message"||text.includes("mensag"))return "messages";
      if(type==="follow"||text.includes("segui")||text.includes("follow"))return "follows";
      if(text.includes("mencion")||text.includes("@"))return "mentions";
      if(text.includes("coment"))return "comments";
      if(text.includes("gosto")||text.includes("like")||text.includes("curti"))return "likes";
      return "general";
    };
    const navNotificationEnabled=n=>navNotificationPreferences[navNotificationCategory(n)]!==false;
    const updateNotificationBadge=async()=>{
      let count=0,offset=0,batchSize=500;
      while(true){
        const result=await notificationDb.from("notifications")
          .select("id,message,content,title,type")
          .eq("user_id",notificationUser.id)
          .eq("is_read",false)
          .range(offset,offset+batchSize-1);
        if(result.error)return;
        const batch=result.data||[];
        count+=batch.filter(navNotificationEnabled).length;
        if(batch.length<batchSize)break;
        offset+=batchSize;
      }
      notificationBadge.hidden=count===0;
      notificationBadge.textContent=count>99?"99+":String(count);
      notificationBadge.title=count+" notificações não lidas";
      notificationBadge.setAttribute("aria-label",count+" notificações não lidas");
    };
    (async()=>{
      const settings=await notificationDb.from("account_settings").select("notification_preferences").eq("user_id",notificationUser.id).maybeSingle();
      if(!settings.error)navNotificationPreferences={...navNotificationPreferences,...(settings.data?.notification_preferences||{})};
      await updateNotificationBadge();
      notificationChannel=notificationDb.channel("vh-nav-notifications-"+notificationUser.id)
        .on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"user_id=eq."+notificationUser.id},()=>updateNotificationBadge())
        .subscribe();
    })();
    window.addEventListener("pagehide",()=>{if(notificationChannel)notificationDb.removeChannel(notificationChannel);},{once:true});
  }

  // Na página inicial, remover por completo a seta antiga de recolher/expandir.
  bar.querySelector(".vh-toggle")?.remove();

  // Em todas as páginas, a navegação original abre como camada sobreposta através do botão flutuante.
  const homeNavToggle = document.createElement("button");
  if (homeNavToggle) {
    homeNavToggle.type = "button";
    homeNavToggle.className = "vh-home-nav-toggle";
    homeNavToggle.setAttribute("aria-label", "Abrir navegação");
    homeNavToggle.setAttribute("aria-expanded", "false");
    homeNavToggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
    document.body.appendChild(homeNavToggle);
    document.body.classList.remove("vh-home-nav-open");
    // O botão pode ser arrastado para qualquer ponto visível do ecrã.
    let dragStart = null;
    let dragged = false;
    const savedPosition = (() => {
      try { return JSON.parse(localStorage.getItem("vh-home-nav-button-position") || "null"); }
      catch (_) { return null; }
    })();
    const placeToggle = (x, y, save = false) => {
      const maxX = Math.max(0, window.innerWidth - homeNavToggle.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - homeNavToggle.offsetHeight);
      const left = Math.min(maxX, Math.max(0, x));
      const top = Math.min(maxY, Math.max(0, y));
      homeNavToggle.style.setProperty("left", left + "px", "important");
      homeNavToggle.style.setProperty("top", top + "px", "important");
      homeNavToggle.style.setProperty("right", "auto", "important");
      homeNavToggle.style.setProperty("bottom", "auto", "important");
      if (save) {
        try { localStorage.setItem("vh-home-nav-button-position", JSON.stringify({left, top})); } catch (_) {}
      }
    };
    if (savedPosition && Number.isFinite(savedPosition.left) && Number.isFinite(savedPosition.top)) {
      requestAnimationFrame(() => placeToggle(savedPosition.left, savedPosition.top));
    }
    homeNavToggle.addEventListener("pointerdown", event => {
      if (event.button !== undefined && event.button !== 0) return;
      const rect = homeNavToggle.getBoundingClientRect();
      dragStart = {x:event.clientX, y:event.clientY, left:rect.left, top:rect.top};
      dragged = false;
      homeNavToggle.setPointerCapture?.(event.pointerId);
    });
    homeNavToggle.addEventListener("pointermove", event => {
      if (!dragStart) return;
      const dx = event.clientX - dragStart.x;
      const dy = event.clientY - dragStart.y;
      if (!dragged && Math.hypot(dx, dy) < 7) return;
      dragged = true;
      placeToggle(dragStart.left + dx, dragStart.top + dy, false);
    });
    const finishDrag = () => {
      if (!dragStart) return;
      if (dragged) {
        const rect = homeNavToggle.getBoundingClientRect();
        placeToggle(rect.left, rect.top, true);
        homeNavToggle.dataset.dragged = "1";
      }
      dragStart = null;
    };
    homeNavToggle.addEventListener("pointerup", finishDrag);
    homeNavToggle.addEventListener("pointercancel", finishDrag);
    homeNavToggle.addEventListener("click", event => {
      if (homeNavToggle.dataset.dragged === "1") {
        event.preventDefault();
        event.stopImmediatePropagation();
        delete homeNavToggle.dataset.dragged;
      }
    }, true);
    window.addEventListener("resize", () => {
      const rect = homeNavToggle.getBoundingClientRect();
      placeToggle(rect.left, rect.top, true);
    });

    homeNavToggle.addEventListener("click", () => {
      const open = !document.body.classList.contains("vh-home-nav-open");
      if (open) {
        document.body.classList.add("vh-home-nav-open");
        lockHomeBackground();
      } else {
        closeHomeNav();
      }
      homeNavToggle.setAttribute("aria-expanded", String(open));
      homeNavToggle.setAttribute("aria-label", open ? "Fechar navegação" : "Abrir navegação");
      if (open) {
        bar.dataset.userExpanded = "1";
        bar.classList.remove("mini","vh-nav-idle");
        bar.style.setProperty("width","230px","important");
        document.body.classList.remove("vh-nav-mini");
        showNav();
      }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && document.body.classList.contains("vh-home-nav-open")) {
        closeHomeNav();
      }
    });
  }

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

  // Qualquer destino escolhido na navegação fecha primeiro o menu da página inicial.
  items.forEach(item=>{
    item.addEventListener("click",event=>{
      if(item.dataset.pageLink==="premium"){event.preventDefault();event.stopPropagation();return;}
      closeHomeNav();
      if(item.dataset.pageLink==="mensagens"){
        event.preventDefault();
        window.location.assign(new URL("mensagens.html",window.location.href).href);
      }
    });
  });
  const pill=bar.querySelector(".vh-pill"),tip=document.createElement("div");tip.className="vh-tip";tip.setAttribute("role","tooltip");document.body.appendChild(tip);
  let active=items.find(a=>a.dataset.pageLink===page)||null;
  const movePill=()=>{if(!active||active.hidden){pill.style.opacity="0";return;}pill.style.transform="translateY("+active.offsetTop+"px)";pill.style.opacity="1";};
  let navIdleTimer=null;
  const showNav=()=>{
    bar.classList.remove("vh-nav-idle");
    if(navIdleTimer)clearTimeout(navIdleTimer);
    navIdleTimer=window.setTimeout(()=>{
      closeHomeNav();
      bar.classList.remove("vh-nav-idle","mini");
      bar.style.setProperty("width","230px","important");
      document.body.classList.remove("vh-nav-mini");
    },10000);
  };
  // Só a interação direta com a própria barra a faz reaparecer.
  ["pointerdown","touchstart","click","keydown","focusin","input"].forEach(evt=>{
    bar.addEventListener(evt,showNav,{passive:true});
  });
  const closeHomeNav=()=>{
    if(!document.body.classList.contains("vh-home-nav-open"))return;
    document.body.classList.remove("vh-home-nav-open");
    unlockHomeBackground();
    homeNavToggle?.setAttribute("aria-expanded","false");
    homeNavToggle?.setAttribute("aria-label","Abrir navegação");
    if(navIdleTimer)clearTimeout(navIdleTimer);
  };
  {
    document.addEventListener("pointerdown",event=>{
      if(document.body.classList.contains("vh-home-nav-open") && !bar.contains(event.target)){
        closeHomeNav();
      }
    },{passive:true});
    document.addEventListener("keydown",event=>{
      if(document.body.classList.contains("vh-home-nav-open"))showNav();
    },{passive:true});
  }
  showNav();
  const setMini=mini=>{
    bar.classList.toggle("mini",mini);bar.style.setProperty("width",mini?"58px":"230px","important");document.body.classList.toggle("vh-nav-mini",mini);
    const legacyToggle=bar.querySelector(".vh-toggle");
    if(legacyToggle){legacyToggle.textContent=mini?"›":"‹";legacyToggle.setAttribute("aria-label",mini?"Expandir menu":"Recolher menu");}
    tip.style.opacity="0";requestAnimationFrame(movePill);
  };
  bar.querySelector(".vh-toggle")?.addEventListener("click",()=>{setMini(!bar.classList.contains("mini"));bar.dataset.userExpanded=bar.classList.contains("mini")?"":"1";});
  items.forEach(a=>{if(a===active)a.classList.add("current");a.addEventListener("click",()=>{active=a;items.forEach(x=>x.classList.toggle("current",x===a));movePill();});});
  const input=bar.querySelector("#vhNavSearch");
  const searchBox=bar.querySelector(".vh-search");
  const results=document.createElement("div");
  results.className="vh-search-results";
  results.hidden=true;
  results.setAttribute("role","listbox");
  searchBox.insertAdjacentElement("afterend",results);

  const pageFiles=["index.html","explorar.html","criar.html","mensagens.html","notificacoes.html","curtidas.html","perfil.html","monetizacao.html","definicoes.html","admin.html","premium.html","privacidade.html","termos.html","regras.html","redefinir-palavra-passe.html"];
  const pageNames={"index.html":"Início","explorar.html":"Explorar","criar.html":"Criar","mensagens.html":"Mensagens","notificacoes.html":"Notificações","curtidas.html":"Publicações curtidas","perfil.html":"Perfil","monetizacao.html":"Monetização","#":"Premium","definicoes.html":"Definições","admin.html":"Área de moderação","premium.html":"Premium","privacidade.html":"Privacidade","termos.html":"Termos","regras.html":"Regras da Comunidade","redefinir-palavra-passe.html":"Redefinir palavra-passe"};
  const aliases={"administracao":["área de moderação","admin","moderação","painel de administração"],"administração":["área de moderação","admin","moderação"],"moderar":["área de moderação","moderação","admin"],"mensagem":["mensagens","chat"],"conversa":["mensagens","chat"],"pesquisa":["pesquisar","explorar"],"publicar":["criar","publicação"],"configuração":["definições","configurações"],"configuracao":["definições","configurações"],"conta":["perfil","definições"],"curtidas":["publicações curtidas","gostos","likes"],"gostos":["publicações curtidas","curtidas"]};
  const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-PT").replace(/[^a-z0-9]+/g," ").trim();
  const editDistance=(a,b)=>{if(Math.abs(a.length-b.length)>2)return 3;let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const cur=[i];for(let j=1;j<=b.length;j++)cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=cur;}return prev[b.length];};
  const pageCache=new Map();
  let searchTimer=null;
  const getLabel=el=>normalize(el.getAttribute("data-search")||el.getAttribute("aria-label")||el.getAttribute("title")||el.getAttribute("data-tip")||el.value||el.innerText||el.textContent);
  const collectCurrent=()=>{
    const found=[];
    document.querySelectorAll("button,a,[role=button],input[type=button],input[type=submit]").forEach(el=>{
      if(el.closest(".vh-search-results")||el.hidden||el.disabled)return;
      const label=getLabel(el);if(!label||label.length<2)return;
      found.push({label,raw:(el.getAttribute("data-search")||el.getAttribute("aria-label")||el.getAttribute("title")||el.innerText||el.textContent).trim(),page:location.pathname.split("/").pop()||"index.html",current:true,element:el});
    });
    return found;
  };
  const loadPageIndex=async()=>{
    await Promise.all(pageFiles.map(async file=>{
      if(pageCache.has(file))return;
      try{
        const response=await fetch(file,{cache:"no-cache"});if(!response.ok)return;
        const html=await response.text();const doc=new DOMParser().parseFromString(html,"text/html");
        const entries=[];
        doc.querySelectorAll("button,a,[role=button],input[type=button],input[type=submit]").forEach(el=>{
          if(el.closest(".vh-search-results")||el.hidden||el.disabled)return;
          const raw=el.getAttribute("data-search")||el.getAttribute("aria-label")||el.getAttribute("title")||el.innerText||el.textContent||el.value||"";
          const label=normalize(raw);if(!label||label.length<2)return;
          entries.push({label,raw:String(raw).replace(/\s+/g," ").trim(),page:file,current:false});
        });
        pageCache.set(file,entries);
      }catch(_){}
    }));
  };
  const scoreEntry=(entry,terms)=>{
    const text=entry.label;
    let score=0;
    for(const term of terms){
      if(!term)continue;
      if(text.includes(term))score+=10;
      else{
        const aliasKeys=Object.keys(aliases).filter(key=>{const d=editDistance(term,normalize(key));return d===0||(term.length>=7&&d<=1)||(term.length>=10&&d<=2);});const expanded=[term,...aliasKeys.flatMap(key=>aliases[key].map(normalize))];
        let best=0;
        for(const candidate of expanded){
          if(text.includes(candidate)){best=Math.max(best,8);continue;}
          for(const word of text.split(" ")){const d=editDistance(candidate,word);if(d<=1&&candidate.length>=5)best=Math.max(best,5);else if(d<=2&&candidate.length>=8)best=Math.max(best,3);}
        }
        score+=best;
      }
    }
    return score;
  };
  const showResults=async()=>{
    const query=normalize(input.value);
    items.forEach(a=>{a.hidden=!!query&&!normalize(a.dataset.tip).includes(query);});
    results.replaceChildren();
    if(!query){results.hidden=true;movePill();return;}
    await loadPageIndex();
    const all=[...collectCurrent(),...pageFiles.flatMap(file=>pageCache.get(file)||[]),...pageFiles.map(file=>({label:normalize(pageNames[file]||file),raw:pageNames[file]||file,page:file,current:false,isPage:true}))];
    const terms=query.split(" ").filter(Boolean);
    const unique=new Map();
    all.forEach(entry=>{
      const key=entry.page+"|"+entry.label;
      const score=scoreEntry(entry,terms);
      if(score>0&&(!unique.has(key)||score>unique.get(key).score))unique.set(key,{...entry,score});
    });
    const ranked=[...unique.values()].sort((a,b)=>b.score-a.score).slice(0,12);
    if(!ranked.length){
      const empty=document.createElement("div");empty.className="vh-search-empty";empty.textContent="Não encontrei botões ou páginas correspondentes.";results.appendChild(empty);
    }else ranked.forEach(entry=>{
      const btn=document.createElement("button");btn.type="button";btn.className="vh-search-result";
      const name=document.createElement("strong");name.textContent=entry.raw||entry.label;
      const where=document.createElement("small");where.textContent=(pageNames[entry.page]||entry.page)+(entry.current?" · nesta página":"");
      btn.append(name,where);
      btn.addEventListener("click",()=>{
        if(entry.current&&entry.element?.isConnected){
          entry.element.scrollIntoView({behavior:"smooth",block:"center"});
          entry.element.classList.add("vh-search-target");
          window.setTimeout(()=>entry.element?.classList.remove("vh-search-target"),2200);
        }else{
          try{sessionStorage.setItem("vh-search-target",JSON.stringify({page:entry.page,label:entry.label}));}catch(_){}
          location.href=entry.page;
        }
        results.hidden=true;input.value="";
      });
      results.appendChild(btn);
    });
    results.hidden=false;
    movePill();
  };
  input.addEventListener("input",()=>{window.clearTimeout(searchTimer);searchTimer=window.setTimeout(showResults,120);});
  input.addEventListener("focus",()=>{if(input.value.trim())showResults();});
  document.addEventListener("click",e=>{if(!bar.contains(e.target))results.hidden=true;});
  bar.querySelector(".vh-search").addEventListener("click",()=>{if(bar.classList.contains("mini")){setMini(false);input.focus();}});
  const findPendingTarget=()=>{
    try{
      const pending=JSON.parse(sessionStorage.getItem("vh-search-target")||"null");
      if(!pending||pending.page!==(location.pathname.split("/").pop()||"index.html"))return;
      const seek=()=>{const match=[...document.querySelectorAll("button,a,[role=button]")].find(el=>!el.closest(".vh-glass-sidebar")&&normalize(getLabel(el))===pending.label);if(match){match.scrollIntoView({behavior:"smooth",block:"center"});match.classList.add("vh-search-target");window.setTimeout(()=>match.classList.remove("vh-search-target"),2200);sessionStorage.removeItem("vh-search-target");return true;}return false;};
      if(!seek()){const observer=new MutationObserver(()=>{if(seek())observer.disconnect();});observer.observe(document.body,{childList:true,subtree:true});window.setTimeout(()=>observer.disconnect(),8000);}
    }catch(_){}
  };
  findPendingTarget();
  bar.querySelectorAll("[data-tip]").forEach(el=>{
    el.addEventListener("mouseenter",()=>{if(!bar.classList.contains("mini"))return;const r=el.getBoundingClientRect();tip.textContent=el.dataset.tip;tip.style.left=(r.right+12)+"px";tip.style.top=(r.top+r.height/2)+"px";tip.style.opacity="1";});
    el.addEventListener("mouseleave",()=>tip.style.opacity="0");
  });
  bar.querySelector(".vh-logout").addEventListener("click",()=>{
    location.href="contas.html";
  });
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){
      e.preventDefault();
      if(!document.body.classList.contains("vh-home-nav-open")){
        document.body.classList.add("vh-home-nav-open");
        lockHomeBackground();
        homeNavToggle.setAttribute("aria-expanded","true");
        homeNavToggle.setAttribute("aria-label","Fechar navegação");
      }
      bar.classList.remove("mini","vh-nav-idle");
      bar.style.setProperty("width","230px","important");
      document.body.classList.remove("vh-nav-mini");
      showNav();
      input.focus();
    }
  });
  document.querySelectorAll("nav.bottom,nav.vibe-bottom-nav").forEach(n=>n.remove());
  const syncResponsiveNav=()=>{
    if(page!=="home"&&!bar.dataset.userExpanded)setMini(window.innerWidth<=760);
  };
  syncResponsiveNav();
  window.addEventListener("resize",syncResponsiveNav);
  requestAnimationFrame(()=>requestAnimationFrame(movePill));

  // Separadores fixos: após 30s sem tocar neles ficam 50% transparentes.
  const homeTabs=document.querySelector("body[data-page='home'] .tabs.home-only");
  if(homeTabs){
    let tabsIdleTimer=null;
    const showTabs=()=>{
      homeTabs.classList.remove("vh-tabs-idle");
      if(tabsIdleTimer)clearTimeout(tabsIdleTimer);
      tabsIdleTimer=window.setTimeout(()=>homeTabs.classList.add("vh-tabs-idle"),30000);
    };
    ["pointerdown","touchstart","click","keydown","focusin"].forEach(evt=>{
      homeTabs.addEventListener(evt,showTabs,{passive:true});
    });
    showTabs();
  }

})();