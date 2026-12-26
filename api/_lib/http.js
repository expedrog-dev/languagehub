// Utilidades das rotas: JSON, corpo da requisição, cookie de sessão e validação.
import crypto from "node:crypto";

export const COOKIE = "lh_session";
const SESSION_DAYS = 30;
const MAX_BODY = 700 * 1024; // 700 KB

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export const fail = (status, message) => Object.assign(new Error(message), { status, publicMessage: message });

// Envolve a rota: método permitido, erros viram JSON
export function route(methods, handler) {
  return async (req, res) => {
    try {
      if (!methods.includes(req.method)) {
        res.setHeader("Allow", methods.join(", "));
        return send(res, 405, { error: "Método não permitido." });
      }
      // Só aceita escrita vinda do próprio site (proteção contra CSRF)
      if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "Origem não permitida." });
      await handler(req, res);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error(err);
      send(res, status, { error: err.publicMessage || "Algo deu errado no servidor. Tente de novo." });
    }
  };
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // navegadores mandam Origin em POST/PUT; sem ele é ferramenta local
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

export async function readJson(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  let raw = "";
  if (typeof req.body === "string") raw = req.body;
  else if (Buffer.isBuffer(req.body)) raw = req.body.toString("utf8");
  else {
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BODY) throw fail(413, "Dados grandes demais.");
    }
  }
  if (raw.length > MAX_BODY) throw fail(413, "Dados grandes demais.");
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw fail(400, "JSON inválido."); }
}

// ---------- Sessão: token assinado (HMAC) num cookie httpOnly ----------
function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw fail(500, "O servidor ainda não foi configurado.");
  return s;
}
const b64 = buf => Buffer.from(buf).toString("base64url");
const sign = data => crypto.createHmac("sha256", secret()).update(data).digest("base64url");

// v = sessionVersion do usuário no momento em que entrou
export function createSession(res, userId, v = 0) {
  const payload = b64(JSON.stringify({ uid: String(userId), v, exp: Date.now() + SESSION_DAYS * 86400000 }));
  const token = payload + "." + sign(payload);
  setCookie(res, token, SESSION_DAYS * 86400);
}

export function clearSession(res) { setCookie(res, "", 0); }

function setCookie(res, value, maxAge) {
  const secure = process.env.NODE_ENV === "development" ? "" : "; Secure";
  res.setHeader("Set-Cookie", `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

export function readSession(req) {
  const header = req.headers.cookie || "";
  const m = header.split(/;\s*/).find(c => c.startsWith(COOKIE + "="));
  if (!m) return null;
  const token = m.slice(COOKIE.length + 1);
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data.uid || !(data.exp > Date.now())) return null;
    return data;
  } catch { return null; }
}

export function requireSession(req) {
  const s = readSession(req);
  if (!s) throw fail(401, "Entre na sua conta para continuar.");
  return s;
}

// ---------- Validação ----------
export function cleanEmail(v) {
  const e = String(v || "").trim().toLowerCase();
  if (e.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw fail(400, "Digite um e-mail válido.");
  return e;
}
export function cleanName(v) {
  const n = String(v || "").replace(/\s+/g, " ").trim();
  if (n.length < 2 || n.length > 24) throw fail(400, "O nome precisa ter de 2 a 24 letras.");
  return n;
}
export function cleanPassword(v, { checkStrength = false } = {}) {
  const p = String(v || "");
  if (!p) throw fail(400, "Digite a senha.");
  if (p.length > 72) throw fail(400, "A senha pode ter no máximo 72 caracteres.");
  if (checkStrength && p.length < 8) throw fail(400, "A senha precisa ter pelo menos 8 caracteres.");
  return p;
}

export const publicUser = u => ({ id: String(u._id), name: u.name, email: u.email, createdAt: u.createdAt, hasRecovery: !!u.recoveryHash });
