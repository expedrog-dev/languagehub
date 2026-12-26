// GET    /api/me                → quem está logado ({ user: null } se ninguém)
// PATCH  /api/me  { name }      → troca o nome que aparece no ranking
// DELETE /api/me  { password }  → apaga a conta e tudo o que é dela
import { getDb } from "./_lib/db.js";
import { route, send, readJson, readSession, clearSession, cleanName, cleanPassword, publicUser } from "./_lib/http.js";
import { confirmPassword, deleteAccount, requireUser } from "./_lib/conta.js";

export default route(["GET", "PATCH", "DELETE"], async (req, res) => {
  if (req.method === "GET" && !readSession(req)) return send(res, 200, { user: null });
  const db = await getDb();
  const user = await requireUser(req, res, db);
  if (req.method === "PATCH") {
    user.name = cleanName((await readJson(req)).name);
    await db.collection("users").updateOne({ _id: user._id }, { $set: { name: user.name } });
  }
  if (req.method === "DELETE") {
    await confirmPassword(db, user, cleanPassword((await readJson(req)).password));
    await deleteAccount(db, user);
    clearSession(res);
    return send(res, 200, { ok: true });
  }
  send(res, 200, { user: publicUser(user) });
});
