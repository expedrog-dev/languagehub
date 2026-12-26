// POST /api/auth/password  { current, password }  → troca a senha e sai dos outros aparelhos
import { getDb } from "../_lib/db.js";
import { route, send, readJson, cleanPassword, createSession } from "../_lib/http.js";
import { confirmPassword, hashPassword, requireUser } from "../_lib/conta.js";

export default route(["POST"], async (req, res) => {
  const db = await getDb();
  const user = await requireUser(req, res, db);
  const body = await readJson(req);
  const current = cleanPassword(body.current);
  const password = cleanPassword(body.password, { checkStrength: true });
  await confirmPassword(db, user, current);
  const sessionVersion = (user.sessionVersion || 0) + 1;
  await db.collection("users").updateOne({ _id: user._id }, { $set: { passHash: await hashPassword(password), sessionVersion } });
  createSession(res, user._id, sessionVersion);
  send(res, 200, { ok: true });
});
