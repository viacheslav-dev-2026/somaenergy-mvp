// Minimal dependency-free static server for local smoke tests.
// Mirrors GitHub Pages by exposing the repository at /somaenergy-mvp/ as well as /.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml; charset=utf-8"
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || `${host}:${port}`}`);
    if (url.pathname === "/somaenergy-mvp") {
      res.writeHead(308, { Location: `/somaenergy-mvp/${url.search}` });
      res.end();
      return;
    }

    let pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith("/somaenergy-mvp/")) pathname = pathname.slice("/somaenergy-mvp".length);
    if (pathname.endsWith("/")) pathname += "index.html";

    const filePath = path.resolve(root, `.${pathname}`);
    const rel = path.relative(root, filePath);
    if (
      rel.startsWith("..") ||
      path.isAbsolute(rel) ||
      rel.split(path.sep).some((part) => part.startsWith(".") || part === "node_modules")
    ) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }

    const info = await stat(filePath);
    if (!info.isFile()) throw Object.assign(new Error("Not found"), { code: "ENOENT" });
    const body = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": types[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Content-Length": body.byteLength,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (error) {
    const status = error && error.code === "ENOENT" ? 404 : 400;
    res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.end(status === 404 ? "Not found" : "Bad request");
  }
});

server.listen(port, host, () => {
  console.log(`SomaReset static server: http://${host}:${port}/somaenergy-mvp/`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
