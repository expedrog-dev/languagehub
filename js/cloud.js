// cloud.js — conta do aluno e conversa com o servidor (Vercel + MongoDB Atlas).
//
// Estados (cloud.status):
//   checking → ainda descobrindo
//   offline  → não há servidor (GitHub Pages, arquivo local) ou internet: tudo fica no navegador
//              (com noNet = true, a conta volta sozinha quando a internet voltar)
//   guest    → servidor ok, mas ninguém logado: estuda no navegador e vê o ranking
//   signed   → logado: progresso salvo na conta e placar no ranking
(function (LH) {
  const API = "api";
  const cloud = {
    status: "checking",
    noNet: false,
    sync: "local",          // local | loading | saving | saved | error
    user: null,             // { id, name, email }
    board: { week: null, all: null }, // último ranking baixado
    boardState: "idle",     // idle | loading | ready | error
    listeners: new Set(),
    progressListeners: new Set(),
  };
  let progTimer = null, progBusy = false, lastSent = "", progReady = false;

  const notify = () => cloud.listeners.forEach(fn => { try { fn(); } catch (e) {} });
  cloud.subscribe = fn => { cloud.listeners.add(fn); return () => cloud.listeners.delete(fn); };
  cloud.onProgress = fn => { cloud.progressListeners.add(fn); return () => cloud.progressListeners.delete(fn); };
  const setSync = s => { if (cloud.sync !== s) { cloud.sync = s; notify(); } };

  // ---------- HTTP ----------
  async function call(path, { method = "GET", body, keepalive = false, timeout = 12000 } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    let res;
    try {
      res = await fetch(`${API}/${path}`, {
        method, keepalive, signal: ctrl.signal, credentials: "same-origin",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw Object.assign(new Error("Sem conexão com o servidor. Confira a internet e tente de novo."), { network: true });
    } finally { clearTimeout(timer); }
    const isJson = (res.headers.get("content-type") || "").includes("application/json");
    const data = isJson ? await res.json().catch(() => ({})) : null;
    if (!isJson) throw Object.assign(new Error("Servidor indisponível."), { noApi: true, status: res.status });
    if (!res.ok) throw Object.assign(new Error(data.error || "Algo deu errado. Tente de novo."), { status: res.status });
    return data;
  }

  // ---------- Início ----------
  async function init() {
    if (location.protocol === "file:") { cloud.status = "offline"; notify(); return; }
    try {
      const { user } = await call("me", { timeout: 10000 });
      cloud.noNet = false;
      if (!user) { cloud.status = "guest"; notify(); return; }
      await enter(user);
    } catch (e) {
      cloud.status = e.status === 401 ? "guest" : "offline";
      cloud.noNet = !!e.network;
      notify();
    }
  }

  async function enter(user) {
    cloud.user = user;
    cloud.status = "signed";
    cloud.board = { week: null, all: null };
    setSync("loading");
    notify();
    await loadProgress();
  }

  // ---------- Conta ----------
  async function register(name, email, password) {
    const { user, recoveryCode } = await call("auth/register", { method: "POST", body: { name, email, password } });
    await enter(user);
    return recoveryCode;
  }
  async function login(email, password) {
    const { user } = await call("auth/login", { method: "POST", body: { email, password } });
    await enter(user);
  }
  async function resetPassword(email, code, password) {
    const { user, recoveryCode } = await call("auth/reset", { method: "POST", body: { email, code, password } });
    await enter(user);
    return recoveryCode;
  }
  const changePassword = (current, password) => call("auth/password", { method: "POST", body: { current, password } });
  async function newRecovery(password) {
    const { recoveryCode } = await call("auth/recovery", { method: "POST", body: { password } });
    if (cloud.user) cloud.user.hasRecovery = true;
    return recoveryCode;
  }
  async function deleteAccount(password) {
    await call("me", { method: "DELETE", body: { password } });
    leave();
  }
  async function logout() {
    await flush();
    try { await call("auth/logout", { method: "POST" }); } catch (e) {}
    leave();
  }
  function leave() {
    clearTimeout(progTimer);
    cloud.user = null;
    cloud.status = "guest";
    progReady = false;
    lastSent = "";
    setSync("local");
    // limpa o progresso deste navegador para o próximo aluno não ver o seu
    const keepTutorial = LH.store.load().prefs.tutorialDone;
    LH.store.replace(null);
    LH.store.load().prefs.tutorialDone = keepTutorial;
    cloud.board = { week: null, all: null };
    cloud.progressListeners.forEach(fn => { try { fn(); } catch (e) {} });
    notify();
  }
  async function rename(name) {
    const { user } = await call("me", { method: "PATCH", body: { name } });
    cloud.user = user;
    LH.store.load().user.name = user.name;
    cloud.board = { week: null, all: null };
    notify();
  }

  // ---------- Progresso ----------
  async function loadProgress() {
    const local = LH.store.load();
    let remote;
    try { remote = (await call("progress")).progress; }
    catch (e) {
      if (e.status === 401) return expired();
      setSync("error");
      setTimeout(() => { if (cloud.status === "signed" && !progReady) loadProgress(); }, 15000);
      return;
    }
    // Progresso do navegador só entra se for sem dono ou da mesma conta
    const usable = !local.user.id || local.user.id === cloud.user.id;
    let merged;
    if (remote) merged = usable ? LH.store.merge(local, remote) : LH.store.normalize(remote);
    else merged = usable ? LH.store.normalize(local) : LH.store.normalize(null);
    merged.user.id = cloud.user.id;
    merged.user.name = cloud.user.name;
    merged.xpLog = LH.store.compactXp(merged.xpLog);
    LH.store.replace(merged);
    progReady = true;
    cloud.progressListeners.forEach(fn => { try { fn(); } catch (e) {} });
    setSync("saved");
    pushProgress();
  }

  function payload() {
    const data = LH.store.normalize(LH.store.load());
    data.xpLog = LH.store.compactXp(data.xpLog);
    return { progress: data, weekStart: LH.xp.weekStart(), streak: LH.store.currentStreak() };
  }

  function scheduleProgress(delay = 1500) {
    if (cloud.status !== "signed" || !progReady) return;
    clearTimeout(progTimer);
    progTimer = setTimeout(pushProgress, delay);
  }

  async function pushProgress({ keepalive = false } = {}) {
    if (cloud.status !== "signed" || !progReady) return;
    if (progBusy) return scheduleProgress(800);
    const body = payload();
    // ignora o carimbo de hora ao comparar: só envia se o progresso mudou de verdade
    const key = JSON.stringify(Object.assign({}, body, { progress: Object.assign({}, body.progress, { updatedAt: 0 }) }));
    if (key === lastSent) { setSync("saved"); return; }
    progBusy = true;
    setSync("saving");
    try {
      // keepalive só aceita corpos pequenos (até 64 KB)
      await call("progress", { method: "PUT", body, keepalive: keepalive && key.length < 60000 });
      lastSent = key;
      setSync("saved");
      cloud.board = { week: null, all: null };
    } catch (e) {
      if (e.status === 401) expired();
      else { setSync("error"); scheduleProgress(15000); }
    } finally { progBusy = false; }
  }

  async function flush() { clearTimeout(progTimer); await pushProgress(); }

  function expired() {
    cloud.user = null;
    cloud.status = "guest";
    progReady = false;
    setSync("local");
    notify();
    if (LH.ui) LH.ui.toast("Sua sessão expirou. Entre de novo para salvar o progresso.");
  }

  // ---------- Ranking ----------
  async function loadBoard(period) {
    if (!cloud.hasServer()) return;
    cloud.boardState = cloud.board[period] ? "ready" : "loading";
    notify();
    try {
      cloud.board[period] = await call(`leaderboard?period=${period}&weekStart=${LH.xp.weekStart()}`);
      cloud.boardState = "ready";
    } catch (e) { cloud.boardState = "error"; }
    notify();
  }

  // Linhas no formato da tela de ranking
  function leaderboard(period) {
    const data = cloud.board[period];
    if (!data) return [];
    const key = period === "week" ? "xpWeek" : "xpTotal";
    const rows = data.rows.map(r => Object.assign({}, r, { avatarColor: colorFor(r.userId) }));
    // a própria linha usa os números do navegador (mais frescos que os do servidor)
    if (cloud.status === "signed") {
      const t = LH.xp.totals();
      const me = { userId: cloud.user.id, me: true, name: cloud.user.name, avatarColor: colorFor(cloud.user.id), xpWeek: t.week, xpTotal: t.total, streak: LH.store.currentStreak() };
      const mine = rows.find(r => r.me);
      if (mine) Object.assign(mine, me);
      else if (me[key] > 0) rows.push(me);
    }
    rows.sort((a, b) => b[key] - a[key] || (a.me ? -1 : b.me ? 1 : 0));
    rows.forEach((r, i) => { r.rank = i + 1; r.score = r[key]; });
    return rows;
  }

  const COLORS = ["#C2410C", "#1D4ED8", "#7C3AED", "#047857", "#B45309", "#BE123C", "#0369A1", "#4D7C0F", "#2E6A45"];
  function colorFor(id) {
    let h = 0;
    for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return COLORS[h % COLORS.length];
  }

  // Qualquer salvamento local também vai para a conta
  LH.store.onSave(() => scheduleProgress());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { clearTimeout(progTimer); pushProgress({ keepalive: true }); }
  });

  window.addEventListener("online", () => { if (cloud.noNet) init(); else if (cloud.sync === "error") scheduleProgress(0); });

  Object.assign(cloud, {
    init, register, login, logout, rename, resetPassword, changePassword, newRecovery, deleteAccount, widget: method => call("widget", { method }), loadBoard, leaderboard, flush,
    isSignedIn: () => cloud.status === "signed",
    hasServer: () => cloud.status === "guest" || cloud.status === "signed",
    canSave: () => cloud.status === "signed",
  });
  LH.cloud = cloud;
})(window.LH = window.LH || {});
