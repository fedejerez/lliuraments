// Pure logic, shared by the browser (webs/js/app.js) and the Node tests.
// No DOM and no Node APIs here: everything is a plain function over data.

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
