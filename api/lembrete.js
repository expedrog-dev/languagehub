// GET /api/lembrete?hora=19:00  → evento diário para o calendário do aparelho (sem conta e sem guardar nada)
import { route, fail } from "./_lib/http.js";

const two = n => String(n).padStart(2, "0");

export function calendar(hora, site, now = new Date()) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora || "");
  if (!m) throw fail(400, "Horário inválido.");
  const day = d => `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}`;
  // horário sem fuso: toca na hora local de quem adicionou
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//languageHub//Lembrete//PT", "BEGIN:VEVENT",
    "UID:lembrete-diario@languagehub", `DTSTAMP:${day(now)}T${two(now.getUTCHours())}${two(now.getUTCMinutes())}00Z`,
    `DTSTART:${day(now)}T${m[1]}${m[2]}00`, "DURATION:PT15M", "RRULE:FREQ=DAILY", "SUMMARY:Estudar no languageHub", `URL:${site}`, "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Hora de estudar", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

export default route(["GET"], async (req, res) => {
  const host = String(req.headers.host || "").replace(/[^\w.:-]/g, "");
  const body = calendar(new URL(req.url, "http://x").searchParams.get("hora"), `https://${host}/`);
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", 'inline; filename="languagehub-lembrete.ics"');
  res.end(body);
});
