// Chave do widget: dá só leitura do resumo de estudo. No banco fica o hash, nunca a chave.
import crypto from "node:crypto";
import "../../js/langs.js";
import "../../data/palavras.js";
import "../../js/resumo.js";

const DAY = 86400000;
export const newKey = () => "lh_" + crypto.randomBytes(32).toString("base64url");
export const hashKey = key => crypto.createHash("sha256").update(key).digest("hex");

export function readBearer(req) {
  const m = /^Bearer (lh_[A-Za-z0-9_-]{43})$/.exec(req.headers.authorization || "");
  return m ? m[1] : null;
}

// O dia e a semana vêm do aparelho (fuso do aluno); se vierem estranhos, vale o relógio do servidor
export function periodFrom(params, now = Date.now()) {
  const raw = params.get("day") || "";
  const t = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? Date.parse(raw + "T12:00:00Z") : NaN;
  const day = Math.abs(t - now) <= 2 * DAY ? raw : new Date(now).toISOString().slice(0, 10);
  const ws = Number(params.get("weekStart"));
  return { day, weekStart: ws > now - 8 * DAY && ws <= now + DAY ? ws : now - 7 * DAY, now };
}

export const resumo = (progress, period) => globalThis.LH.resumo(progress, period);
