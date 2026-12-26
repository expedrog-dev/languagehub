// conta.js — telas de segurança da conta: código de recuperação, senha nova, trocar senha e excluir. Abrem dentro da janela #auth.
(function (LH) {
  let app = null;
  const $ = s => document.querySelector(s);
  const LOST = "Esqueci a senha";

  const field = (id, label, attrs, hint = "") => `<label class="field"><span>${label}</span><input id="${id}" ${attrs} required>${hint ? `<small class="muted">${hint}</small>` : ""}</label>`;
  const passField = (id, label, kind) => field(id, label, `type="password" autocomplete="${kind}-password" maxlength="72"`);

  // Monta a janela com um formulário e cuida de erro, espera e envio
  function form({ title, text, fields, submit, busy, danger, back, onSubmit }) {
    const ov = app.authOverlay();
    ov.innerHTML = `<div class="tut box auth enter">
      <span class="tape" aria-hidden="true"></span>
      <h2 id="auth-title">${title}</h2>
      <p class="muted">${text}</p>
      <form class="auth-form" id="conta-form" novalidate>${fields}
        <p class="auth-error" id="auth-error" role="alert" hidden></p>
        <button class="btn ${danger ? "btn-danger" : "btn-ink"} auth-submit" type="submit">${submit}</button>
      </form>
      <div class="tut-actions"><button class="link-btn" type="button" data-conta="${back}">Voltar</button><span></span></div>
    </div>`;
    const btn = $(".auth-submit");
    $("#conta-form").addEventListener("submit", async e => {
      e.preventDefault();
      if (btn.disabled) return;
      const value = id => $("#" + id).value;
      app.authError("");
      btn.disabled = true; btn.textContent = busy;
      try { await onSubmit(value); }
      catch (err) { app.authError(err.message); btn.disabled = false; btn.textContent = submit; }
    });
    const first = $("#conta-form input");
    setTimeout(() => first && first.focus(), 30);
  }
  const strong = p => { if (p.length < 8) throw new Error("A senha nova precisa ter pelo menos 8 caracteres."); return p; };

  // O código aparece só uma vez: a pessoa precisa confirmar que guardou
  function showCode(code, intro) {
    const ov = app.authOverlay();
    ov.dataset.locked = "1";
    ov.innerHTML = `<div class="tut box auth enter">
      <span class="tape" aria-hidden="true"></span>
      <h2 id="auth-title">Guarde seu código de recuperação</h2>
      <p>${intro} Se você esquecer a senha, só este código abre a conta de novo. Ele não aparece outra vez.</p>
      <p class="rec-code" id="rec-code">${app.esc(code)}</p>
      <div class="wd-row"><button class="btn" type="button" data-conta="copy">Copiar</button><button class="btn" type="button" data-conta="save">Baixar arquivo</button></div>
      <label class="rec-ok"><input type="checkbox" id="rec-ok"> <span>Guardei o código em um lugar seguro</span></label>
      <div class="tut-actions"><span></span><button class="btn btn-ink" type="button" data-conta="done" disabled>Continuar</button></div>
    </div>`;
    $("#rec-ok").addEventListener("change", e => { $('[data-conta="done"]').disabled = !e.target.checked; });
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText($("#rec-code").textContent); app.toast("Código copiado"); }
    catch (e) { getSelection().selectAllChildren($("#rec-code")); app.toast("Copie o código selecionado"); }
  }
  function saveCode() {
    const u = LH.cloud.user, a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`languageHub\nConta: ${u ? u.email : ""}\nCódigo de recuperação: ${$("#rec-code").textContent}\n\nPara criar uma senha nova: Entrar > ${LOST}.\n`], { type: "text/plain;charset=utf-8" }));
    a.download = "languagehub-codigo-de-recuperacao.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  const screens = {
    reset: () => form({
      title: LOST, text: "Use o código de recuperação que você guardou ao criar a conta. Se não tiver mais o código, não dá para abrir a conta: isso protege você.", back: "login",
      fields: field("c-email", "E-mail", 'type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="120"')
        + field("c-code", "Código de recuperação", 'autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="XXXX-XXXX-XXXX-XXXX"')
        + passField("c-new", "Senha nova (mínimo 8 caracteres)", "new"),
      submit: "Criar senha nova", busy: "Conferindo...",
      onSubmit: async v => showCode(await LH.cloud.resetPassword(v("c-email").trim(), v("c-code"), strong(v("c-new"))), "Senha trocada! O código antigo já foi usado, e este é o novo."),
    }),
    password: () => form({
      title: "Trocar senha", text: "Os outros aparelhos vão precisar entrar de novo.", back: "account",
      fields: passField("c-old", "Senha atual", "current") + passField("c-new", "Senha nova (mínimo 8 caracteres)", "new"),
      submit: "Trocar senha", busy: "Trocando...",
      onSubmit: async v => { await LH.cloud.changePassword(v("c-old"), strong(v("c-new"))); app.toast("Senha trocada"); app.showAuth(); },
    }),
    recovery: () => form({
      title: "Código de recuperação", text: LH.cloud.user && LH.cloud.user.hasRecovery ? "Criar um código novo cancela o anterior." : "Sua conta ainda não tem um código. Sem ele, não dá para recuperar a senha.", back: "account",
      fields: passField("c-old", "Confirme sua senha", "current"), submit: "Criar código", busy: "Criando...",
      onSubmit: async v => showCode(await LH.cloud.newRecovery(v("c-old")), "Este é o seu código."),
    }),
    remove: () => form({
      title: "Excluir a conta", text: "Apaga para sempre a conta, o progresso, as provas, o lugar no ranking e o widget. Não dá para desfazer.", back: "account", danger: true,
      fields: passField("c-old", "Confirme sua senha", "current"), submit: "Excluir para sempre", busy: "Excluindo...",
      onSubmit: async v => { await LH.cloud.deleteAccount(v("c-old")); app.closeAuth(); app.toast("Conta excluída"); },
    }),
    account: () => app.showAuth(),
    login: () => app.showAuth("login"),
    copy: copyCode,
    save: saveCode,
    done: () => app.closeAuth(true),
  };

  LH.conta = {
    init: ctx => { app = ctx; },
    onClick: e => { const b = e.target.closest("[data-conta]"); if (!b || b.disabled) return false; screens[b.dataset.conta](); return true; },
    showCode,
    open: name => screens[name](),
    menuHtml: u => `<section class="wd-part"><h3>Segurança</h3>
        ${u.hasRecovery ? "" : `<p class="note">Crie seu código de recuperação: sem ele, não dá para abrir a conta se você esquecer a senha.</p>`}
        <div class="wd-row"><button class="btn" type="button" data-conta="recovery">Código de recuperação</button><button class="btn" type="button" data-conta="password">Trocar senha</button></div>
        <button class="link-btn link-danger" type="button" data-conta="remove">Excluir a conta</button></section>`,
  };
})(window.LH = window.LH || {});
