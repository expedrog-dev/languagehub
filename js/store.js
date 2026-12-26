// store.js — progresso do aluno.
// Sempre guarda uma cópia no navegador (localStorage, com fallback em memória).
// Quando o aluno está logado no link publicado, cloud.js também salva tudo na conta dele.
(function (LH) {
  const KEY = "languagehub:v1";
  const DAY = 86400000;
  const ARCHIVE_AFTER_DAYS = 90; // XP mais antigo que isso vira um total por dia (deixa o documento leve)

  function today(d = new Date()) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), dd = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${dd}`;
  }

  function blank() {
    return {
      user: { id: null, name: "Você", avatarColor: "#2E6A45", createdAt: Date.now() },
      srs: {},          // { [flashcardId]: SrsState }
      quizStats: {},    // { [quizId]: QuizStat }
      xpLog: [],        // [ XpEvent ]
      streak: { count: 0, lastDay: null },
      daily: { day: null, correct: 0 }, // acertos do dia (marquinhas de ACERTOS HOJE)
      prefs: { lastRankingPeriod: "week", tutorialDone: false, font: "hand", lang: "en" },
      exams: [],        // provas de proficiência feitas, da mais antiga para a mais nova
      updatedAt: 0,
    };
  }

  // Guarda as últimas provas; a lista de itens usados só interessa na mais recente de cada língua
  const MAX_EXAMS = 60;
  function trimExams(list) {
    const sorted = list.slice().sort((a, b) => a.t - b.t).slice(-MAX_EXAMS);
    const last = {};
    sorted.forEach(e => { last[e.lang] = e.id; });
    return sorted.map(e => { if (!e.used || last[e.lang] === e.id) return e; const { used, ...rest } = e; return rest; });
  }

  // Garante o formato certo mesmo com dados antigos ou incompletos
  function normalize(raw) {
    const b = blank();
    const d = raw && typeof raw === "object" ? raw : {};
    const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
    return {
      user: Object.assign(b.user, obj(d.user)),
      srs: obj(d.srs),
      quizStats: obj(d.quizStats),
      xpLog: Array.isArray(d.xpLog) ? d.xpLog.filter(e => e && Number.isFinite(e.t) && Number.isFinite(e.xp)) : [],
      streak: Object.assign(b.streak, obj(d.streak)),
      daily: Object.assign(b.daily, obj(d.daily)),
      prefs: Object.assign(b.prefs, obj(d.prefs)),
      exams: trimExams(Array.isArray(d.exams) ? d.exams.filter(e => e && e.id && e.lang && Number.isFinite(e.t)) : []),
      updatedAt: Number.isFinite(d.updatedAt) ? d.updatedAt : 0,
    };
  }

  let mem = null;
  let canPersist = true;
  const listeners = new Set();

  function load() {
    if (mem) return mem;
    try {
      const raw = localStorage.getItem(KEY);
      mem = normalize(raw ? JSON.parse(raw) : null);
      // dados antigos usavam id "me": tratamos como progresso sem dono
      if (mem.user.id === "me") mem.user.id = null;
    } catch (e) {
      canPersist = false;
      mem = blank();
    }
    return mem;
  }

  function writeLocal() {
    if (!canPersist) return;
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { canPersist = false; }
  }

  // Salva no navegador e avisa quem estiver ouvindo (a nuvem)
  function save() {
    load().updatedAt = Date.now();
    writeLocal();
    listeners.forEach(fn => { try { fn(); } catch (e) {} });
  }
  const onSave = fn => { listeners.add(fn); return () => listeners.delete(fn); };

  // Troca o progresso inteiro (usado ao entrar na conta), sem disparar envio
  function replace(data) {
    mem = normalize(data);
    writeLocal();
  }

  // ---------- Junção de dois progressos (navegador + conta) ----------
  const dayKey = t => today(new Date(t));

  function compactXp(log, now = Date.now()) {
    const limit = now - ARCHIVE_AFTER_DAYS * DAY;
    const keep = [], byDay = {};
    for (const e of log) {
      if (e.t >= limit) { keep.push(e); continue; }
      const k = dayKey(e.t);
      if (!byDay[k]) byDay[k] = { t: new Date(k + "T12:00:00").getTime(), xp: 0, reason: "archive" };
      byDay[k].xp += e.xp;
    }
    return Object.values(byDay).concat(keep).sort((a, b) => a.t - b.t);
  }

  function mergeXp(a, b) {
    const seen = new Map();
    for (const e of a.concat(b)) {
      const k = e.reason === "archive" ? "archive|" + dayKey(e.t) : `${e.t}|${e.xp}|${e.reason}`;
      const prev = seen.get(k);
      if (!prev || (e.reason === "archive" && e.xp > prev.xp)) seen.set(k, e);
    }
    return Array.from(seen.values()).sort((x, y) => x.t - y.t);
  }

  function merge(localRaw, cloudRaw) {
    const L = normalize(localRaw), C = normalize(cloudRaw);
    const out = normalize(C);
    // cartões: vale a revisão mais recente
    for (const [id, s] of Object.entries(L.srs)) {
      const c = C.srs[id];
      if (!c || (s.lastReview || 0) > (c.lastReview || 0)) out.srs[id] = s;
    }
    // quizzes: vale o que tem mais tentativas
    for (const [id, s] of Object.entries(L.quizStats)) {
      const c = C.quizStats[id];
      if (!c || (s.attempts || 0) > (c.attempts || 0)) out.quizStats[id] = s;
    }
    out.xpLog = compactXp(mergeXp(compactXp(L.xpLog), compactXp(C.xpLog)));
    // ofensiva: o último dia mais recente ganha
    const ls = L.streak, cs = C.streak;
    if ((ls.lastDay || "") > (cs.lastDay || "")) out.streak = ls;
    else if (ls.lastDay === cs.lastDay) out.streak = { lastDay: cs.lastDay, count: Math.max(ls.count || 0, cs.count || 0) };
    // acertos do dia
    const ld = L.daily, cd = C.daily;
    if ((ld.day || "") > (cd.day || "")) out.daily = ld;
    else if (ld.day === cd.day) out.daily = { day: cd.day, correct: Math.max(ld.correct || 0, cd.correct || 0) };
    out.prefs.tutorialDone = !!(L.prefs.tutorialDone || C.prefs.tutorialDone);
    if (L.updatedAt > C.updatedAt && L.prefs.lang) out.prefs.lang = L.prefs.lang;
    out.exams = trimExams(Array.from(new Map(L.exams.concat(C.exams).map(e => [e.id, e])).values()));
    out.user.createdAt = Math.min(L.user.createdAt || Date.now(), C.user.createdAt || Date.now());
    out.updatedAt = Math.max(L.updatedAt, C.updatedAt);
    return out;
  }

  // ---------- Ofensiva e marquinhas ----------
  function touchStreak() {
    const s = load().streak;
    const t = today();
    if (s.lastDay === t) return s.count;
    const ontem = today(new Date(Date.now() - DAY));
    s.count = s.lastDay === ontem ? s.count + 1 : 1;
    s.lastDay = t;
    save();
    return s.count;
  }

  function currentStreak() {
    const s = load().streak;
    if (!s.lastDay) return 0;
    const t = today(), ontem = today(new Date(Date.now() - DAY));
    return s.lastDay === t || s.lastDay === ontem ? s.count : 0;
  }

  function correctToday() {
    const d = load().daily || {};
    return d.day === today() ? d.correct : 0;
  }
  function addCorrectToday() {
    const data = load();
    if (!data.daily || data.daily.day !== today()) data.daily = { day: today(), correct: 0 };
    data.daily.correct++;
    save();
    return data.daily.correct;
  }

  function addExam(exam) {
    const data = load();
    data.exams = trimExams(data.exams.concat(exam));
    save();
  }
  const examsOf = lang => load().exams.filter(e => e.lang === lang);

  function reset() {
    const owner = load().user.id;
    mem = blank();
    mem.user.id = owner;
    save();
  }

  LH.store = {
    load, save, onSave, replace, merge, compactXp, normalize,
    touchStreak, currentStreak, correctToday, addCorrectToday, addExam, examsOf, reset, today, DAY,
    get persistent() { return canPersist; },
  };
})(window.LH = window.LH || {});
