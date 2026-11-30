// Minimal dev server for the Lliuraments app.
// Uses only node:http and node:fs: serves the static files under webs/
// and a JSON API under /api. Data lives in data/lliuraments.json.

import { createServer } from "node:http";
import { readFile } from "node:fs";

const WEB_ROOT = new URL("./webs/", import.meta.url);
const DATA_FILE = new URL("./data/lliuraments.json", import.meta.url);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function readDataFile(dataPath) {
  return new Promise((resolve, reject) => {
    readFile(dataPath, "utf8", (err, text) => {
      if (err) reject(err);
      else {
        try {
          resolve(JSON.parse(text));
        } catch (cause) {
          reject(cause);
        }
      }
    });
  });
}

function createApp({ dataPath = DATA_FILE } = {}) {
  return createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://localhost");

    if (req.method === "GET" && pathname === "/api/data") {
      try {
        const data = await readDataFile(dataPath);
        sendJson(res, 200, data);
      } catch {
        sendJson(res, 500, { error: "data file is missing or invalid" });
      }
      return;
    }

    if (pathname.startsWith("/api/")) {
      sendJson(res, 404, { error: "not found" });
      return;
    }

    // Static files: everything under webs/, traversal attempts rejected.
    const relative = decodeURIComponent(pathname).replace(/^\/+/, "");
    if (relative.includes("..")) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    const filePath = new URL(relative === "" ? "index.html" : relative, WEB_ROOT);
    if (!filePath.pathname.startsWith(WEB_ROOT.pathname)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    readFile(filePath, (err, body) => {
      if (err) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = filePath.pathname.slice(filePath.pathname.lastIndexOf("."));
      res.writeHead(200, { "Content-Type": MIME_TYPES[ext] ?? "text/plain; charset=utf-8" });
      res.end(body);
    });
  });
}

// Run `node server.js` (or `npm start`) to start the server on port 3000.
if (process.argv[1] && process.argv[1].endsWith("server.js")) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, () => {
    console.log(`Lliuraments server on http://localhost:${port}`);
  });
}

export { createApp };
