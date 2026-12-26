// xp.js — regras de pontuação e ranking
(function (LH) {
  const RULES = {
    flashcard: 10,        // cartão revisado (Difícil, Bom ou Fácil)
    flashcardAgain: 4,    // cartão revisado com "Errei"
    quizCorrect: 20,      // acerto em quiz (texto ou vídeo)
    quizWrong: 2,         // participação
    speedBonus: 5,        // acerto em até 10 s
    speedSeconds: 10,
    accuracyBonus: 25,    // sessão de quiz com 80% ou mais de acertos (mín. 3 questões)
    accuracyMin: 0.8,
    exam: 100,            // prova de proficiência concluída
    streakStep: 0.1,      // +10% por dia de ofensiva a partir do 2º dia
    streakMaxMult: 1.5,
  };

  function multiplier(streak) {
    return Math.min(RULES.streakMaxMult, 1 + RULES.streakStep * Math.max(0, streak - 1));
  }

  // Registra XP já com o multiplicador de ofensiva e devolve o valor ganho
  function award(base, reason) {
    const data = LH.store.load();
    const streak = LH.store.touchStreak();
    const xp = Math.round(base * multiplier(streak));
    data.xpLog.push({ t: Date.now(), xp, reason });
    LH.store.save(); // a nuvem escuta o save e envia sozinha
    return xp;
  }

  // XP por dia (AAAA-MM-DD), base do calendário de ofensiva
  function byDay() {
    const map = {};
    for (const e of LH.store.load().xpLog) { const d = LH.store.today(new Date(e.t)); map[d] = (map[d] || 0) + e.xp; }
    return map;
  }

  function weekStart(now = new Date()) {
    const d = new Date(now);
    const dow = (d.getDay() + 6) % 7; // segunda = 0
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - dow);
    return d.getTime();
  }

  function totals() {
    const log = LH.store.load().xpLog;
    const ws = weekStart();
    let total = 0, week = 0;
    for (const e of log) { total += e.xp; if (e.t >= ws) week += e.xp; }
    return { total, week };
  }

  // Ranking só com o próprio aluno (quando o app roda fora do link publicado ou sem login)
  function leaderboard(period) {
    const data = LH.store.load();
    const t = totals();
    const me = { userId: data.user.id || "me", name: data.user.name, avatarColor: data.user.avatarColor, xpWeek: t.week, xpTotal: t.total, streak: LH.store.currentStreak(), me: true };
    me.rank = 1;
    me.score = period === "week" ? me.xpWeek : me.xpTotal;
    return [me];
  }

  LH.xp = { RULES, multiplier, award, totals, leaderboard, weekStart, byDay };
})(window.LH = window.LH || {});
