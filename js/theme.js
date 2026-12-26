// theme.js — claro, escuro ou automático. Roda no <head> para a página já abrir na cor certa. A escolha é do aparelho, não da conta.
(function (LH) {
  const KEY = "languagehub:tema";
  const OPTIONS = ["auto", "light", "dark"];
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  let choice = "auto";
  try { const v = localStorage.getItem(KEY); if (OPTIONS.includes(v)) choice = v; } catch (e) {}

  function apply() {
    const dark = choice === "dark" || (choice === "auto" && system.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? "#161B17" : "#F2F5EE";
  }
  function set(v) {
    choice = OPTIONS.includes(v) ? v : "auto";
    try { localStorage.setItem(KEY, choice); } catch (e) {}
    apply();
  }
  system.addEventListener("change", apply);
  apply();
  LH.theme = { get: () => choice, set };
})(window.LH = window.LH || {});
