// widgets.js — janela "Widgets": código para iPhone/iPad (Scriptable), app de Android e o mini-painel para os outros aparelhos.
(function (LH) {
  let app, script = "", androidKey = "", active = false;
  const isAndroid = /android/i.test(navigator.userAgent);
  // intent:// com o pacote: a chave só pode ser aberta pelo app do widget, não por outro app do celular
  const androidLink = key => `intent://ligar?chave=${key}#Intent;scheme=languagehubwidget;package=io.github.expedrogdev.widget.languagehub;end`;
  const $ = s => document.querySelector(s);
  const errorBox = msg => { const e = $("#wd-error"); if (e) { e.textContent = msg; e.hidden = !msg; } };

  function phoneHtml() {
    const cloud = LH.cloud;
    if (!cloud || !cloud.hasServer()) return `<p class="muted">Abra o languageHub pelo link oficial para criar o widget do iPhone.</p>`;
    if (!cloud.isSignedIn()) return `<p class="muted">Entre na sua conta: o widget mostra o progresso salvo nela.</p><button class="btn btn-ink" type="button" data-wd="login">Entrar ou criar conta</button>`;
    if (!script) return `<p class="muted">${active ? "Seu widget está ligado. Criar um código novo desliga o anterior." : "O código tem uma chave só sua, que apenas lê o resumo do seu estudo. Não compartilhe."}</p>
      <div class="wd-row"><button class="btn btn-ink" type="button" data-wd="create">${active ? "Criar código novo" : "Criar meu código"}</button>${active ? `<button class="link-btn" type="button" data-wd="off">Desligar widget</button>` : ""}</div>`;
    return `<textarea class="wd-code" readonly rows="4" aria-label="Código do widget">${app.esc(script)}</textarea>
      <button class="btn btn-ink" type="button" data-wd="copy">Copiar código</button>
      <ol class="wd-steps">
        <li>Instale o <a href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener">Scriptable</a> (grátis).</li>
        <li>Abra o app, toque em <b>+</b>, cole o código e dê o nome <b>languageHub</b>.</li>
        <li>Na tela de início, segure um espaço vazio, toque em <b>Editar</b> e <b>Adicionar Widget</b>, e escolha o Scriptable.</li>
        <li>Segure o widget, toque em <b>Editar Widget</b> e, em <b>Script</b>, escolha languageHub.</li>
      </ol>`;
  }
  function androidHtml() {
    const cloud = LH.cloud;
    if (!cloud || !cloud.hasServer()) return "";
    if (!cloud.isSignedIn()) return `<p class="muted">Entre na sua conta para ligar o widget.</p>`;
    return `<ol class="wd-steps">
        <li><a href="languagehub-widget.apk" download>Baixe o app do widget</a>, abra o arquivo e toque em <b>Instalar</b>. O Android avisa que ele não veio da Play Store.</li>
        <li>Crie a chave e ligue o app à sua conta.${active && !androidKey ? " Isso desliga o widget que já está ligado, até no iPhone." : ""}</li>
        <li>No app, toque em <b>Colocar o widget na tela inicial</b>.</li>
      </ol>` + (androidKey ? `<div class="wd-row">${isAndroid ? `<a class="btn btn-ink" href="${androidLink(androidKey)}">Ligar neste celular</a>` : ""}<button class="btn" type="button" data-wd="copy-key">Copiar chave</button></div>
        <p class="muted">Se o app não abrir, copie a chave e cole nele. Não compartilhe.</p>`
      : `<button class="btn btn-ink" type="button" data-wd="create-android">Criar chave do Android</button>`);
  }
  function render() {
    $("#widgets").innerHTML = `<div class="tut box auth enter">
      <span class="tape" aria-hidden="true"></span>
      <h2 id="wd-title">Widgets</h2>
      <section class="wd-part"><h3>iPhone e iPad</h3><p class="muted">Ofensiva, meta do dia e palavra do dia na tela de início e na tela bloqueada.</p>${phoneHtml()}
        <p class="auth-error" id="wd-error" role="alert" hidden></p></section>
      <section class="wd-part"><h3>Android</h3><p class="muted">Ofensiva, meta do dia e palavra do dia na tela inicial.</p>${androidHtml()}</section>
      <section class="wd-part"><h3>Mac e Windows</h3><p class="muted">O mini-painel é uma janelinha com o resumo do dia. Abra e instale pelo menu do navegador para ter um ícone só dele.</p>
        <button class="btn" type="button" data-wd="panel">Abrir mini-painel</button></section>
      <div class="tut-actions"><span></span><button class="btn btn-ink" type="button" data-wd="close">Fechar</button></div>
    </div>`;
  }
  function close() { script = androidKey = ""; const ov = $("#widgets"); if (ov) ov.remove(); }

  async function copyKey() {
    try { await navigator.clipboard.writeText(androidKey); app.toast("Chave copiada"); }
    catch (e) { errorBox("Não deu para copiar. Use o botão Ligar neste celular."); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(script); app.toast("Código copiado"); }
    catch (e) { const t = $(".wd-code"); t.focus(); t.select(); app.toast("Copie o texto selecionado"); }
  }
  async function run(btn, job) {
    btn.disabled = true; errorBox("");
    try { await job(); if ($("#widgets")) render(); }
    catch (e) { btn.disabled = false; errorBox(e.message); }
  }
  function onClick(e) {
    if (e.target.id === "widgets") return close();
    const b = e.target.closest("[data-wd]");
    if (!b) return;
    const a = b.dataset.wd;
    if (a === "close") close();
    if (a === "login") { close(); app.showAuth("login"); }
    if (a === "copy") copy();
    if (a === "copy-key") copyKey();
    if (a === "panel") window.open("widget.html", "languagehub-mini", "popup,width=380,height=520");
    if (a === "create") run(b, async () => { const { key } = await LH.cloud.widget("POST"); script = LH.widgetScript(location.origin, key); androidKey = ""; active = true; });
    if (a === "create-android") run(b, async () => { const { key } = await LH.cloud.widget("POST"); androidKey = key; script = ""; active = true; });
    if (a === "off") run(b, async () => { await LH.cloud.widget("DELETE"); active = false; androidKey = ""; app.toast("Widget desligado"); });
  }
  function open(a) {
    app = a;
    if ($("#widgets")) return;
    const ov = document.createElement("div");
    ov.id = "widgets"; ov.className = "overlay";
    ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "wd-title");
    ov.addEventListener("click", onClick);
    ov.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    document.body.appendChild(ov);
    render();
    $('[data-wd="close"]').focus({ preventScroll: true });
    if (LH.cloud && LH.cloud.isSignedIn()) LH.cloud.widget("GET").then(r => { active = r.active; if ($("#widgets") && !script && !androidKey) render(); }).catch(() => {});
  }
  LH.widgets = { open };
})(window.LH = window.LH || {});
