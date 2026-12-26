// POST /api/auth/recovery  { password }  → cria um código de recuperação novo (o anterior para de valer)
import { getDb } from "../_lib/db.js";
import { route, send, readJson, cleanPassword } from "../_lib/http.js";
import { confirmPassword, hashCode, newRecoveryCode, requireUser } from "../_lib/conta.js";

export default route(["POST"], async (req, res) => {
  const db = await getDb();
  const user = await requireUser(req, res, db);
  await confirmPassword(db, user, cleanPassword((await readJson(req)).password));
  const recoveryCode = newRecoveryCode();
  await db.collection("users").updateOne({ _id: user._id }, { $set: { recoveryHash: hashCode(recoveryCode) } });
  send(res, 200, { recoveryCode });
});
