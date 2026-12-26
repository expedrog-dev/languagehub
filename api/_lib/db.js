// Conexão com o MongoDB Atlas, reaproveitada entre chamadas da mesma função na Vercel.
//
// Coleções:
//   users        { _id, email (único), name, passHash, recoveryHash (sha256 do código), sessionVersion, createdAt, lastLoginAt }
//   progress     { _id: userId, data: UserProgress, updatedAt }
//   leaderboard  { _id: userId, xpTotal, xpWeek, weekStart, streak, updatedAt }
//   widgetTokens { _id: userId, hash (sha256 da chave), createdAt }
//   loginAttempts{ _id: email | "codigo:"+email | "senha:"+userId, count, firstAt }   (expira sozinho, trava força bruta)
import { MongoClient } from "mongodb";

let clientPromise = globalThis.__lhMongo || null;
let indexesReady = globalThis.__lhIndexes || null;

// Permite trocar o banco nos testes
export function __setDbForTests(db) {
  clientPromise = Promise.resolve({ db: () => db });
  indexesReady = Promise.resolve();
}

function getClient() {
  if (clientPromise) return clientPromise;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw Object.assign(new Error("MONGODB_URI não configurada"), { status: 500, publicMessage: "O servidor ainda não foi configurado." });
  const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 });
  clientPromise = globalThis.__lhMongo = client.connect();
  clientPromise.catch(() => { clientPromise = globalThis.__lhMongo = null; });
  return clientPromise;
}

export async function getDb() {
  const client = await getClient();
  const db = client.db(process.env.MONGODB_DB || "languagehub");
  if (!indexesReady) {
    indexesReady = globalThis.__lhIndexes = Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("leaderboard").createIndex({ xpTotal: -1 }),
      db.collection("leaderboard").createIndex({ weekStart: -1, xpWeek: -1 }),
      db.collection("widgetTokens").createIndex({ hash: 1 }),
      db.collection("loginAttempts").createIndex({ firstAt: 1 }, { expireAfterSeconds: 15 * 60 }),
    ]).catch(err => { indexesReady = globalThis.__lhIndexes = null; throw err; });
  }
  await indexesReady;
  return db;
}
