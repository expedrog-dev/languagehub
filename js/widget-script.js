// widget-script.js — monta o código que o aluno cola no app Scriptable (widget nativo de iPhone e iPad).
(function (LH) {
  // Este corpo roda dentro do Scriptable, não aqui: por isso vira texto com toString()
  /* global args, config, Script, Request, FileManager, ListWidget, Color, Font, Size, SFSymbol */
  async function corpo(BASE, KEY) {
    const INK = Color.dynamic(new Color("#2A302B"), new Color("#F2F5EE"));
    const SOFT = Color.dynamic(new Color("#5D675F"), new Color("#A9B5A8"));
    const PAPER = Color.dynamic(new Color("#E9F1E2"), new Color("#1E2620"));
    const CORAL = Color.dynamic(new Color("#C0453A"), new Color("#F09A91"));
    const GREEN = Color.dynamic(new Color("#3D7A32"), new Color("#86CD76"));
    const FIRE = Color.dynamic(new Color("#C45200"), new Color("#FF9600"));
    const pad = n => String(n).padStart(2, "0");
    const now = new Date();
    const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime();
    const fm = FileManager.local();
    const file = fm.joinPath(fm.documentsDirectory(), "languagehub-widget.json");

    let data = null, note = "";
    try {
      const req = new Request(`${BASE}/api/widget?day=${day}&weekStart=${monday}`);
      req.headers = { Authorization: `Bearer ${KEY}` };
      req.timeoutInterval = 12;
      const json = await req.loadJSON();
      const status = req.response.statusCode;
      if (status === 200) { data = json; fm.writeString(file, JSON.stringify({ day, data })); }
      else if (status === 401) note = "Widget desligado. Crie um novo código na sua conta.";
      else throw new Error(String(status));
    } catch (e) {
      // Sem internet: mostra o último resumo; de outro dia, os números de hoje voltam a zero
      if (fm.fileExists(file)) {
        const saved = JSON.parse(fm.readString(file));
        data = saved.data;
        if (saved.day !== day) { data.correct = 0; data.studiedToday = false; }
        note = "sem internet";
      } else note = "Sem internet. Tento de novo daqui a pouco.";
    }

    const w = new ListWidget();
    const family = config.widgetFamily || "medium";
    const lock = family.startsWith("accessory");
    w.refreshAfterDate = new Date(now.getTime() + 30 * 60000);
    const text = (box, value, font, color, lines = 1) => {
      const t = box.addText(String(value));
      t.font = font; t.lineLimit = lines; t.minimumScaleFactor = 0.7;
      if (color && !lock) t.textColor = color;
      return t;
    };
    const icon = (box, name, size, color) => {
      const i = box.addImage(SFSymbol.named(name).image);
      i.imageSize = new Size(size, size);
      if (!lock) i.tintColor = color;
    };
    if (!lock) w.backgroundColor = PAPER;

    if (!data) {
      text(w, "languageHub", Font.boldSystemFont(13), INK);
      text(w, note, Font.systemFont(12), SOFT, 3);
    } else {
      const wanted = String(args.widgetParameter || "").trim().toLowerCase();
      const lang = data.langs.find(l => l.id === wanted) || data.langs.find(l => l.id === data.lang) || data.langs[0];
      const due = data.langs.reduce((n, l) => n + l.due, 0);
      const days = `${data.streak} ${data.streak === 1 ? "dia" : "dias"}`;
      const left = Math.max(0, data.goal - data.correct);
      const goal = left ? `faltam ${left} acertos` : "meta batida!";
      w.url = `${BASE}/?lang=${lang.id}${lang.due ? "#revisoes" : ""}`;

      if (family === "accessoryInline") text(w, `🔥 ${days} · ${goal}`, Font.systemFont(12));
      else if (family === "accessoryCircular") {
        w.addAccessoryWidgetBackground = true;
        const row = w.addStack(); row.addSpacer(); icon(row, "flame.fill", 16); row.addSpacer();
        text(w, data.streak, Font.boldSystemFont(20)).centerAlignText();
      } else if (family === "accessoryRectangular") {
        text(w, lang.word, Font.boldSystemFont(15));
        text(w, lang.meaning, Font.systemFont(12));
        text(w, `🔥 ${days} · ${data.correct}/${data.goal} hoje`, Font.systemFont(12));
      } else {
        w.setPadding(14, 16, 14, 16);
        const top = w.addStack(); top.centerAlignContent(); top.spacing = 5;
        icon(top, "flame.fill", 18, data.studiedToday ? FIRE : SOFT);
        text(top, days, Font.boldSystemFont(17), data.studiedToday ? FIRE : SOFT);
        top.addSpacer();
        if (family !== "small") text(top, `${data.xpWeek} XP na semana`, Font.semiboldSystemFont(12), SOFT);
        w.addSpacer(3);
        text(w, `${Math.min(data.correct, data.goal)}/${data.goal} hoje · ${goal}`, Font.semiboldSystemFont(12), left ? INK : GREEN);
        w.addSpacer();
        text(w, `Palavra em ${lang.name.toLowerCase()}`, Font.semiboldSystemFont(11), SOFT);
        text(w, lang.word, Font.boldSystemFont(family === "small" ? 18 : 22), CORAL);
        text(w, lang.meaning, Font.systemFont(13), INK, 2);
        if (family !== "small") {
          w.addSpacer();
          const row = w.addStack(); row.spacing = 14;
          for (const l of data.langs) text(row, `${l.name}${l.level ? " " + l.level : ""}${l.due ? ` · ${l.due} p/ rever` : ""}`, Font.semiboldSystemFont(11), l.due ? INK : SOFT);
        } else if (due) text(w, `${due} para rever`, Font.semiboldSystemFont(11), SOFT);
        if (family === "large" || family === "extraLarge") {
          w.addSpacer();
          text(w, "Palavras de hoje", Font.semiboldSystemFont(11), SOFT);
          for (const l of data.langs) if (l.id !== lang.id) { w.addSpacer(4); text(w, `${l.word}: ${l.meaning}`, Font.systemFont(14), INK, 2); }
        }
        if (note && family !== "small") text(w, note, Font.systemFont(10), SOFT);
      }
    }
    if (config.runsInApp) await w.presentMedium();
    Script.setWidget(w);
    Script.complete();
  }

  LH.widgetScript = (base, key) => [
    "// Widget do languageHub para o app Scriptable (iPhone e iPad).",
    "// Este código tem a sua chave pessoal: ela só lê seu resumo de estudo. Não compartilhe.",
    "// Para fixar uma língua, escreva en, es ou de no campo Parameter do widget.",
    `await (${corpo.toString()})(${JSON.stringify(base)}, ${JSON.stringify(key)});`,
    "",
  ].join("\n");
})(globalThis.LH = globalThis.LH || {});
