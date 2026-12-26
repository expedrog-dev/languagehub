// Conta de ponta a ponta, com um MongoDB temporário em memória.
// Precisa do mongodb-memory-server: LH_TEST_DEPS=<pasta que tem node_modules/mongodb-memory-server> npm test
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { hashCode, newRecoveryCode, sameCode } from "../api/_lib/conta.js";

test("código de recuperação: formato, tolera espaços e minúsculas, recusa errado", () => {
  const code = newRecoveryCode();
  assert.match(code, /^([A-Z0-9]{4}-){3}[A-Z0-9]{4}$/);
  assert.ok(sameCode(code.toLowerCase().replaceAll("-", " "), hashCode(code)));
  assert.ok(!sameCode(newRecoveryCode(), hashCode(code)));
  for (const bad of ["", null, "----", code.slice(1)]) assert.ok(!sameCode(bad, hashCode(code)));
  assert.ok(!sameCode(code, undefined));
});

const deps = process.env.LH_TEST_DEPS;
test("conta: trocar senha, recuperar, sessões antigas e exclusão", { skip: deps ? false : "sem LH_TEST_DEPS" }, async t => {
  const { MongoMemoryServer } = createRequire(path.join(path.resolve(deps), "x.js"))("mongodb-memory-server");
  const mongo = await MongoMemoryServer.create();
  Object.assign(process.env, { MONGODB_URI: mongo.getUri(), MONGODB_DB: "teste", SESSION_SECRET: "so-para-teste-local-123456" });
  const { getDb } = await import("../api/_lib/db.js");
  const db = await getDb();
  t.after(async () => { await (await globalThis.__lhMongo).close(); await mongo.stop(); });

  const call = async (route, { method = "POST", body, cookie, headers = {} } = {}) => {
    const { default: handler } = await import(`../api/${route}.js`);
    const out = {};
    const res = { setHeader: (k, v) => { out[k.toLowerCase()] = v; }, end: s => { out.body = JSON.parse(s); } };
    await handler({ method, url: "/api/" + route, body, headers: { cookie: cookie || "", ...headers } }, res);
    return { status: res.statusCode, body: out.body, cookie: out["set-cookie"] && out["set-cookie"].split(";")[0] };
  };
  const conta = { name: "Teste", email: "a@exemplo.test", password: "senha-um-123" };
  const reg = await call("auth/register", { body: conta });
  assert.equal(reg.status, 201);
  assert.ok(reg.body.recoveryCode && reg.body.user.hasRecovery && !JSON.stringify(reg.body).includes("Hash"));
  const uid = reg.body.user.id;
  const progress = { xpLog: [{ t: Date.now(), xp: 10, reason: "flashcard" }] };
  assert.equal((await call("progress", { method: "PUT", cookie: reg.cookie, body: { progress } })).status, 200);
  assert.equal((await call("widget", { cookie: reg.cookie })).status, 200);

  // trocar a senha: a atual é conferida e os outros aparelhos saem
  assert.equal((await call("auth/password", { cookie: reg.cookie, body: { current: "errada", password: "senha-dois-123" } })).status, 403);
  assert.equal((await call("auth/password", { cookie: reg.cookie, body: { current: conta.password, password: "curta" } })).status, 400);
  const troca = await call("auth/password", { cookie: reg.cookie, body: { current: conta.password, password: "senha-dois-123" } });
  assert.equal(troca.status, 200);
  assert.equal((await call("progress", { method: "GET", cookie: reg.cookie })).status, 401);
  assert.equal((await call("me", { method: "GET", cookie: troca.cookie })).body.user.id, uid);
  assert.equal((await call("auth/login", { body: conta })).status, 401);

  // recuperar: código errado não entra, certo entra e só vale uma vez
  const reset = code => call("auth/reset", { body: { email: conta.email, code, password: "senha-tres-123" } });
  assert.equal((await reset(newRecoveryCode())).status, 401);
  const rec = await reset(reg.body.recoveryCode);
  assert.equal(rec.status, 200);
  assert.notEqual(rec.body.recoveryCode, reg.body.recoveryCode);
  assert.equal((await reset(reg.body.recoveryCode)).status, 401);
  assert.equal((await call("me", { method: "GET", cookie: troca.cookie })).status, 401);
  const novo = await call("auth/recovery", { cookie: rec.cookie, body: { password: "senha-tres-123" } });
  assert.equal(novo.status, 200);
  assert.equal((await reset(rec.body.recoveryCode)).status, 401);

  // trava: depois de 8 erros nem o código certo passa, e a resposta não revela se o e-mail existe
  for (let i = 0; i < 8; i++) await reset(newRecoveryCode());
  assert.equal((await reset(novo.body.recoveryCode)).status, 429);
  const nada = await call("auth/reset", { body: { email: "ninguem@exemplo.test", code: newRecoveryCode(), password: "senha-tres-123" } });
  assert.deepEqual([nada.status, nada.body.error], [401, "E-mail ou código de recuperação incorretos."]);

  // outra origem não consegue apagar
  assert.equal((await call("me", { method: "DELETE", cookie: rec.cookie, body: { password: "senha-tres-123" }, headers: { origin: "https://mau.test", host: "x" } })).status, 403);
  assert.equal((await call("me", { method: "DELETE", cookie: rec.cookie, body: { password: "errada" } })).status, 403);
  assert.equal((await call("me", { method: "DELETE", cookie: rec.cookie, body: { password: "senha-tres-123" } })).status, 200);
  for (const c of ["users", "progress", "leaderboard", "widgetTokens"]) assert.equal(await db.collection(c).countDocuments(), 0, c);
  assert.equal((await call("progress", { method: "PUT", cookie: rec.cookie, body: { progress } })).status, 401);
  assert.equal(await db.collection("progress").countDocuments(), 0);
});
