import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createApp } from "../server.js";

const SAMPLE = {
  practices: [{ id: 1, title: "T1", dueDate: "2026-11-10" }],
  students: [{ id: 1, name: "A", group: "DAM1" }],
  deliveries: [{ studentId: 1, practiceId: 1, date: "2026-11-05" }],
};

let server;
let baseUrl;
let tempDir;

before(async () => {
  tempDir = await mkdtemp(join(tmpdir(), "lliuraments-test-"));
  const dataPath = join(tempDir, "lliuraments.json");
  await writeFile(dataPath, JSON.stringify(SAMPLE), "utf8");
  server = createApp({ dataPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(tempDir, { recursive: true, force: true });
});

test("GET /api/data returns the three lists", async () => {
  const response = await fetch(`${baseUrl}/api/data`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /application\/json/);
  const data = await response.json();
  assert.deepEqual(data, SAMPLE);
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
  const response = await fetch(`${baseUrl}/../package.json`);
  assert.ok(response.status === 403 || response.status === 404);
});
