import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createApp } from "../server.js";

// A fresh copy of this object is written to the data file before every test,
// so each test starts from the same state and writes never leak between them.
const SAMPLE = {
  practices: [
    { id: 1, title: "T1", dueDate: "2026-11-10" },
    { id: 2, title: "T2", dueDate: "2026-12-01" },
  ],
  students: [
    { id: 1, name: "A", group: "DAM1" },
    { id: 2, name: "B", group: "DAM1" },
  ],
  deliveries: [{ studentId: 1, practiceId: 1, date: "2026-11-05" }],
};

let server;
let baseUrl;
let tempDir;
let dataPath;

before(async () => {
  tempDir = await mkdtemp(join(tmpdir(), "lliuraments-test-"));
  dataPath = join(tempDir, "lliuraments.json");
  server = createApp({ dataPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await writeFile(dataPath, JSON.stringify(SAMPLE), "utf8");
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(tempDir, { recursive: true, force: true });
});

async function api(method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}

// ---------- reading ----------

test("GET /api/data returns the three lists", async () => {
  const response = await fetch(`${baseUrl}/api/data`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /application\/json/);
  assert.deepEqual(await response.json(), SAMPLE);
});

test("GET / serves the single page", async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  assert.match(await response.text(), /<table id="grid"/);
});

test("unknown /api paths answer 404 JSON", async () => {
  const response = await fetch(`${baseUrl}/api/nothing`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "not found" });
});

test("path traversal attempts are rejected", async () => {
  for (const path of ["/../package.json", "/%2e%2e/package.json", "/%2e%2e%2fpackage.json"]) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.notEqual(response.status, 200, `${path} should not be served`);
  }
});

// ---------- deliveries ----------

test("POST /api/deliveries marks a delivery", async () => {
  const result = await api("POST", "/api/deliveries", {
    studentId: 2,
    practiceId: 2,
    date: "2026-11-20",
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.deliveries.length, 2);
});

test("POST /api/deliveries answers 409 when the cell is already filled", async () => {
  const result = await api("POST", "/api/deliveries", {
    studentId: 1,
    practiceId: 1,
    date: "2026-11-06",
  });
  assert.equal(result.status, 409);
});

test("POST /api/deliveries validates the date and the ids", async () => {
  assert.equal((await api("POST", "/api/deliveries", { studentId: 1, practiceId: 2, date: "2026-13-01" })).status, 400);
  assert.equal((await api("POST", "/api/deliveries", { studentId: 99, practiceId: 1, date: "2026-11-01" })).status, 404);
});

test("DELETE /api/deliveries/:studentId/:practiceId undoes a delivery", async () => {
  const removed = await api("DELETE", "/api/deliveries/1/1");
  assert.equal(removed.status, 200);
  assert.equal(removed.body.deliveries.length, 0);
  assert.equal((await api("DELETE", "/api/deliveries/1/1")).status, 404);
});

// ---------- students ----------

test("POST /api/students adds a student with the next free id", async () => {
  const created = await api("POST", "/api/students", { name: "  C  ", group: "DAM2" });
  assert.equal(created.status, 200);
  assert.deepEqual(created.body.students.at(-1), { id: 3, name: "C", group: "DAM2" });
});

test("POST /api/students without a name answers 400", async () => {
  assert.equal((await api("POST", "/api/students", { group: "DAM1" })).status, 400);
});

test("PUT /api/students/:id renames a student", async () => {
  const renamed = await api("PUT", "/api/students/2", { name: "B2", group: "DAM2" });
  assert.equal(renamed.status, 200);
  assert.deepEqual(renamed.body.students.at(-1), { id: 2, name: "B2", group: "DAM2" });
  assert.equal((await api("PUT", "/api/students/99", { name: "X" })).status, 404);
});

test("deleting a student also deletes its deliveries", async () => {
  const removed = await api("DELETE", "/api/students/1");
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body.deliveries, []);
});

// ---------- practices ----------

test("POST /api/practices adds a practice", async () => {
  const created = await api("POST", "/api/practices", { title: "T3", dueDate: "2026-12-20" });
  assert.equal(created.status, 200);
  assert.deepEqual(created.body.practices.at(-1), { id: 3, title: "T3", dueDate: "2026-12-20" });
});

test("POST /api/practices validates the due date", async () => {
  assert.equal((await api("POST", "/api/practices", { title: "T3", dueDate: "2026-02-30" })).status, 400);
  assert.equal((await api("POST", "/api/practices", { dueDate: "2026-12-20" })).status, 400);
});

test("PUT /api/practices/:id edits title and due date", async () => {
  const edited = await api("PUT", "/api/practices/2", { title: "T2 bis", dueDate: "2026-12-05" });
  assert.equal(edited.status, 200);
  assert.deepEqual(edited.body.practices.at(-1), { id: 2, title: "T2 bis", dueDate: "2026-12-05" });
});

test("deleting a practice also deletes its deliveries", async () => {
  const removed = await api("DELETE", "/api/practices/1");
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body.deliveries, []);
});

// ---------- persistence ----------

test("mutations are written to the data file", async () => {
  await api("POST", "/api/deliveries", { studentId: 2, practiceId: 2, date: "2026-11-20" });
  const file = JSON.parse(await readFile(dataPath, "utf8"));
  assert.deepEqual(file, (await api("GET", "/api/data")).body);
  assert.equal(file.deliveries.length, 2);
});
