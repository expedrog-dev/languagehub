// GET    /api/widget  (Authorization: Bearer <chave>, ou sessão) → resumo para o widget
// POST   /api/widget  → cria a chave do widget (a anterior para de valer)
// DELETE /api/widget  → desliga o widget
import { getDb } from "./_lib/db.js";
import { route, send, fail } from "./_lib/http.js";
import { requireUser } from "./_lib/conta.js";
import { hashKey, newKey, periodFrom, readBearer, resumo } from "./_lib/widget.js";

export default route(["GET", "POST", "DELETE"], async (req, res) => {
  if (req.method === "GET" && req.headers.authorization) {
    const key = readBearer(req);
    const db = await getDb();
    const token = key && await db.collection("widgetTokens").findOne({ hash: hashKey(key) });
    if (!token) throw fail(401, "Este widget foi desligado. Crie um novo código na sua conta.");
    return send(res, 200, await summary(db, token._id, req));
  }
  const db = await getDb();
  const uid = String((await requireUser(req, res, db))._id);
  const tokens = db.collection("widgetTokens");
  if (req.method === "POST") {
    const key = newKey();
    await tokens.updateOne({ _id: uid }, { $set: { hash: hashKey(key), createdAt: Date.now() } }, { upsert: true });
    return send(res, 200, { key });
  }
  if (req.method === "DELETE") {
    await tokens.deleteOne({ _id: uid });
    return send(res, 200, { ok: true });
  }
  const [active, data] = await Promise.all([tokens.findOne({ _id: uid }, { projection: { _id: 1 } }), summary(db, uid, req)]);
  send(res, 200, Object.assign({ active: !!active }, data));
});

async function summary(db, uid, req) {
  const doc = await db.collection("progress").findOne({ _id: uid });
  return resumo(doc && doc.data, periodFrom(new URL(req.url, "http://x").searchParams));
}
