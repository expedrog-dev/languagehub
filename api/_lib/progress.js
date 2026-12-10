// Validação do progresso e cálculo do placar no servidor (o placar sai do histórico de XP, não do que o navegador diz).
import { fail } from "./http.js";

const MAX_BYTES = 250 * 1024;
const DAY = 86400000;
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const REASONS = new Set(["flashcard", "quiz-correct", "quiz-wrong", "speed", "accuracy", "archive"]);
const MAX_XP_PER_EVENT = 200; // archive soma um dia inteiro; o resto é bem menor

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
