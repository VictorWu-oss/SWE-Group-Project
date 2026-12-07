// Serves the exported Expo web build with a single-page-app fallback (like
// Azure's navigationFallback) for the end-to-end tests.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const root = normalize(
  process.argv[2] || "packages/mobile-app/dist"
);
const port = Number(process.argv[3] || 8100);
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf"
};

createServer(async (request, response) => {
  const path = decodeURIComponent(
    new URL(request.url, "http://x").pathname
  );
  let file = join(
    root,
    normalize(path).replace(/^(\.\.[/\\])+/, "")
  );
  try {
    if ((await stat(file)).isDirectory())
      file = join(file, "index.html");
  } catch {
    file = join(root, "index.html");
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      "Content-Type":
        types[extname(file)] || "application/octet-stream"
    });
    response.end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
}).listen(port, "127.0.0.1", () =>
  console.log(`Serving ${root} on http://127.0.0.1:${port}`)
);
