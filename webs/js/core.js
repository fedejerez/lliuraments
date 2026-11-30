// Pure logic, shared by the browser (webs/js/app.js) and the Node tests.
// No DOM and no Node APIs here: everything is a plain function over data.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// A delivery is on time when its date is not after the practice due date.
// Dates are YYYY-MM-DD, so plain string comparison is chronological order.
export function cellStatus(delivery, practice) {
  if (!delivery) return "pending";
  return delivery.date <= practice.dueDate ? "delivered" : "late";
}

// Find the delivery of one student in one practice, if any.
export function findDelivery(deliveries, studentId, practiceId) {
  return deliveries.find(
    (d) => d.studentId === studentId && d.practiceId === practiceId,
  ) ?? null;
}

// Build the read-only table model: one row per student, one cell per practice.
export function buildTable(data) {
  return data.students.map((student) => ({
    student,
    cells: data.practices.map((practice) => {
      const delivery = findDelivery(data.deliveries, student.id, practice.id);
      return { practiceId: practice.id, status: cellStatus(delivery, practice) };
    }),
  }));
}

// Per-student totals: how many practices are delivered, late and pending.
export function studentStats(data, student) {
  const stats = { delivered: 0, late: 0, pending: 0 };
  for (const practice of data.practices) {
    stats[cellStatus(findDelivery(data.deliveries, student.id, practice.id), practice)] += 1;
  }
  return stats;
}

// Whole days from `today` (YYYY-MM-DD) until the due date; negative when overdue.
export function daysLeft(dueDate, today) {
  const due = Date.parse(`${dueDate}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  return Math.round((due - now) / 86_400_000);
}

// Per-practice stats: delivery percentage (on time + late) and days left.
// `today` is a YYYY-MM-DD string so the result is deterministic and testable.
export function practiceStats(data, practice, today) {
  const total = data.students.length;
  const delivered = data.students.filter(
    (s) => findDelivery(data.deliveries, s.id, practice.id) !== null,
  ).length;
  return {
    percent: total === 0 ? 0 : Math.round((delivered / total) * 100),
    daysLeft: daysLeft(practice.dueDate, today),
  };
}

// YYYY-MM-DD and a real calendar date (2026-02-30 is not a date).
export function isValidDate(value) {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// Integer ids are sequential: the next id is one past the current maximum.
export function nextId(items) {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}
