import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.argv[2] ?? 4180);
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".webp": "image/webp",
  ".md": "text/plain; charset=utf-8",
};

createServer(async (request, response) => {
  if (!["GET", "HEAD"].includes(request.method)) {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  try {
    const path = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    const extension = extname(path);
    const file = extension ? resolve(root, "." + path) : resolve(root, "index.html");
    const type = types[extension || ".html"];
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep) || !type || !(await stat(file)).isFile()) {
      response.writeHead(404).end("File not found");
      return;
    }
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    if (request.method === "HEAD") response.end();
    else createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end("File not found");
  }
}).listen(port, "127.0.0.1", function () {
  console.log(`TicketGuard frontend preview: http://127.0.0.1:${this.address().port}/`);
});
