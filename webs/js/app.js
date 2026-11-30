// Page glue: fetch the data, render it and react to the teacher's actions.
// All derivation (statuses, totals, percentages) lives in core.js so that it
// can be tested in Node without a browser.

import {
  buildTable,
  daysLeft,
  findDelivery,
  practiceStats,
  studentStats,
} from "./core.js";

const STATUS_LABELS = {
  delivered: "Lliurada a temps",
  late: "Lliurada tard",
  pending: "Pendent",
};

const STATUS_LETTERS = {
  delivered: "D",
  late: "T",
  pending: "P",
};

// What the page is showing right now: the data plus the open editors.
const state = {
  data: null,
  editingCell: null, // { studentId, practiceId }
  editingStudent: null, // student id, or "new"
  editingPractice: null, // practice id, or "new"
};

// ---------- helpers ----------

function today() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function formatDate(isoDate) {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(action, className, label, text) {
  const btn = el("button", `btn ${className}`.trim(), text);
  btn.type = "button";
  btn.dataset.action = action;
  btn.setAttribute("aria-label", label);
  return btn;
}

async function api(method, path, body) {
  const response = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error ?? `HTTP ${response.status}`);
  }
  return payload;
}

function announce(message) {
  document.getElementById("status").textContent = message;
}

// ---------- rendering ----------

function render() {
  renderTable();
  renderStudentPanel();
  renderPracticePanel();
}

function renderTable() {
  const data = state.data;
  const table = document.getElementById("grid");
  const today_ = today();

  const headRow = table.tHead.rows[0];
  headRow.textContent = "";
  headRow.append(el("th", null, "Alumne"), el("th", null, "Grup"));
  for (const practice of data.practices) {
    const th = el("th");
    th.scope = "col";
    th.append(
      el("span", "col-title", practice.title),
      el("span", "col-meta", `lliurament fins al ${formatDate(practice.dueDate)}`),
    );
    headRow.append(th);
  }
  headRow.append(el("th", null, "Totals"));

  const body = table.tBodies[0];
  body.textContent = "";
  for (const row of buildTable(data)) {
    const tr = document.createElement("tr");
    const nameCell = el("th", null, row.student.name);
    nameCell.scope = "row";
    tr.append(nameCell, el("td", "group", row.student.group));

    for (const cell of row.cells) {
      tr.append(renderCell(data, row.student, cell));
    }

    const stats = studentStats(data, row.student);
    const totals = el("td", "totals");
    totals.title = `${row.student.name}: ${stats.delivered} a temps, ${stats.late} tard, ${stats.pending} pendents`;
    totals.textContent = `${stats.delivered}D · ${stats.late}T · ${stats.pending}P`;
    tr.append(totals);
    body.append(tr);
  }

  const footRow = table.tFoot.rows[0] ?? table.tFoot.insertRow();
  footRow.textContent = "";
  const corner = el("th", null, "Lliuraments lliurats");
  corner.scope = "row";
  footRow.append(corner, el("td"));
  for (const practice of data.practices) {
    const stats = practiceStats(data, practice, today_);
    const td = el("td", "col-stat");
    const days =
      stats.daysLeft === 0
        ? "venç avui"
        : stats.daysLeft > 0
          ? `falten ${stats.daysLeft} dies`
          : `vençut fa ${Math.abs(stats.daysLeft)} dies`;
    td.textContent = `${stats.percent}% · ${days}`;
    td.title = `${practice.title}: ${stats.percent}% lliurat, ${days}`;
    footRow.append(td);
  }
  footRow.append(el("td"));
}

