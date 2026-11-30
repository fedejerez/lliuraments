// Minimal dev server for the Lliuraments app.
// Uses only node:http and node:fs: serves the static files under webs/
// and a JSON API under /api. Data lives in data/lliuraments.json.

import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs";
import { isValidDate, nextId, findDelivery } from "./webs/js/core.js";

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

function writeDataFile(dataPath, data) {
  return new Promise((resolve, reject) => {
    writeFile(dataPath, JSON.stringify(data, null, 2) + "\n", "utf8", (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let text = "";
    req.on("data", (chunk) => {
      text += chunk;
      if (text.length > 64 * 1024) reject(new Error("body too large"));
    });
    req.on("end", () => {
      try {
        resolve(text === "" ? {} : JSON.parse(text));
      } catch {
        reject(new Error("invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

const filled = (value) => typeof value === "string" && value.trim() !== "";

// Every mutation answers with the whole updated state, so the page can
// re-render from a single response.
function saveAndSend(res, dataPath, data) {
  writeDataFile(dataPath, data)
    .then(() => sendJson(res, 200, data))
    .catch(() => sendJson(res, 500, { error: "could not save data" }));
}

function handleApi(req, res, { pathname, url }, ctx) {
  const { dataPath } = ctx;
  const { data } = ctx;
  const method = req.method;

  const notFound = () => sendJson(res, 404, { error: "not found" });
  const badRequest = (message) => sendJson(res, 400, { error: message });

  if (method === "GET" && pathname === "/api/data") {
    sendJson(res, 200, data);
    return;
  }

  const studentMatch = /^\/api\/students\/(\d+)$/.exec(pathname);
  const practiceMatch = /^\/api\/practices\/(\d+)$/.exec(pathname);

  if (pathname === "/api/students" || studentMatch) {
    const id = studentMatch ? Number(studentMatch[1]) : null;
    if (method === "POST" || method === "PUT") {
      readJsonBody(req)
        .then((body) => {
          if (!filled(body.name)) return badRequest("name is required");
          if (method === "POST") {
            const student = { id: nextId(data.students), name: body.name.trim(), group: body.group?.trim() ?? "" };
            data.students.push(student);
            return saveAndSend(res, dataPath, data);
          }
          const student = data.students.find((s) => s.id === id);
          if (!student) return notFound();
          student.name = body.name.trim();
          if (filled(body.group)) student.group = body.group.trim();
          return saveAndSend(res, dataPath, data);
        })
        .catch(() => badRequest("invalid JSON body"));
      return;
    }
    if (method === "DELETE" && studentMatch) {
      const student = data.students.find((s) => s.id === id);
      if (!student) return notFound();
      data.students = data.students.filter((s) => s.id !== id);
      data.deliveries = data.deliveries.filter((d) => d.studentId !== id);
      return saveAndSend(res, dataPath, data);
    }
    return notFound();
  }

  if (pathname === "/api/practices" || practiceMatch) {
    const id = practiceMatch ? Number(practiceMatch[1]) : null;
    if (method === "POST" || method === "PUT") {
      readJsonBody(req)
        .then((body) => {
          if (!filled(body.title)) return badRequest("title is required");
          if (!filled(body.dueDate) || !isValidDate(body.dueDate)) return badRequest("dueDate must be YYYY-MM-DD");
          if (method === "POST") {
            const practice = { id: nextId(data.practices), title: body.title.trim(), dueDate: body.dueDate };
            data.practices.push(practice);
            return saveAndSend(res, dataPath, data);
          }
          const practice = data.practices.find((p) => p.id === id);
          if (!practice) return notFound();
          practice.title = body.title.trim();
          practice.dueDate = body.dueDate;
          return saveAndSend(res, dataPath, data);
        })
        .catch(() => badRequest("invalid JSON body"));
      return;
    }
    if (method === "DELETE" && practiceMatch) {
      const practice = data.practices.find((p) => p.id === id);
      if (!practice) return notFound();
      data.practices = data.practices.filter((p) => p.id !== id);
      data.deliveries = data.deliveries.filter((d) => d.practiceId !== id);
      return saveAndSend(res, dataPath, data);
    }
    return notFound();
  }

  if (pathname === "/api/deliveries") {
    if (method === "POST") {
      readJsonBody(req)
        .then((body) => {
          const student = data.students.find((s) => s.id === body.studentId);
          const practice = data.practices.find((p) => p.id === body.practiceId);
          if (!student || !practice) return notFound();
          if (!filled(body.date) || !isValidDate(body.date)) return badRequest("date must be YYYY-MM-DD");
          if (findDelivery(data.deliveries, student.id, practice.id)) {
            return sendJson(res, 409, { error: "delivery already exists" });
          }
          data.deliveries.push({ studentId: student.id, practiceId: practice.id, date: body.date });
          return saveAndSend(res, dataPath, data);
        })
        .catch(() => badRequest("invalid JSON body"));
      return;
    }
    return notFound();
  }

  const deliveryMatch = /^\/api\/deliveries\/(\d+)\/(\d+)$/.exec(pathname);
  if (method === "DELETE" && deliveryMatch) {
    const [studentId, practiceId] = deliveryMatch.slice(1).map(Number);
    const delivery = findDelivery(data.deliveries, studentId, practiceId);
    if (!delivery) return notFound();
    data.deliveries = data.deliveries.filter((d) => d !== delivery);
    return saveAndSend(res, dataPath, data);
  }

  return notFound();
}

function createApp({ dataPath = DATA_FILE } = {}) {
  return createServer((req, res) => {
    const { pathname } = new URL(req.url, "http://localhost");

    if (pathname.startsWith("/api/")) {
      // A failed read means the data file is missing or corrupt.
      readDataFile(dataPath)
        .then((data) => handleApi(req, res, { pathname, url: req.url }, { dataPath, data }))
        .catch(() => sendJson(res, 500, { error: "data file is missing or invalid" }));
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
