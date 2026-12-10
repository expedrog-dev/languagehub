// GET /api/leaderboard?period=week|all&weekStart=<ms>  → ranking com os nomes (sem e-mails)
import { ObjectId } from "mongodb";
import { getDb } from "./_lib/db.js";
import { route, send, readSession } from "./_lib/http.js";

const LIMIT = 50;

export default route(["GET"], async (req, res) => {
  const url = new URL(req.url, "http://x");
  const period = url.searchParams.get("period") === "all" ? "all" : "week";
  const now = Date.now();
  let weekStart = Number(url.searchParams.get("weekStart"));
  if (!Number.isFinite(weekStart) || weekStart > now + 86400000 || weekStart < now - 8 * 86400000) weekStart = now - 7 * 86400000;
  const session = readSession(req);
  const db = await getDb();
  const board = db.collection("leaderboard");

  // Semanal: só conta quem tem placar desta semana (weekStart do aluno dentro de ±1 dia, por causa de fusos)
  const weekFilter = { weekStart: { $gte: weekStart - 86400000 }, xpWeek: { $gt: 0 } };
  const filter = period === "week" ? weekFilter : { xpTotal: { $gt: 0 } };
  const sort = period === "week" ? { xpWeek: -1, xpTotal: -1 } : { xpTotal: -1 };
  const top = await board.find(filter).sort(sort).limit(LIMIT).toArray();

  // Garante a linha do próprio aluno, mesmo fora do top
  let mine = null;
  if (session) {
    mine = top.find(r => r._id === session.uid) || await board.findOne({ _id: session.uid });
  }
  const rows = top.slice();
  if (mine && !rows.some(r => r._id === mine._id)) rows.push(mine);

  const ids = rows.map(r => { try { return new ObjectId(r._id); } catch { return null; } }).filter(Boolean);
  const users = await db.collection("users").find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray();
  const names = new Map(users.map(u => [String(u._id), u.name]));

  let myRank = null;
  if (mine) {
    const score = period === "week" ? (mine.weekStart >= weekStart - 86400000 ? mine.xpWeek : 0) : mine.xpTotal;
    const key = period === "week" ? "xpWeek" : "xpTotal";
    myRank = score > 0 ? 1 + await board.countDocuments(Object.assign({}, filter, { [key]: { $gt: score } })) : null;
  }

  const out = rows.map((r, i) => {
    const week = r.weekStart >= weekStart - 86400000 ? r.xpWeek || 0 : 0;
    const me = !!session && r._id === session.uid;
    return {
      userId: r._id, me,
      name: names.get(r._id) || "Aluno",
      xpWeek: week, xpTotal: r.xpTotal || 0, streak: r.streak || 0,
      rank: me && myRank ? myRank : i + 1,
    };
  }).filter(r => r.me || (period === "week" ? r.xpWeek > 0 : r.xpTotal > 0));

  send(res, 200, { period, rows: out, total: await board.countDocuments(filter) });
});