function renderCell(data, student, cell) {
  const td = el("td", `cell ${cell.status}`);
  const practice = data.practices.find((p) => p.id === cell.practiceId);
  const delivery = findDelivery(data.deliveries, student.id, cell.practiceId);

  if (cell.status === "pending") {
    const isEditing =
      state.editingCell &&
      state.editingCell.studentId === student.id &&
      state.editingCell.practiceId === cell.practiceId;

    if (isEditing) {
      const form = el("form", "cell-form");
      const date = el("input", "date-input");
      date.type = "date";
      date.name = "date";
      date.value = today();
      date.setAttribute("aria-label", `Data de lliurament de ${student.name}`);
      const save = el("button", "btn primary", "Desa");
      save.type = "submit";
      form.append(date, save);

      const cancel = button("cancel-cell", "ghost", "Tanca el formulari", "✕");
      td.append(form, cancel);
      td.dataset.action = "none"; // clicking the empty part of the cell does nothing
      form.dataset.studentId = String(student.id);
      form.dataset.practiceId = String(cell.practiceId);
      return td;
    }

    const mark = button("edit-cell", "cell-btn", `${STATUS_LABELS.pending}: marca la data`, "P");
    mark.dataset.studentId = String(student.id);
    mark.dataset.practiceId = String(cell.practiceId);
    td.append(mark);
    return td;
  }

  td.append(el("span", "mark", STATUS_LETTERS[cell.status]));
  const undo = button(
    "undo",
    "undo-btn",
    `Desfer el lliurament de ${student.name} (${STATUS_LABELS[cell.status]}, ${delivery.date})`,
    "✕",
  );
  undo.dataset.studentId = String(student.id);
  undo.dataset.practiceId = String(cell.practiceId);
  td.append(undo);
  td.title = `${student.name} — ${practice.title}: ${STATUS_LABELS[cell.status]} (${delivery.date})`;
  return td;
}

function renderStudentPanel() {
  const list = document.getElementById("students-list");
  const form = document.getElementById("student-form");
  list.textContent = "";
  for (const student of state.data.students) {
    const li = document.createElement("li");
    li.append(el("span", "entity-name", student.name), el("span", "entity-meta", student.group));

    const edit = button("edit-student", "ghost", `Edita ${student.name}`, "Edita");
    edit.dataset.id = String(student.id);
    const remove = button("remove-student", "danger", `Elimina ${student.name}`, "Elimina");
    remove.dataset.id = String(student.id);
    li.append(edit, remove);
    list.append(li);
  }

  form.hidden = state.editingStudent === null;
  const title = document.getElementById("student-form-title");
  title.hidden = form.hidden;
  title.textContent =
    state.editingStudent === "new" ? "Afegeix un alumne" : "Edita un alumne";
  if (state.editingStudent !== null) {
    const student =
      state.editingStudent === "new"
        ? null
        : state.data.students.find((s) => s.id === state.editingStudent);
    form.elements.name.value = student?.name ?? "";
    form.elements.group.value = student?.group ?? "";
    form.dataset.id = student ? String(student.id) : "";
  }
}

function renderPracticePanel() {
  const list = document.getElementById("practices-list");
  const form = document.getElementById("practice-form");
  list.textContent = "";
  const today_ = today();
  for (const practice of state.data.practices) {
    const li = document.createElement("li");
    const stats = practiceStats(state.data, practice, today_);
    li.append(
      el("span", "entity-name", practice.title),
      el("span", "entity-meta", `${formatDate(practice.dueDate)} — ${stats.percent}% lliurat`),
    );

    const edit = button("edit-practice", "ghost", `Edita ${practice.title}`, "Edita");
    edit.dataset.id = String(practice.id);
    const remove = button("remove-practice", "danger", `Elimina ${practice.title}`, "Elimina");
    remove.dataset.id = String(practice.id);
    li.append(edit, remove);
    list.append(li);
  }

  form.hidden = state.editingPractice === null;
  const title = document.getElementById("practice-form-title");
  title.hidden = form.hidden;
  title.textContent =
    state.editingPractice === "new" ? "Afegeix una pràctica" : "Edita una pràctica";
  if (state.editingPractice !== null) {
    const practice =
      state.editingPractice === "new"
        ? null
        : state.data.practices.find((p) => p.id === state.editingPractice);
    form.elements.title.value = practice?.title ?? "";
    form.elements.dueDate.value = practice?.dueDate ?? today();
    form.dataset.id = practice ? String(practice.id) : "";
  }
}

// ---------- actions ----------

async function refresh() {
  state.data = await api("GET", "/api/data");
  render();
}

async function runAction(handler) {
  try {
    await handler();
  } catch (error) {
    announce(`Error: ${error.message}`);
  }
}

function handleCellClick(event) {
  const target = event.target;
  if (target.dataset.action === "edit-cell") {
    state.editingCell = {
      studentId: Number(target.dataset.studentId),
      practiceId: Number(target.dataset.practiceId),
    };
    render();
    const editor = document.querySelector(".cell-form input");
    editor?.focus();
    return;
  }
  if (target.dataset.action === "cancel-cell") {
    state.editingCell = null;
    render();
  }
}

