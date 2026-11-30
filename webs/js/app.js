// Page glue: fetch the data, then render the read-only grid.
// All derivation lives in core.js so it can be tested in Node.

import { buildTable, findDelivery } from "./core.js";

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

function formatDate(isoDate) {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

async function loadData() {
  const response = await fetch("/api/data");
  if (!response.ok) {
    throw new Error(`API responded ${response.status}`);
  }
  return response.json();
}

function renderTable(data) {
  const table = document.getElementById("grid");
  const headRow = table.tHead.rows[0];
  for (const practice of data.practices) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = `${practice.title} — lliurament fins al ${formatDate(practice.dueDate)}`;
    headRow.append(th);
  }

  const body = table.tBodies[0];
  body.textContent = "";
  for (const row of buildTable(data)) {
    const tr = document.createElement("tr");

    const nameCell = document.createElement("th");
    nameCell.scope = "row";
    nameCell.textContent = row.student.name;
    const groupCell = document.createElement("td");
    groupCell.textContent = row.student.group;
    tr.append(nameCell, groupCell);

    for (const cell of row.cells) {
      const td = document.createElement("td");
      td.className = `cell ${cell.status}`;
      td.textContent = STATUS_LETTERS[cell.status];
      const practice = data.practices.find((p) => p.id === cell.practiceId);
      const delivery = findDelivery(data.deliveries, row.student.id, cell.practiceId);
      const details = delivery ? `data ${delivery.date}` : "sense lliurament";
      td.setAttribute(
        "aria-label",
        `${row.student.name} — ${practice.title}: ${STATUS_LABELS[cell.status]} (${details})`,
      );
      tr.append(td);
    }
    body.append(tr);
  }
}

async function main() {
  const subtitle = document.getElementById("subtitle");
  try {
    const data = await loadData();
    renderTable(data);
  } catch (error) {
    subtitle.textContent = `Error en carregar les dades: ${error.message}`;
  }
}

main();
