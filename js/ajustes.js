// ajustes.js — janela "Ajustes" (tema, lembrete, instalar, dados) e o funcionamento sem internet.
(function (LH) {
  const $ = s => document.querySelector(s);
  const HOUR_KEY = "languagehub:lembrete";
  let installEvent = null, app = null;

  const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1);
  const hour = () => { try { const h = localStorage.getItem(HOUR_KEY); return /^\d{2}:\d{2}$/.test(h) ? h : "19:00"; } catch (e) { return "19:00"; } };

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(e => console.warn("Sem modo offline:", e.message)));
  }
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvent = e; if ($("#ajustes")) render(); });
  window.addEventListener("appinstalled", () => { installEvent = null; if ($("#ajustes")) render(); });

  function googleLink() {
    const d = LH.store.today().replaceAll("-", ""), t = hour().replace(":", "") + "00";
    const [h, m] = hour().split(":").map(Number), end = new Date(new Date().setHours(h, m + 15, 0, 0));
    const two = n => String(n).padStart(2, "0");
    const fim = LH.store.today(end).replaceAll("-", "") + "T" + two(end.getHours()) + two(end.getMinutes()) + "00";
    return "https://calendar.google.com/calendar/render?" + new URLSearchParams({
      action: "TEMPLATE", text: "Estudar no languageHub", details: location.origin + "/", dates: `${d}T${t}/${fim}`, recur: "RRULE:FREQ=DAILY" });
  }

  function installHtml() {
    if (standalone()) return `<p class="muted">Você já está usando o app instalado.</p>`;
    if (installEvent) return `<p class="muted">Fica com ícone próprio, em tela cheia, e abre sem internet.</p><button class="btn btn-ink" type="button" data-aj="install">Instalar</button>`;
    return `<p class="muted">${isIos() ? "No Safari, toque em <b>Compartilhar</b> e em <b>Adicionar à Tela de Início</b>." : "No menu do navegador, escolha <b>Instalar</b> ou <b>Adicionar à tela inicial</b>."} O app também abre sem internet.</p>`;
  }

  function render() {
    const theme = LH.theme.get();
    const opt = (id, name) => `<button type="button" data-theme-opt="${id}" aria-pressed="${theme === id}">${name}</button>`;
    $("#ajustes").innerHTML = `<div class="tut box auth enter">
      <span class="tape" aria-hidden="true"></span>
      <h2 id="aj-title">Ajustes</h2>
      <section class="wd-part"><h3>Aparência</h3><div class="seg" role="group" aria-label="Aparência">${opt("auto", "Automática")}${opt("light", "Clara")}${opt("dark", "Escura")}</div></section>
      <section class="wd-part"><h3>Lembrete de estudo</h3>
        <p class="muted">Cria um aviso diário no calendário do aparelho. Para mudar ou parar, edite o evento no calendário.</p>
        <label class="field aj-hour"><span>Horário</span><input id="aj-hour" type="time" value="${hour()}" required></label>
        <div class="wd-row"><a class="btn btn-ink" id="aj-ics" href="api/lembrete?hora=${hour()}">Adicionar ao calendário</a><a class="link-btn" id="aj-google" href="${googleLink()}" target="_blank" rel="noopener">Google Agenda</a></div></section>
      <section class="wd-part"><h3>Instalar o app</h3>${installHtml()}</section>
      <section class="wd-part"><h3>Seus dados</h3>
        <div class="wd-row"><button class="btn" type="button" data-aj="export">Baixar meus dados</button><a class="link-btn" href="privacidade.html">Privacidade</a></div></section>
      <div class="tut-actions"><span></span><button class="btn btn-ink" type="button" data-aj="close">Fechar</button></div>
    </div>`;
    $("#aj-hour").addEventListener("change", e => {
      if (!e.target.value) return;
      try { localStorage.setItem(HOUR_KEY, e.target.value.slice(0, 5)); } catch (err) {}
      $("#aj-ics").href = "api/lembrete?hora=" + hour();
      $("#aj-google").href = googleLink();
    });
  }

  function exportData() {
    const user = LH.cloud && LH.cloud.user;
    const data = { exportadoEm: new Date().toISOString(), conta: user ? { nome: user.name, email: user.email, criadaEm: user.createdAt } : null, progresso: LH.store.load() };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    a.download = "languagehub-meus-dados.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  function close() { const ov = $("#ajustes"); if (ov) ov.remove(); }
  function onClick(e) {
    if (e.target.id === "ajustes") return close();
    const t = e.target.closest("[data-theme-opt]");
    if (t) { LH.theme.set(t.dataset.themeOpt); document.querySelectorAll("[data-theme-opt]").forEach(b => b.setAttribute("aria-pressed", b === t)); return; }
    const b = e.target.closest("[data-aj]");
    if (!b) return;
    if (b.dataset.aj === "close") close();
    if (b.dataset.aj === "export") { exportData(); app.toast("Arquivo com seus dados criado"); }
    if (b.dataset.aj === "install" && installEvent) { installEvent.prompt(); installEvent = null; }
  }
  function open(a) {
    app = a;
    if ($("#ajustes")) return;
    const ov = document.createElement("div");
    ov.id = "ajustes"; ov.className = "overlay";
    ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "aj-title");
    ov.addEventListener("click", onClick);
    ov.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    document.body.appendChild(ov);
    render();
    $('[data-aj="close"]').focus({ preventScroll: true });
  }
  LH.ajustes = { open };
})(window.LH = window.LH || {});
