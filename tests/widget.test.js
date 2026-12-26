import test from "node:test";
import assert from "node:assert/strict";
import { hashKey, newKey, periodFrom, readBearer, resumo } from "../api/_lib/widget.js";
import "../js/widget-script.js";

const NOW = Date.parse("2026-12-26T15:00:00Z"), DAY = 86400000;
const period = { day: "2026-12-26", weekStart: Date.parse("2026-12-21T03:00:00Z"), now: NOW };

test("resumo: ofensiva, meta, XP da semana, vencidos e nível por língua", () => {
  const r = resumo({
    streak: { count: 5, lastDay: "2026-12-25" }, daily: { day: "2026-12-26", correct: 4 },
    xpLog: [{ t: NOW - DAY, xp: 30 }, { t: NOW - 9 * DAY, xp: 500 }],
    srs: { "sp-c1": { lastReview: 1, due: NOW - 1 }, "es-saludos-c1": { lastReview: 1, due: NOW - 1 }, "es-saludos-c2": { lastReview: 1, due: NOW + DAY }, "de-x-c1": { lastReview: null, due: 0 } },
    exams: [{ lang: "es", level: "B1", t: 2 }, { lang: "es", level: "A2", t: 1 }], prefs: { lang: "es" },
  }, period);
  assert.deepEqual([r.streak, r.studiedToday, r.correct, r.xpWeek, r.lang], [5, false, 4, 30, "es"]);
  assert.deepEqual(r.langs.map(l => [l.id, l.due, l.level]), [["en", 1, null], ["es", 1, "B1"], ["de", 0, null]]);
  assert.ok(r.langs.every(l => l.word && l.meaning));
});

test("resumo: ofensiva quebrada, dia novo e conta vazia zeram", () => {
  const r = resumo({ streak: { count: 9, lastDay: "2026-12-20" }, daily: { day: "2026-12-25", correct: 8 } }, period);
  assert.deepEqual([r.streak, r.correct], [0, 0]);
  assert.equal(resumo(null, period).lang, "en");
});

test("chave: formato conferido, hash diferente da chave", () => {
  const key = newKey();
  assert.equal(readBearer({ headers: { authorization: `Bearer ${key}` } }), key);
  for (const bad of ["", "Bearer x", `Basic ${key}`, `Bearer ${key}x`]) assert.equal(readBearer({ headers: { authorization: bad } }), null);
  assert.ok(!hashKey(key).includes(key));
});

test("dia e semana absurdos caem no relógio do servidor", () => {
  const p = q => periodFrom(new URLSearchParams(q), NOW);
  assert.equal(p({ day: "2026-12-25" }).day, "2026-12-25");
  assert.equal(p({ day: "1999-01-01" }).day, "2026-12-26");
  assert.equal(p({ day: "{}" }).day, "2026-12-26");
  assert.equal(p({ weekStart: "0" }).weekStart, NOW - 7 * DAY);
});

// Scriptable de mentira: o bastante para o script do widget rodar inteiro em cada tamanho
function fakeScriptable(family, { status = 200, offline = false, saved = null, data }) {
  const texts = [], calls = [];
  const stack = () => ({ addText: t => { const o = { centerAlignText() {} }; texts.push(t); return o; }, addImage: () => ({}), addStack: stack, addSpacer() {}, setPadding() {}, centerAlignContent() {}, presentMedium: async () => {} });
  const env = {
    args: { widgetParameter: null }, config: { widgetFamily: family, runsInApp: false }, Script: { setWidget: w => { env.widget = w; }, complete() {} },
    Request: class { constructor(u) { calls.push(this); this.url = u; } async loadJSON() { if (offline) throw new Error("offline"); this.response = { statusCode: status }; return data; } },
    FileManager: { local: () => ({ documentsDirectory: () => "/d", joinPath: (a, b) => a + "/" + b, fileExists: () => !!saved, readString: () => JSON.stringify(saved), writeString: (f, s) => { env.wrote = s; } }) },
    ListWidget: function () { return stack(); }, Color: Object.assign(function () {}, { dynamic: () => ({}) }), Size: function () {},
    Font: new Proxy({}, { get: () => () => ({}) }), SFSymbol: { named: () => ({ image: {} }) },
  };
  return { env, texts, calls };
}
const runScript = env => {
  const AsyncFunction = (async () => {}).constructor;
  return new AsyncFunction(...Object.keys(env), globalThis.LH.widgetScript("https://exemplo.test", "lh_teste"))(...Object.values(env));
};

test("script do iPhone roda em todos os tamanhos, sem chave na URL", async () => {
  const data = resumo({ streak: { count: 1, lastDay: "2026-12-26" }, daily: { day: "2026-12-26", correct: 3 } }, period);
  for (const f of ["small", "medium", "large", "extraLarge", "accessoryInline", "accessoryCircular", "accessoryRectangular"]) {
    const { env, texts, calls } = fakeScriptable(f, { data });
    await runScript(env);
    assert.ok(env.widget && texts.length, f);
    assert.ok(!texts.some(t => /undefined|NaN|null/.test(t)), `${f}: ${texts}`);
    assert.ok(!calls[0].url.includes("lh_teste"));
    assert.equal(calls[0].headers.Authorization, "Bearer lh_teste");
  }
});

test("script do iPhone: sem internet usa o último resumo; desligado avisa", async () => {
  const data = resumo({ streak: { count: 3, lastDay: "2026-12-26" }, daily: { day: "2026-12-26", correct: 7 } }, period);
  const off = fakeScriptable("medium", { offline: true, saved: { day: "2000-01-01", data } });
  await runScript(off.env);
  assert.ok(off.texts.includes("sem internet") && off.texts.some(t => t.startsWith("0/10")));
  const revoked = fakeScriptable("small", { status: 401, data: {} });
  await runScript(revoked.env);
  assert.ok(revoked.texts.some(t => t.includes("desligado")));
});
