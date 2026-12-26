// resumo.js — o que o widget mostra, calculado a partir do progresso.
// Roda no navegador (mini-painel) e no servidor (api/widget.js): não pode depender de tela.
(function (LH) {
  const DAY = 86400000;
  const GOAL = 10;
  const isObj = v => !!v && typeof v === "object";

  // day = "AAAA-MM-DD" no fuso do aluno; weekStart = segunda 00:00 dele, em ms
  LH.resumo = function (progress, { day, weekStart, now = Date.now() }) {
    const p = isObj(progress) ? progress : {};
    const yesterday = new Date(Date.parse(day + "T00:00:00Z") - DAY).toISOString().slice(0, 10);
    const s = isObj(p.streak) ? p.streak : {}, d = isObj(p.daily) ? p.daily : {};
    const due = {};
    for (const [id, st] of Object.entries(isObj(p.srs) ? p.srs : {})) {
      if (!isObj(st) || !st.lastReview || !(st.due <= now)) continue;
      const l = LH.langs.ofItem(id);
      due[l] = (due[l] || 0) + 1;
    }
    const levels = {};
    for (const e of (Array.isArray(p.exams) ? p.exams : []).slice().sort((a, b) => a.t - b.t)) levels[e.lang] = e.level;
    return {
      streak: s.lastDay === day || s.lastDay === yesterday ? Number(s.count) || 0 : 0,
      studiedToday: s.lastDay === day,
      correct: d.day === day ? Number(d.correct) || 0 : 0,
      goal: GOAL,
      xpWeek: (Array.isArray(p.xpLog) ? p.xpLog : []).reduce((n, e) => (e.t >= weekStart ? n + (Number(e.xp) || 0) : n), 0),
      lang: LH.langs.valid(isObj(p.prefs) ? p.prefs.lang : ""),
      langs: LH.langs.ORDER.map(id => Object.assign({ id, name: LH.langs.get(id).name, due: due[id] || 0, level: levels[id] || null }, LH.palavraDoDia(id, day))),
      updatedAt: Number(p.updatedAt) || 0,
    };
  };
})(globalThis.LH = globalThis.LH || {});
