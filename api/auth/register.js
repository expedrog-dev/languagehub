// POST /api/auth/register  { name, email, password }  → cria a conta e já entra
import bcrypt from "bcryptjs";
import { getDb } from "../_lib/db.js";
import { route, send, readJson, cleanEmail, cleanName, cleanPassword, createSession, publicUser, fail } from "../_lib/http.js";

export default route(["POST"], async (req, res) => {
  const body = await readJson(req);
  const name = cleanName(body.name);
  const email = cleanEmail(body.email);
  const password = cleanPassword(body.password, { checkStrength: true });
  const db = await getDb();
  const user = { email, name, passHash: await bcrypt.hash(password, 10), createdAt: Date.now(), lastLoginAt: Date.now() };
  try {
    const r = await db.collection("users").insertOne(user);
    user._id = r.insertedId;
  } catch (err) {
    if (err && err.code === 11000) throw fail(409, "Já existe uma conta com esse e-mail. Tente entrar.");
    throw err;
  }
  createSession(res, user._id);
  send(res, 201, { user: publicUser(user) });
});
