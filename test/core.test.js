import { test } from "node:test";
import assert from "node:assert/strict";

import { buildTable, cellStatus, findDelivery } from "../webs/js/core.js";

const practice = { id: 1, title: "T1", dueDate: "2026-11-10" };

test("cellStatus: no delivery means pending", () => {
  assert.equal(cellStatus(null, practice), "pending");
});

test("cellStatus: delivery on the due date is on time", () => {
  assert.equal(cellStatus({ date: "2026-11-10" }, practice), "delivered");
});

test("cellStatus: delivery before the due date is on time", () => {
  assert.equal(cellStatus({ date: "2026-11-09" }, practice), "delivered");
});

test("cellStatus: delivery after the due date is late", () => {
  assert.equal(cellStatus({ date: "2026-11-11" }, practice), "late");
});

test("findDelivery: returns the matching delivery or null", () => {
  const deliveries = [{ studentId: 1, practiceId: 2, date: "2026-11-01" }];
  assert.deepEqual(findDelivery(deliveries, 1, 2), deliveries[0]);
  assert.equal(findDelivery(deliveries, 1, 3), null);
  assert.equal(findDelivery(deliveries, 2, 2), null);
});

test("buildTable: one row per student with one status per practice", () => {
  const data = {
    practices: [
      { id: 1, title: "T1", dueDate: "2026-11-10" },
      { id: 2, title: "T2", dueDate: "2026-12-01" },
    ],
    students: [
      { id: 1, name: "A", group: "DAM1" },
      { id: 2, name: "B", group: "DAM1" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-11-05" },
      { studentId: 1, practiceId: 2, date: "2026-12-05" },
    ],
  };
  const table = buildTable(data);
  assert.equal(table.length, 2);
  assert.deepEqual(
    table[0].cells.map((cell) => cell.status),
    ["delivered", "late"],
  );
  assert.deepEqual(
    table[1].cells.map((cell) => cell.status),
    ["pending", "pending"],
  );
});
