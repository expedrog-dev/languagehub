// POST /api/auth/login  { email, password }  → entra na conta
import bcrypt from "bcryptjs";
import { guard } from "../_lib/conta.js";
import { getDb } from "../_lib/db.js";
import { route, send, readJson, cleanEmail, cleanPassword, createSession, publicUser, fail } from "../_lib/http.js";

const DUMMY_HASH = bcrypt.hashSync("languagehub-sem-conta", 10);

export default route(["POST"], async (req, res) => {
  const body = await readJson(req);
  const email = cleanEmail(body.email);
  const password = cleanPassword(body.password);
  const db = await getDb();
  const release = await guard(db, email);

  const user = await db.collection("users").findOne({ email });
  // compara mesmo sem usuário, para não dar pista de quais e-mails existem
  const ok = await bcrypt.compare(password, user ? user.passHash : DUMMY_HASH);
  if (!user || !ok) throw fail(401, "E-mail ou senha incorretos.");
  await release();
  await db.collection("users").updateOne({ _id: user._id }, { $set: { lastLoginAt: Date.now() } });
  createSession(res, user._id, user.sessionVersion);
  send(res, 200, { user: publicUser(user) });
});
