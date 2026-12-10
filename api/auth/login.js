// POST /api/auth/login  { email, password }  → entra na conta
import bcrypt from "bcryptjs";
import { getDb } from "../_lib/db.js";
import { route, send, readJson, cleanEmail, cleanPassword, createSession, publicUser, fail } from "../_lib/http.js";

const MAX_FAILS = 8; // por e-mail, a cada 15 minutos
const DUMMY_HASH = bcrypt.hashSync("languagehub-sem-conta", 10);

export default route(["POST"], async (req, res) => {
  const body = await readJson(req);
  const email = cleanEmail(body.email);
  const password = cleanPassword(body.password);
  const db = await getDb();
  const attempts = db.collection("loginAttempts");
  const lock = await attempts.findOne({ _id: email });
  if (lock && lock.count >= MAX_FAILS) throw fail(429, "Muitas tentativas. Espere 15 minutos e tente de novo.");

  const user = await db.collection("users").findOne({ email });
  // compara mesmo sem usuário, para não dar pista de quais e-mails existem
  const ok = await bcrypt.compare(password, user ? user.passHash : DUMMY_HASH);
  if (!user || !ok) {
    await attempts.updateOne({ _id: email }, { $inc: { count: 1 }, $setOnInsert: { firstAt: new Date() } }, { upsert: true });
    throw fail(401, "E-mail ou senha incorretos.");
  }
  await attempts.deleteOne({ _id: email });
  await db.collection("users").updateOne({ _id: user._id }, { $set: { lastLoginAt: Date.now() } });
  createSession(res, user._id);
  send(res, 200, { user: publicUser(user) });
});
