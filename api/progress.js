// GET /api/progress  → progresso salvo da conta ({ progress: null } se ainda não tem)
// PUT /api/progress  { progress, weekStart, streak }  → salva tudo e atualiza o placar do ranking
import { getDb } from "./_lib/db.js";
import { route, send, readJson } from "./_lib/http.js";
import { requireUser } from "./_lib/conta.js";
import { cleanProgress, boardFrom } from "./_lib/progress.js";

export default route(["GET", "PUT"], async (req, res) => {
  const db = await getDb();
  const uid = String((await requireUser(req, res, db))._id);
  if (req.method === "GET") {
    const doc = await db.collection("progress").findOne({ _id: uid });
    return send(res, 200, { progress: doc ? doc.data : null, updatedAt: doc ? doc.updatedAt : null });
  }
  const body = await readJson(req);
  const progress = cleanProgress(body.progress);
  const board = boardFrom(progress, body.weekStart, body.streak);
  const now = Date.now();
  await Promise.all([
    db.collection("progress").updateOne({ _id: uid }, { $set: { data: progress, updatedAt: now } }, { upsert: true }),
    db.collection("leaderboard").updateOne({ _id: uid }, { $set: board }, { upsert: true }),
  ]);
  send(res, 200, { ok: true, updatedAt: now, board });
});
