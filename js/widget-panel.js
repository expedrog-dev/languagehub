// widget-panel.js — mini-painel: o resumo do dia numa janela pequena, em qualquer aparelho.
// Usa a conta quando há sessão; sem conta ou sem internet, usa o que está neste navegador.
(function (LH) {
  const el = document.getElementById("panel");
  let remote = null;

  const period = () => {
    const now = new Date();
    return { day: LH.store.today(now), weekStart: new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)).getTime() };
  };
  function draw() {
    const local = LH.resumo(LH.store.load(), period());
    const d = remote && remote.day === period().day && remote.data.updatedAt >= local.updatedAt ? remote.data : local;
    const lang = d.langs.find(l => l.id === d.lang), left = Math.max(0, d.goal - d.correct);
    el.innerHTML = `
      <section class="card"><div class="top"><span class="streak ${d.studiedToday ? "on" : ""}">🔥 ${d.streak} ${d.streak === 1 ? "dia" : "dias"}</span><span class="soft">${d.xpWeek} XP na semana</span></div>
        <div class="bar"><i style="width:${Math.min(1, d.correct / d.goal) * 100}%"></i></div>
        <span class="soft">${left ? `${d.correct}/${d.goal} acertos hoje` : "Meta de hoje batida!"}</span></section>
      <section class="card"><span class="soft">Palavra em ${lang.name.toLowerCase()}</span><p class="word" lang="${lang.id}">${lang.word}</p><span>${lang.meaning}</span></section>
      <nav class="card langs" aria-label="Abrir o caderno">${d.langs.map(l => `<a href="./?lang=${l.id}${l.due ? "#revisoes" : ""}">${LH.langs.get(l.id).flag}<span>${l.name}${l.level ? ` · ${l.level}` : ""}</span><span class="soft">${l.due ? `${l.due} para rever` : "em dia"}</span></a>`).join("")}</nav>`;
  }
  async function refresh() {
    const p = period();
    try {
      const res = await fetch(`api/widget?day=${p.day}&weekStart=${p.weekStart}`, { credentials: "same-origin" });
      remote = res.ok ? { day: p.day, data: await res.json() } : null;
    } catch (e) { /* sem internet: fica com o que já tem */ }
    draw();
  }
  draw();
  refresh();
  setInterval(refresh, 5 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  window.addEventListener("storage", () => location.reload());
})(window.LH = window.LH || {});
