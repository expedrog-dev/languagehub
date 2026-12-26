// Roda o site e a API no Mac, com um MongoDB temporário em memória (nada vai para o banco real).
// Uso: node scripts/dev-local.mjs <pasta que tem node_modules/mongodb-memory-server> [porta]
import http from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [, , depsDir, port = "8791"] = process.argv;
if (!depsDir) { console.error("Diga a pasta que tem o mongodb-memory-server instalado."); process.exit(1); }
const { MongoMemoryServer } = createRequire(path.join(path.resolve(depsDir), "x.js"))("mongodb-memory-server");
const mongo = await MongoMemoryServer.create();
Object.assign(process.env, { MONGODB_URI: mongo.getUri(), MONGODB_DB: "languagehub-dev", SESSION_SECRET: "so-para-teste-local-123456", NODE_ENV: "development" });

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".webmanifest": "application/manifest+json" };
http.createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  try {
    if (/^\/api\/[a-z/]+$/.test(url)) {
      const mod = await import(pathToFileURL(path.join(root, url + ".js")).href);
      return await mod.default(req, res);
    }
    const file = path.join(root, url === "/" ? "index.html" : url);
    if (!file.startsWith(root + path.sep)) throw new Error("fora da pasta");
    const body = await readFile(file).catch(() => readFile(file + ".html"));
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || (path.extname(file) ? "application/octet-stream" : TYPES[".html"]), "Cache-Control": "no-store" });
    res.end(body);
  } catch { if (!res.headersSent) res.writeHead(404); res.end("Não encontrado"); }
}).listen(+port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
