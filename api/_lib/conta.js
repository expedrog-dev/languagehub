// Segurança da conta: código de recuperação, trava de tentativas e exclusão dos dados.
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { clearSession, fail, requireSession } from "./http.js";

const MAX_FAILS = 8; // por chave, a cada 15 minutos (o banco apaga sozinho)
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789"; // sem letras que se confundem com números

export const hashPassword = p => bcrypt.hash(p, 10);

export function newRecoveryCode() {
  const chars = Array.from({ length: 16 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
  return chars.match(/.{4}/g).join("-");
}
const normalizeCode = v => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const hashCode = code => crypto.createHash("sha256").update(normalizeCode(code)).digest("hex");
export function sameCode(code, hash) {
  if (!hash || normalizeCode(code).length !== 16) return false;
  return crypto.timingSafeEqual(Buffer.from(hashCode(code), "hex"), Buffer.from(hash, "hex"));
}

// Conta a tentativa ANTES de conferir: pedidos simultâneos não passam da trava
export async function guard(db, key) {
  const attempts = db.collection("loginAttempts");
  const r = await attempts.findOneAndUpdate({ _id: key }, { $inc: { count: 1 }, $setOnInsert: { firstAt: new Date() } }, { upsert: true, returnDocument: "after" });
  if (r.count > MAX_FAILS) throw fail(429, "Muitas tentativas. Espere 15 minutos e tente de novo.");
  return () => attempts.deleteOne({ _id: key });
}

// Dono da sessão. Trocar a senha muda sessionVersion e derruba as sessões antigas; conta excluída também cai aqui.
export async function requireUser(req, res, db) {
  const session = requireSession(req);
  const user = ObjectId.isValid(session.uid) ? await db.collection("users").findOne({ _id: new ObjectId(session.uid) }) : null;
  if (!user || (user.sessionVersion || 0) !== (session.v || 0)) {
    clearSession(res);
    throw fail(401, "Sua sessão terminou. Entre de novo.");
  }
  return user;
}

export async function confirmPassword(db, user, password) {
  const release = await guard(db, "senha:" + user._id);
  if (!await bcrypt.compare(password, user.passHash)) throw fail(403, "A senha atual está incorreta.");
  await release();
}

export async function deleteAccount(db, user) {
  const uid = String(user._id);
  const wipe = () => Promise.all(["progress", "leaderboard", "widgetTokens"].map(c => db.collection(c).deleteOne({ _id: uid })));
  await wipe();
  await db.collection("users").deleteOne({ _id: user._id });
  await db.collection("loginAttempts").deleteMany({ _id: { $in: [user.email, "codigo:" + user.email, "senha:" + uid] } });
  await wipe(); // um salvamento que já estava a caminho pode ter recriado algo
}
