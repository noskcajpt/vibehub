(() => {
  const links = [
    ["home","index.html","⌂","Início"],
    ["explorar","explorar.html","⌕","Explorar"],
    ["criar","criar.html","＋","Criar"],
    ["mensagens","mensagens.html","✉","Mensagens"],
    ["notificacoes","notificacoes.html","♧","Notificações"],
    ["perfil","perfil.html","◉","Perfil"],
    ["definicoes","definicoes.html","⚙","Definições"]
  ];
  const page = document.body.dataset.page || (location.pathname.endsWith("index.html") || location.pathname === "/" || location.pathname.endsWith("/") ? "home" : "");
  let side = document.querySelector(".side");
  if (!side && page === "home") {
    side = document.createElement("aside");
    side.className = "vibe-glass-sidebar";
    side.setAttribute("aria-label","Navegação principal");
    side.innerHTML = links.map(([key,url,icon,label]) =>
      '<a href="'+url+'" data-link="'+key+'"><span aria-hidden="true">'+icon+'</span><b>'+label+'</b></a>'
    ).join("");
    document.body.insertBefore(side, document.body.firstChild);
  }
  if (side) {
    side.classList.add("glass-sidebar");
    const premiumLink = side.querySelector('a[data-link="premium"]');
    if (premiumLink) premiumLink.remove();
    const brand = document.createElement("div");
    brand.className = "glass-sidebar-brand";
    brand.innerHTML = '<span class="glass-mark">V</span><span class="glass-brand-copy"><strong>VibeHub</strong><small>A tua comunidade</small></span><button class="glass-collapse" type="button" aria-label="Recolher menu" title="Recolher menu">‹</button>';
    side.insertBefore(brand, side.firstChild);
    const search = document.createElement("label");
    search.className = "glass-nav-search";
    search.innerHTML = '<span aria-hidden="true">⌕</span><input type="search" placeholder="Pesquisar menu…" aria-label="Pesquisar páginas">';
    side.insertBefore(search, brand.nextSibling);
    const group = document.createElement("div");
    group.className = "glass-nav-label";
    group.textContent = "MENU PRINCIPAL";
    side.insertBefore(group, search.nextSibling);
    const input = search.querySelector("input");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLocaleLowerCase("pt-PT");
      side.querySelectorAll("a[data-link]").forEach(a => {
        a.hidden = !a.textContent.toLocaleLowerCase("pt-PT").includes(q);
      });
    });
    const toggle = brand.querySelector("button");
    toggle.addEventListener("click", () => {
      document.body.classList.toggle("nav-mini");
      const mini = document.body.classList.contains("nav-mini");
      toggle.textContent = mini ? "›" : "‹";
      toggle.setAttribute("aria-label", mini ? "Expandir menu" : "Recolher menu");
      toggle.title = mini ? "Expandir menu" : "Recolher menu";
    });
    const current = page || links.find(x => x[1] === location.pathname.split("/").pop())?.[0];
    side.querySelectorAll("a[data-link]").forEach(a => {
      if (a.dataset.link === current) a.classList.add("active");
      a.addEventListener("click", () => {
        side.querySelectorAll("a[data-link]").forEach(item => item.classList.remove("active"));
        a.classList.add("active");
      });
    });
  }
})();