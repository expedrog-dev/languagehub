import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { calendar } from "../api/lembrete.js";

const url = p => new URL("../" + p, import.meta.url);
const text = p => readFileSync(url(p), "utf8");
const json = p => JSON.parse(text(p));

for (const [lang, file] of [["en", "content"], ["es", "es"], ["de", "de"]]) {
  test(`conteúdo ${lang}: ids únicos, temas e habilidades existem, gabarito válido`, () => {
    const d = json(`data/${file}.json`);
    const themes = new Set(d.themes.map(t => t.id)), skills = new Map(d.skills.map(s => [s.id, s.themeId]));
    const ids = [...d.themes, ...d.skills, ...d.flashcards, ...d.quizzes].map(x => x.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const x of [...d.flashcards, ...d.quizzes]) {
      assert.ok(themes.has(x.themeId), x.id);
      if (x.skill) assert.equal(skills.get(x.skill), x.themeId, x.id);
    }
    for (const q of d.quizzes) {
      assert.ok(q.options[q.answer], q.id);
      assert.equal(new Set(Object.values(q.options)).size, 4, q.id);
      if (q.type !== "video") assert.ok(!/texto anterior|mesmo texto/i.test(q.prompt), q.id);
    }
  });

  test(`áudio ${lang}: toda questão de escuta tem gravação`, () => {
    const listen = [...json(`data/${file}.json`).quizzes.filter(q => q.type === "audio"), ...json(`data/exams/${lang}.json`).items.filter(q => q.tts)];
    assert.ok(listen.length >= 24);
    for (const q of listen) assert.ok(q.tts && existsSync(url(q.audio)), q.id);
  });
}

test("offline: tudo que as páginas carregam está guardado e existe", () => {
  const shell = JSON.parse(text("sw.js").match(/SHELL = (\[[\s\S]*?\]);/)[1]);
  for (const p of shell) assert.ok(existsSync(url(p === "/" ? "index.html" : p.slice(1))), p);
  for (const page of ["index.html", "widget.html", "privacidade.html"]) {
    const html = text(page);
    for (const [, src] of html.matchAll(/(?:src|href)="((?:js|css|data)\/[^"?]+)/g)) if (/\.(js|css|woff2)$/.test(src)) assert.ok(shell.includes("/" + src), `${page}: ${src}`);
    assert.ok(!/<script(?![^>]*src=)|\son\w+="/.test(html), `${page} tem script embutido, que a política de segurança bloqueia`);
  }
});

test("lembrete: evento diário no horário pedido e horário inválido recusado", () => {
  const ics = calendar("07:30", "https://x.test/", new Date("2026-12-26T10:00:00Z"));
  assert.match(ics, /DTSTART:20261226T073000\r\n/);
  assert.match(ics, /RRULE:FREQ=DAILY/);
  for (const h of ["", null, "25:00", "7:30", "07:30\r\nX:1"]) assert.throws(() => calendar(h, "https://x.test/"), /Horário/);
});
