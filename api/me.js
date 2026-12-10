// GET   /api/me            → quem está logado ({ user: null } se ninguém)
// PATCH /api/me  { name }  → troca o nome que aparece no ranking
import { ObjectId } from "mongodb";
import { getDb } from "./_lib/db.js";
import { route, send, readJson, readSession, requireSession, clearSession, cleanName, publicUser } from "./_lib/http.js";

export default route(["GET", "PATCH"], async (req, res) => {
  if (req.method === "GET" && !readSession(req)) return send(res, 200, { user: null });
  const session = requireSession(req);
  const db = await getDb();
  let _id;
  try { _id = new ObjectId(session.uid); } catch { clearSession(res); return send(res, 401, { error: "Sessão inválida. Entre de novo." }); }
  const users = db.collection("users");
  if (req.method === "PATCH") {
    const { name } = await readJson(req);
    await users.updateOne({ _id }, { $set: { name: cleanName(name) } });
  }
  const user = await users.findOne({ _id });
  if (!user) { clearSession(res); return send(res, 401, { error: "Conta não encontrada. Entre de novo." }); }
  send(res, 200, { user: publicUser(user) });
});
