import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanProgress } from "../api/_lib/progress.js";

globalThis.LH = globalThis.LH || {};
globalThis.window = globalThis;
await import("../js/langs.js");
await import("../js/exam-core.js");
const { examCore: core, langs } = globalThis.LH;
const json = p => JSON.parse(readFileSync(new URL("../" + p, import.meta.url)));
const st = (lv, ok, n = 10) => ({ lv, ok, n });

test("prova sobe com 70%, desce sem aprovação e para depois de aprovar", () => {
  assert.equal(core.nextLevel([st("A2", 7)]), "B1");
  assert.equal(core.nextLevel([st("A2", 6)]), "A1");
  assert.equal(core.nextLevel([st("A2", 8), st("B1", 3)]), null);
  assert.equal(core.nextLevel([st("B1", 3), st("A2", 9)]), null);
  assert.equal(core.nextLevel([st("C2", 10)]), null);
  assert.equal(core.nextLevel([st("A1", 1)]), null);
});

test("resultado é o maior nível aprovado", () => {
  assert.equal(core.finalLevel([st("A2", 8), st("B1", 7), st("B2", 2)]), "B1");
  assert.equal(core.finalLevel([st("A1", 2)]), "Pré-A1");
});

test("escrita ignora maiúscula e pontuação, mas cobra acento", () => {
  assert.ok(core.checkWrite("¿como te llamas", ["¿Como te llamas?"]));
  assert.ok(!core.checkWrite("manana", ["mañana"]));
  assert.ok(!core.checkWrite("  ", ["x"]));
});

test("etapa prefere questões que ainda não caíram", () => {
  const bank = json("data/exams/es.json").items;
  const first = core.pickStage(bank, "A1");
  assert.equal(first.length, 10);
  const second = core.pickStage(bank, "A1", { used: new Set(first.map(i => i.id)) });
  assert.equal(second.filter(i => first.includes(i)).length, 0);
});

for (const code of langs.ORDER) test(`conteúdo e prova íntegros: ${code}`, () => {
  const l = langs.get(code), c = json(l.content), bank = json(l.exam).items;
  const themes = new Set(c.themes.map(t => t.id)), groups = new Set(c.groups.map(g => g.id)), skills = new Set(c.skills.map(s => s.id));
  const ids = new Set();
  for (const t of c.themes) assert.ok(groups.has(t.group), t.id);
  for (const x of [...c.flashcards, ...c.quizzes]) {
    assert.ok(!ids.has(x.id), x.id); ids.add(x.id);
    assert.ok(themes.has(x.themeId) && skills.has(x.skill), x.id);
    assert.equal(langs.ofItem(x.id), code);
  }
  for (const q of c.quizzes) {
    assert.ok(q.options[q.answer], q.id);
    assert.equal(new Set(Object.values(q.options)).size, 4, q.id);
  }
  for (const lv of core.LEVELS) for (const sk of core.SKILLS) {
    const its = bank.filter(i => i.level === lv && i.skill === sk);
    assert.ok(its.length >= core.PER_SKILL * 2, `${lv} ${sk}`);
    for (const i of its) assert.ok(sk === "write" ? i.accept.length : i.options.length === 4 && new Set(i.options).size === 4 && i.options[i.answer], i.id);
  }
});

test("servidor guarda provas válidas e descarta lixo", () => {
  const ok = { id: "p1", lang: "de", t: Date.now(), level: "B1", secs: 300, stages: [st("B1", 8)], skills: { gram: [2, 2], hack: [1, 1] }, used: ["x-de-b1-gram-1"], extra: "x" };
  const out = cleanProgress({ exams: [ok, { ...ok, lang: "xx" }, null, { ...ok, level: "Z9" }] });
  assert.equal(out.exams.length, 1);
  assert.deepEqual(out.exams[0].skills, { gram: [2, 2] });
  assert.equal(out.exams[0].extra, undefined);
});
