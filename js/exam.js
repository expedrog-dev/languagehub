// exam.js — telas da prova de proficiência: escolha do ponto de partida, prova, resultado, fala e histórico
(function (LH) {
  const core = LH.examCore;
  const { store, xp, ui, langs } = LH;
  const { ICON } = ui;
  const { LEVELS, SKILLS, SKILL_NAME, CAN_DO } = core;
  const KEYS = ["A", "B", "C", "D"];
  const MAX_PLAYS = 2;
  const STARTS = [
    { lv: "A1", name: "Do zero", desc: "Nunca estudei ou sei pouquíssimo" },
    { lv: "A2", name: "Básico", desc: "Já me viro com frases simples" },
    { lv: "B1", name: "Intermediário", desc: "Converso sobre o dia a dia" },
    { lv: "B2", name: "Avançado", desc: "Leio e converso sobre quase tudo" },
  ];
  const STUDY_GROUP = { gram: "gramatica", vocab: "vocabulario", read: "leitura", listen: "midia", write: "tempos" };
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let app;

  const lang = () => langs.get(app.state.lang);
  const banks = {};
  function loadBank(id) {
    banks[id] = banks[id] || fetch(`${langs.get(id).exam}?v=13`, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => d.items);
    banks[id].catch(() => { delete banks[id]; });
    return banks[id];
  }
  const date = t => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

  // ---------------- Página Provas ----------------
  function historyHtml(list) {
    const max = LEVELS.length;
    return list.slice(-10).map(e => `<li><span class="ex-date">${date(e.t)}</span>
      <span class="ex-track" aria-hidden="true"><i style="width:${(core.levelIndex(e.level) / max) * 100}%"></i></span><b>${app.esc(e.level)}</b></li>`).join("");
  }
  function ladder(level) {
    const now = core.levelIndex(level);
    return `<ol class="ladder" aria-label="Seu nível: ${app.esc(level)}">${LEVELS.map((lv, i) => `<li class="${i + 1 < now ? "past" : i + 1 === now ? "now" : ""}">${lv}</li>`).join("")}</ol>`;
  }
  function skillBars(skills) {
    return `<div class="ex-skills">${SKILLS.filter(k => skills[k] && skills[k][1]).map(k => {
      const [ok, n] = skills[k], p = Math.round((ok / n) * 100);
      return `<div class="th-acc" style="--accent:var(--c-teal)"><span>${SKILL_NAME[k]}</span><div class="th-bar"><i style="width:${p}%"></i></div><b>${ok}/${n}</b></div>`;
    }).join("")}</div>`;
  }

  function renderHome() {
    const l = lang(), list = store.examsOf(l.id), last = list[list.length - 1];
    app.view.innerHTML = `
      <div class="section-title"><h1>Prova de ${l.adj}</h1><span class="label">do A1 ao C2, escala europeia</span></div>
      ${last ? `<section class="box ex-now">
          <div class="ex-level"><span class="label">Seu nível</span><b>${app.esc(last.level)}</b><span class="muted">${date(last.t)}</span></div>
          <div class="ex-now-body">${ladder(last.level)}<p>${CAN_DO[last.level]}</p>${skillBars(last.skills)}</div></section>` : ""}
      <section class="box ex-start">
        <h2>${last ? "Medir de novo" : "De onde você quer começar?"}</h2>
        <p class="muted">A prova sobe de nível enquanto você acerta 70% ou mais e desce se começou alto demais. Cada etapa tem ${core.PER_SKILL * SKILLS.length} questões de gramática, vocabulário, leitura, escuta e escrita. Use fones se puder.</p>
        <div class="ex-starts">${STARTS.map(s => `<button class="ex-opt" data-start="${s.lv}"><b>${s.name}</b><span>${s.desc}</span><small>começa no ${s.lv}</small></button>`).join("")}</div>
      </section>
      ${list.length ? `<section class="box ex-hist"><h2>Sua evolução</h2><ul>${historyHtml(list)}</ul></section>` : ""}
      ${speechBox(last ? last.level : "A1")}
      <p class="muted ex-note">O resultado é uma estimativa para guiar seu estudo. Para faculdade, intercâmbio ou visto, vale o certificado oficial (${{ en: "TOEFL, IELTS, Cambridge", es: "DELE, SIELE", de: "Goethe, TestDaF, telc" }[l.id]}).</p>`;
    app.view.onclick = e => {
      const s = e.target.closest("[data-start]");
      if (s) return start(s.dataset.start, s);
      if (e.target.closest("[data-speech]")) startSpeech(e.target.closest("[data-speech]").dataset.speech);
    };
  }

  // ---------------- Prova ----------------
  async function start(lv, btn) {
    const id = app.state.lang;
    if (btn) btn.disabled = true;
    let bank;
    try { bank = await loadBank(id); } catch (e) { if (btn) btn.disabled = false; return app.toast("Não deu para abrir a prova. Confira a internet."); }
    if (id !== app.state.lang) return;
    const skip = new Set();
    if (!ui.canSpeak(langs.get(id).voice)) { skip.add("listen"); app.toast("Este aparelho não tem voz nesta língua: a prova vai sem a parte de escuta."); }
    const used = new Set(store.examsOf(id).flatMap(e => e.used || []));
    const s = { kind: "exam", lang: id, bank, skip, used, stages: [], answers: [], seen: [], back: "#provas" };
    openStage(s, lv);
    app.startSession(s);
  }
  function openStage(s, lv) {
    s.level = lv;
    s.idx = 0;
    s.items = core.pickStage(s.bank, lv, { used: s.used, skip: s.skip }).map(q => {
      if (!q.options) return q;
      const order = app.shuffle(q.options.map((text, i) => ({ text, right: i === q.answer })));
      return Object.assign({}, q, { order });
    });
    s.stageOk = 0;
    s.phase = "question";
    resetItem(s);
  }
  function resetItem(s) { s.choice = null; s.typed = ""; s.plays = 0; }

  function renderSession() {
    const s = app.state.session;
    if (s.phase === "between") return renderBetween(s);
    if (s.phase === "result") return renderResult(s);
    if (s.phase === "review") return renderReview(s);
    if (s.phase === "speech") return renderSpeech(s);
    renderItem(s);
  }

  function renderItem(s) {
    const q = s.items[s.idx], l = langs.get(s.lang);
    const listen = q.skill === "listen" ? `<div class="listen"><button class="btn btn-ink" data-act="play" ${s.plays >= MAX_PLAYS ? "disabled" : ""}>${ICON.ear}${s.plays ? "Ouvir de novo" : "Ouvir"}</button><span class="muted">${s.plays >= MAX_PLAYS ? "Você já ouviu 2 vezes" : `Pode ouvir ${MAX_PLAYS - s.plays}×`}</span></div>` : "";
    const body = q.options
      ? `<div class="options">${q.order.map((o, i) => `<button class="opt ${s.choice === i ? "is-picked" : ""}" data-opt="${i}" aria-pressed="${s.choice === i}"><span class="tick">${KEYS[i]}</span><span>${app.esc(o.text)}</span></button>`).join("")}</div>`
      : `<label class="search type-in" for="ex-write"><span class="label">R:</span><input id="ex-write" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="160" value="${app.esc(s.typed)}" placeholder="Escreva em ${l.adj}" aria-label="Sua resposta em ${l.adj}"></label>${accentKeys(s.lang)}`;
    app.view.innerHTML = `<section class="session">
      ${app.sessionTop(`Prova de ${l.adj} · etapa ${s.level}`, s.idx + 1, s.items.length)}
      <div class="box q-box enter" style="--accent:var(--c-teal)">
        <span class="face-label"><span>${SKILL_NAME[q.skill]}</span></span>
        ${q.text ? `<blockquote class="ex-text" lang="${s.lang}">${app.esc(q.text)}</blockquote>` : ""}
        <p class="q-prompt">${app.esc(q.prompt)}</p>${listen}${body}
      </div>
      <div class="q-foot"><button class="link-btn" data-act="skip">Não sei</button>
        <button class="btn btn-ink" data-act="next" ${answered(s) ? "" : "disabled"}>${s.idx === s.items.length - 1 ? "Fechar etapa" : "Próxima"} ${ICON.arrow}</button></div>
    </section>`;
    const input = app.$("#ex-write");
    if (input) {
      input.addEventListener("input", () => { s.typed = input.value; app.$('[data-act="next"]').disabled = !answered(s); });
      input.addEventListener("keydown", e => { if (e.key === "Enter" && answered(s)) { e.preventDefault(); submit(s); } });
      if (window.matchMedia && matchMedia("(pointer: fine)").matches) input.focus();
    }
    app.view.onclick = e => {
      const o = e.target.closest("[data-opt]"), k = e.target.closest("[data-key]"), a = e.target.closest("[data-act]");
      if (o) return pick(s, +o.dataset.opt);
      if (k) {
        const at = input.selectionStart ?? input.value.length;
        input.setRangeText(k.dataset.key, at, input.selectionEnd ?? at, "end");
        input.dispatchEvent(new Event("input"));
        return input.focus();
      }
      if (!a || a.disabled) return;
      if (a.dataset.act === "exit") return leave(s);
      if (a.dataset.act === "skip") { s.choice = null; s.typed = ""; return submit(s); }
      if (a.dataset.act === "next") return submit(s);
      if (a.dataset.act === "play") play(s, q, l);
    };
  }
  function play(s, q, l) {
    if (!ui.speak(q.tts, 1, l.voice)) return app.toast("Este aparelho não conseguiu ler em voz alta. Toque em Não sei.");
    s.plays++;
    renderItem(s);
  }
  const SPECIAL = { es: "áéíóúñü¿¡", de: "äöüßÄÖÜ" };
  const accentKeys = id => (SPECIAL[id] ? `<div class="ex-keys" role="group" aria-label="Letras especiais">${[...SPECIAL[id]].map(c => `<button type="button" data-key="${c}">${c}</button>`).join("")}</div>` : "");
  const answered = s => (s.items[s.idx].options ? s.choice !== null : !!s.typed.trim());
  function pick(s, i) {
    s.choice = i;
    app.$$("[data-opt]").forEach((b, n) => { b.classList.toggle("is-picked", n === i); b.setAttribute("aria-pressed", n === i); });
    app.$('[data-act="next"]').disabled = false;
  }
  function leave(s) {
    if (s.phase === "question" && s.answers.length && !window.confirm("Sair agora perde esta prova. Quer sair mesmo?")) return;
    app.exitSession();
  }

  function submit(s) {
    const q = s.items[s.idx];
    ui.stopSpeaking();
    const given = q.options ? (s.choice === null ? "" : q.order[s.choice].text) : s.typed.trim();
    const ok = q.options ? s.choice !== null && q.order[s.choice].right : core.checkWrite(given, q.accept);
    s.answers.push({ q, skill: q.skill, level: s.level, ok, given });
    if (ok) s.stageOk++;
    s.idx++;
    resetItem(s);
    if (s.idx < s.items.length) { renderItem(s); return window.scrollTo(0, 0); }
    s.stages.push({ lv: s.level, ok: s.stageOk, n: s.items.length });
    s.next = core.nextLevel(s.stages);
    if (s.next) s.phase = "between"; else finish(s);
    renderSession();
    window.scrollTo(0, 0);
  }

  function renderBetween(s) {
    const st = s.stages[s.stages.length - 1], up = core.passed(st);
    app.view.innerHTML = `<section class="session"><div class="box summary enter">
      <span class="label">Etapa ${st.lv} concluída</span>
      <span class="big">${st.ok}/${st.n}</span>
      <p class="message">${up ? `Você passou no ${st.lv}. A próxima etapa é o ${s.next}.` : `O ${st.lv} ainda está puxado. Vamos conferir o ${s.next}.`}</p>
      <div class="actions-3"><button class="btn btn-ink" data-act="go">Fazer o ${s.next} ${ICON.arrow}</button>${up ? `<button class="btn" data-act="stop">Parar no ${st.lv}</button>` : ""}</div>
    </div></section>`;
    app.view.onclick = e => {
      const a = e.target.closest("[data-act]");
      if (!a) return;
      if (a.dataset.act === "go") openStage(s, s.next); else finish(s);
      renderSession();
      window.scrollTo(0, 0);
    };
  }

  function finish(s) {
    if (s.result) return;
    const t = Date.now();
    s.result = {
      id: `${s.lang}-${t}`, lang: s.lang, t, level: core.finalLevel(s.stages), stages: s.stages,
      skills: core.bySkill(s.answers), secs: Math.round((t - s.startedAt) / 1000),
      used: s.answers.map(a => a.q.id),
    };
    s.previous = store.examsOf(s.lang).pop() || null;
    store.addExam(s.result);
    s.xp = xp.award(xp.RULES.exam, "exam");
    app.updateChrome("");
    s.phase = "result";
  }

  function renderResult(s) {
    const r = s.result, p = s.previous;
    const diff = p ? core.levelIndex(r.level) - core.levelIndex(p.level) : 0;
    const ranked = Object.entries(r.skills).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]);
    const [weak, score] = ranked[0] || [];
    const tip = weak && score[0] < score[1];
    const wrong = s.answers.filter(a => !a.ok).length;
    app.view.innerHTML = `<section class="session"><div class="box summary enter">
      <span class="label">Seu nível de ${langs.get(s.lang).adj}</span>
      <span class="big ex-big">${app.esc(r.level)}</span>
      ${ladder(r.level)}
      <p class="message">${CAN_DO[r.level]}</p>
      ${p ? `<p class="muted">${diff > 0 ? `Subiu desde a última prova (${p.level}).` : diff < 0 ? `Na última prova deu ${p.level}. Oscilar é normal: refaça daqui a algumas semanas.` : `Mesmo nível da última prova.`}</p>` : ""}
      ${skillBars(r.skills)}
      <p class="muted">${s.stages.map(x => `${x.lv}: ${x.ok}/${x.n}`).join(" · ")} · ${app.fmtTime(r.secs)} · +${s.xp} XP</p>
      ${tip ? `<p class="note"><b>Comece por ${SKILL_NAME[weak].toLowerCase()}:</b> foi a habilidade com menos acertos.</p>` : ""}
      <div class="actions-3">
        ${wrong ? `<button class="btn btn-ink" data-act="review">Ver os erros (${wrong})</button>` : ""}
        ${tip ? `<button class="btn" data-act="study">Estudar ${SKILL_NAME[weak].toLowerCase()}</button>` : ""}
        <button class="btn" data-act="done">Concluir</button></div>
    </div></section>`;
    app.view.onclick = e => {
      const a = e.target.closest("[data-act]");
      if (!a) return;
      if (a.dataset.act === "review") { s.phase = "review"; renderSession(); window.scrollTo(0, 0); }
      if (a.dataset.act === "study") { app.state.homeGroup = STUDY_GROUP[weak]; location.hash = "#inicio"; }
      if (a.dataset.act === "done") app.exitSession();
    };
  }

  function renderReview(s) {
    app.view.innerHTML = `<section class="session">
      <div class="session-top"><button class="close" data-act="back" aria-label="Voltar ao resultado">${ICON.left}</button><span class="topic">Erros da prova</span></div>
      ${s.answers.filter(a => !a.ok).map(a => `<article class="box q-box ex-err" style="--accent:var(--c-rose)">
        <span class="face-label"><span>${SKILL_NAME[a.skill]} · ${a.level}</span></span>
        ${a.q.text ? `<blockquote class="ex-text" lang="${s.lang}">${app.esc(a.q.text)}</blockquote>` : ""}
        <p class="q-prompt">${app.esc(a.q.prompt)}</p>
        ${a.q.tts ? `<span class="transcript">Áudio: ${app.esc(a.q.tts)}</span>` : ""}
        <p>Você: <b>${app.esc(a.given || "não respondeu")}</b><br>Certo: <b>${app.esc(a.q.options ? a.q.options[a.q.answer] : a.q.accept[0])}</b></p>
        <div class="explain"><strong>Explicação</strong><span>${app.esc(a.q.explanation)}</span></div></article>`).join("")}
    </section>`;
    app.view.onclick = e => { if (e.target.closest('[data-act="back"]')) { s.phase = "result"; renderSession(); window.scrollTo(0, 0); } };
  }

  // ---------------- Fala (extra, não entra no nível) ----------------
  function speechBox(level) {
    if (!Recognition) return `<section class="box ex-start"><h2>Teste de fala</h2><p class="muted">Este navegador não reconhece voz. Abra no Chrome ou no Safari para treinar a fala.</p></section>`;
    return `<section class="box ex-start"><h2>Teste de fala</h2>
      <p class="muted">Leia 3 frases em voz alta e veja quantas palavras foram entendidas. É um extra e não muda o seu nível. O reconhecimento é feito pelo navegador, que pode enviar o áudio para a Apple ou o Google.</p>
      <button class="btn" data-speech="${core.levelIndex(level) ? level : "A1"}">${ICON.mic} Testar minha fala</button></section>`;
  }
  async function startSpeech(level) {
    const id = app.state.lang;
    let bank;
    try { bank = await loadBank(id); } catch (e) { return app.toast("Não deu para abrir o teste. Confira a internet."); }
    const phrases = app.shuffle(bank.filter(q => q.level === level && q.tts)
      .map(q => (q.tts.match(/[^.!?]+[.!?]+/g) || [q.tts]).map(x => x.trim()).find(x => { const n = x.split(/\s+/).length; return n >= 4 && n <= 16; })).filter(Boolean)).slice(0, 3);
    if (!phrases.length) return app.toast("Ainda não há frases de fala neste nível.");
    app.startSession({ kind: "exam", lang: id, phase: "speech", phrases, idx: 0, scores: [], back: "#provas" });
  }
  function renderSpeech(s) {
    const l = langs.get(s.lang);
    if (s.idx >= s.phrases.length) {
      const avg = s.scores.reduce((a, b) => a + b, 0) / s.scores.length;
      app.view.innerHTML = `<section class="session"><div class="box summary enter"><span class="label">Teste de fala</span><span class="big">${Math.round(avg * 100)}%</span>
        <p class="message">${avg >= 0.85 ? "Sua fala foi entendida quase por inteiro." : avg >= 0.6 ? "Boa parte foi entendida. Ouça a frase e repita as palavras que faltaram." : "Fale mais devagar e repita depois do modelo. Barulho no ambiente também atrapalha."}</p>
        <div class="actions-3"><button class="btn btn-ink" data-act="exit">Concluir</button></div></div></section>`;
      app.view.onclick = e => { if (e.target.closest("[data-act]")) app.exitSession(); };
      return;
    }
    const phrase = s.phrases[s.idx], done = s.scores[s.idx] != null;
    app.view.innerHTML = `<section class="session">${app.sessionTop(`Teste de fala · ${l.adj}`, s.idx + 1, s.phrases.length)}
      <div class="box q-box" style="--accent:var(--c-teal)"><span class="face-label"><span>Leia em voz alta</span></span>
        <p class="q-prompt" lang="${s.lang}">${app.esc(phrase)}</p>
        <div class="listen"><button class="btn btn-ink" data-act="talk" ${s.busy ? "disabled" : ""}>${ICON.mic}${s.busy ? "Ouvindo..." : done ? "Falar de novo" : "Falar"}</button><button class="btn" data-act="model">${ICON.ear}Ouvir modelo</button></div>
        ${done ? `<div class="explain ${s.scores[s.idx] >= 0.6 ? "good" : "bad"}"><strong>${Math.round(s.scores[s.idx] * 100)}% das palavras</strong><span>Entendi: ${app.esc(s.heard)}</span></div>` : ""}</div>
      <div class="q-foot"><span></span><button class="btn btn-ink" data-act="next" ${done ? "" : "disabled"}>Próxima ${ICON.arrow}</button></div></section>`;
    app.view.onclick = e => {
      const a = e.target.closest("[data-act]");
      if (!a || a.disabled) return;
      if (a.dataset.act === "exit") return app.exitSession();
      if (a.dataset.act === "model") return ui.speak(phrase, 0.9, l.voice);
      if (a.dataset.act === "next") { s.idx++; s.heard = ""; return renderSpeech(s); }
      if (a.dataset.act === "talk") listenTo(s, phrase, l);
    };
  }
  function listenTo(s, phrase, l) {
    ui.stopSpeaking();
    const rec = new Recognition();
    rec.lang = l.voice;
    rec.maxAlternatives = 3;
    const here = () => app.state.session === s;
    const stop = msg => { s.busy = false; if (here()) { if (msg) app.toast(msg); renderSpeech(s); } };
    rec.onresult = e => {
      const best = Array.from(e.results[0]).map(r => ({ t: r.transcript, p: core.speechScore(phrase, r.transcript) })).sort((a, b) => b.p - a.p)[0];
      s.scores[s.idx] = best.p;
      s.heard = best.t;
    };
    rec.onerror = e => { s.busy = false; if (here()) app.toast(e.error === "not-allowed" ? "Libere o microfone para este site." : "Não consegui ouvir. Tente de novo."); };
    rec.onend = () => stop();
    s.busy = true;
    renderSpeech(s);
    try { rec.start(); } catch (e) { stop("O microfone não abriu. Tente de novo."); }
  }

  function onKey(e) {
    const s = app.state.session;
    if (e.key === "Escape") return leave(s);
    if (s.phase !== "question") return;
    const i = "abcd".indexOf(e.key.toLowerCase());
    const q = s.items[s.idx];
    if (q.options && i >= 0 && q.order[i]) pick(s, i);
    else if (e.key === "Enter" && answered(s) && !e.target.closest("button")) { e.preventDefault(); submit(s); }
  }

  LH.exam = { init: a => { app = a; }, renderHome, renderSession, onKey };
})(window.LH = window.LH || {});
