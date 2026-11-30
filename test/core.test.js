import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildTable,
  cellStatus,
  daysLeft,
  findDelivery,
  isValidDate,
  nextId,
  practiceStats,
  studentStats,
} from "../webs/js/core.js";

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

test("studentStats: counts delivered, late and pending cells", () => {
  const data = {
    practices: [
      { id: 1, title: "T1", dueDate: "2026-11-10" },
      { id: 2, title: "T2", dueDate: "2026-12-01" },
      { id: 3, title: "T3", dueDate: "2026-12-20" },
    ],
    students: [{ id: 1, name: "A", group: "DAM1" }],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-11-05" },
      { studentId: 1, practiceId: 2, date: "2026-12-05" },
    ],
  };
  assert.deepEqual(studentStats(data, data.students[0]), {
    delivered: 1,
    late: 1,
    pending: 1,
  });
});

test("daysLeft: counts whole days, negative when overdue", () => {
  assert.equal(daysLeft("2026-11-10", "2026-11-01"), 9);
  assert.equal(daysLeft("2026-11-10", "2026-11-10"), 0);
  assert.equal(daysLeft("2026-11-10", "2026-11-13"), -3);
});

test("practiceStats: delivery percentage and days left", () => {
  const data = {
    practices: [{ id: 1, title: "T1", dueDate: "2026-11-10" }],
    students: [
      { id: 1, name: "A", group: "DAM1" },
      { id: 2, name: "B", group: "DAM1" },
      { id: 3, name: "C", group: "DAM1" },
      { id: 4, name: "D", group: "DAM1" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-11-05" },
      { studentId: 2, practiceId: 1, date: "2026-11-12" },
    ],
  };
  assert.deepEqual(practiceStats(data, data.practices[0], "2026-11-20"), {
    percent: 50,
    daysLeft: -10,
  });
});

test("practiceStats: an empty group never divides by zero", () => {
  const data = {
    practices: [{ id: 1, title: "T1", dueDate: "2026-11-10" }],
    students: [],
    deliveries: [],
  };
  assert.equal(practiceStats(data, data.practices[0], "2026-11-01").percent, 0);
});

test("isValidDate: shape and real calendar dates", () => {
  assert.equal(isValidDate("2026-02-28"), true);
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("2026-1-1"), false);
  assert.equal(isValidDate(""), false);
});

test("nextId: one past the highest id, starting at 1", () => {
  assert.equal(nextId([]), 1);
  assert.equal(nextId([{ id: 3 }, { id: 7 }]), 8);
});
