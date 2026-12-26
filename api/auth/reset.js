// POST /api/auth/reset  { email, code, password }  → senha nova usando o código de recuperação, que só vale uma vez
import { getDb } from "../_lib/db.js";
import { route, send, readJson, cleanEmail, cleanPassword, createSession, publicUser, fail } from "../_lib/http.js";
import { guard, hashCode, hashPassword, newRecoveryCode, sameCode } from "../_lib/conta.js";

export default route(["POST"], async (req, res) => {
  const body = await readJson(req);
  const email = cleanEmail(body.email);
  const password = cleanPassword(body.password, { checkStrength: true });
  const db = await getDb();
  const release = await guard(db, "codigo:" + email);
  const users = db.collection("users");
  const user = await users.findOne({ email });
  const wrong = () => fail(401, "E-mail ou código de recuperação incorretos.");
  if (!user || !sameCode(body.code, user.recoveryHash)) throw wrong();
  const recoveryCode = newRecoveryCode();
  const sessionVersion = (user.sessionVersion || 0) + 1;
  // o hash antigo no filtro garante uso único mesmo com dois pedidos ao mesmo tempo
  const r = await users.updateOne({ _id: user._id, recoveryHash: user.recoveryHash },
    { $set: { passHash: await hashPassword(password), recoveryHash: hashCode(recoveryCode), sessionVersion, lastLoginAt: Date.now() } });
  if (!r.modifiedCount) throw wrong();
  await Promise.all([release(), db.collection("loginAttempts").deleteOne({ _id: email })]);
  createSession(res, user._id, sessionVersion);
  send(res, 200, { user: publicUser(Object.assign({}, user, { recoveryHash: "novo" })), recoveryCode });
});
