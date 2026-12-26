// Validação do progresso e cálculo do placar no servidor (o placar sai do histórico de XP, não do que o navegador diz).
import { fail } from "./http.js";

const MAX_BYTES = 600 * 1024; // três línguas de conteúdo + histórico de provas
const DAY = 86400000;
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const REASONS = new Set(["flashcard", "quiz-correct", "quiz-wrong", "speed", "accuracy", "exam", "archive"]);
const MAX_XP_PER_EVENT = 200; // archive soma um dia inteiro; o resto é bem menor

const LANGS = new Set(["en", "es", "de"]);
const LEVELS = new Set(["Pré-A1", "A1", "A2", "B1", "B2", "C1", "C2"]);
const SKILLS = ["gram", "vocab", "read", "listen", "write"];
const count = v => Math.max(0, Math.min(500, Math.round(num(v))));

function cleanExams(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(e => isObj(e) && typeof e.id === "string" && LANGS.has(e.lang) && LEVELS.has(e.level) && Number.isFinite(e.t) && e.t < Date.now() + DAY)
    .slice(-60)
    .map(e => {
      const out = { id: e.id.slice(0, 40), lang: e.lang, t: Math.round(e.t), level: e.level, secs: Math.max(0, Math.round(num(e.secs))), stages: [], skills: {} };
      for (const s of Array.isArray(e.stages) ? e.stages.slice(0, 6) : []) if (isObj(s) && LEVELS.has(s.lv)) out.stages.push({ lv: s.lv, ok: count(s.ok), n: count(s.n) });
      for (const k of SKILLS) { const v = isObj(e.skills) && e.skills[k]; if (Array.isArray(v)) out.skills[k] = [count(v[0]), count(v[1])]; }
      if (Number.isFinite(e.speak)) out.speak = Math.max(0, Math.min(1, e.speak));
      if (Array.isArray(e.used)) out.used = e.used.filter(u => typeof u === "string").slice(0, 80).map(u => u.slice(0, 24));
      return out;
    });
}

export function cleanProgress(raw) {
  if (!isObj(raw)) throw fail(400, "Progresso inválido.");
  const size = Buffer.byteLength(JSON.stringify(raw));
  if (size > MAX_BYTES) throw fail(413, "Progresso grande demais para salvar.");
  const xpLog = Array.isArray(raw.xpLog) ? raw.xpLog : [];
  const cleanLog = [];
  for (const e of xpLog) {
    if (!isObj(e) || !Number.isFinite(e.t) || !Number.isFinite(e.xp) || !REASONS.has(e.reason)) continue;
    const cap = e.reason === "archive" ? 5000 : MAX_XP_PER_EVENT;
    if (e.xp < 0 || e.xp > cap || e.t > Date.now() + DAY) continue;
    cleanLog.push({ t: Math.round(e.t), xp: Math.round(e.xp), reason: e.reason });
  }
  return {
    user: isObj(raw.user) ? { createdAt: num(raw.user.createdAt, Date.now()), avatarColor: typeof raw.user.avatarColor === "string" ? raw.user.avatarColor.slice(0, 16) : "#2E6A45" } : {},
    srs: isObj(raw.srs) ? raw.srs : {},
    quizStats: isObj(raw.quizStats) ? raw.quizStats : {},
    xpLog: cleanLog,
    streak: isObj(raw.streak) ? { count: num(raw.streak.count), lastDay: typeof raw.streak.lastDay === "string" ? raw.streak.lastDay.slice(0, 10) : null } : { count: 0, lastDay: null },
    daily: isObj(raw.daily) ? { day: typeof raw.daily.day === "string" ? raw.daily.day.slice(0, 10) : null, correct: num(raw.daily.correct) } : { day: null, correct: 0 },
    exams: cleanExams(raw.exams),
    prefs: isObj(raw.prefs) ? raw.prefs : {},
    updatedAt: num(raw.updatedAt, Date.now()),
  };
}

// weekStart vem do navegador (segunda 00:00 no fuso do aluno); só aceita se for plausível
export function boardFrom(progress, weekStartRaw, streakNow) {
  const now = Date.now();
  let weekStart = Number(weekStartRaw);
  if (!Number.isFinite(weekStart) || weekStart > now + DAY || weekStart < now - 8 * DAY) weekStart = now - 7 * DAY;
  let xpTotal = 0, xpWeek = 0;
  for (const e of progress.xpLog) { xpTotal += e.xp; if (e.t >= weekStart) xpWeek += e.xp; }
  const streak = Math.max(0, Math.min(10000, Math.round(num(Number(streakNow), progress.streak.count))));
  return { xpTotal, xpWeek, weekStart, streak, updatedAt: now };
}
