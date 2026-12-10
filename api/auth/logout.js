// POST /api/auth/logout  → sai da conta neste navegador
import { route, send, clearSession } from "../_lib/http.js";

export default route(["POST"], async (req, res) => {
  clearSession(res);
  send(res, 200, { ok: true });
});