async function handleCellSubmit(event) {
  const form = event.target;
  if (!form.classList.contains("cell-form")) return;
  event.preventDefault();
  const studentId = Number(form.dataset.studentId);
  const practiceId = Number(form.dataset.practiceId);
  const date = form.elements.date.value;
  state.editingCell = null;
  await runAction(async () => {
    await api("POST", "/api/deliveries", { studentId, practiceId, date });
    announce(`Lliurament registrat el ${formatDate(date)}.`);
    await refresh();
  });
}

async function handleUndo(event) {
  const button = event.target;
  if (button.dataset.action !== "undo") return;
  const studentId = Number(button.dataset.studentId);
  const practiceId = Number(button.dataset.practiceId);
  const student = state.data.students.find((s) => s.id === studentId);
  const practice = state.data.practices.find((p) => p.id === practiceId);
  if (!confirm(`Vols desfer el lliurament de ${student.name} a ${practice.title}?`)) return;
  await runAction(async () => {
    await api("DELETE", `/api/deliveries/${studentId}/${practiceId}`);
    announce("Lliurament desfet.");
    await refresh();
  });
}

function handlePanelClick(event) {
  const target = event.target;
  switch (target.dataset.action) {
    case "new-student":
      state.editingStudent = "new";
      render();
      document.querySelector("#student-form input[name='name']")?.focus();
      break;
    case "edit-student":
      state.editingStudent = Number(target.dataset.id);
      render();
      document.querySelector("#student-form input[name='name']")?.focus();
      break;
    case "cancel-student":
      state.editingStudent = null;
      render();
      break;
    case "new-practice":
      state.editingPractice = "new";
      render();
      document.querySelector("#practice-form input[name='title']")?.focus();
      break;
    case "edit-practice":
      state.editingPractice = Number(target.dataset.id);
      render();
      document.querySelector("#practice-form input[name='title']")?.focus();
      break;
    case "cancel-practice":
      state.editingPractice = null;
      render();
      break;
    case "remove-student": {
      const student = state.data.students.find((s) => s.id === Number(target.dataset.id));
      if (confirm(`Vols eliminar ${student.name} i tots els seus lliuraments?`)) {
        runAction(async () => {
          await api("DELETE", `/api/students/${student.id}`);
          announce(`${student.name} eliminat/da.`);
          await refresh();
        });
      }
      break;
    }
    case "remove-practice": {
      const practice = state.data.practices.find((p) => p.id === Number(target.dataset.id));
      if (confirm(`Vols eliminar ${practice.title} i els seus lliuraments?`)) {
        runAction(async () => {
          await api("DELETE", `/api/practices/${practice.id}`);
          announce(`${practice.title} eliminada.`);
          await refresh();
        });
      }
      break;
    }
  }
}

async function handleStudentSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const id = form.dataset.id;
  const payload = {
    name: form.elements.name.value,
    group: form.elements.group.value,
  };
  state.editingStudent = null;
  await runAction(async () => {
    await api(id ? "PUT" : "POST", id ? `/api/students/${id}` : "/api/students", payload);
    announce("Alumne desat.");
    await refresh();
  });
}

async function handlePracticeSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const id = form.dataset.id;
  const payload = {
    title: form.elements.title.value,
    dueDate: form.elements.dueDate.value,
  };
  state.editingPractice = null;
  await runAction(async () => {
    await api(id ? "PUT" : "POST", id ? `/api/practices/${id}` : "/api/practices", payload);
    announce("Pràctica desada.");
    await refresh();
  });
}

// ---------- start-up ----------

function main() {
  const grid = document.getElementById("grid");
  grid.addEventListener("click", (event) => {
    runAction(async () => {
      handleCellClick(event);
      await handleUndo(event);
    });
  });
  grid.addEventListener("submit", (event) => runAction(() => handleCellSubmit(event)));
  document.querySelector(".panels").addEventListener("click", (event) => {
    runAction(() => handlePanelClick(event));
  });
  document.getElementById("student-form").addEventListener("submit", (event) => {
    runAction(() => handleStudentSubmit(event));
  });
  document.getElementById("practice-form").addEventListener("submit", (event) => {
    runAction(() => handlePracticeSubmit(event));
  });

  runAction(async () => {
    await refresh();
    announce("Dades carregades.");
  });
}

main();
