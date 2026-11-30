# Lliuraments — Plan

## Objective

A single-user, local web app that lets a teacher track a group's assignment submissions. It shows one grid with a row per student and a column per practice; each cell shows *delivered*, *late* or *pending*. The teacher marks deliveries by date (locked once set, undoable only through a confirm button) and manages students and practices. No login, no external dependencies, no build step: plain HTML/CSS/JS plus a small Node server using only `node:http` and `node:fs`.

## Folder structure

```
lliuraments/                 # this repo's root
├── server.js              # Node server: static files + /api (node:http, node:fs only)
├── package.json           # "start": "node server.js", "test": "node --test"
├── data/
│   └── lliuraments.json   # seed data (committed); the app rewrites it at runtime
├── test/
│   ├── core.test.js       # unit tests for the pure logic
│   └── api.test.js        # HTTP tests against a temp copy of the data file
└── webs/
    ├── index.html         # single page
    ├── styles.css         # clean, mobile-first, accessible styles
    └── js/
        ├── core.js        # pure logic (ESM): status derivation, stats, validation
        └── app.js         # DOM glue: fetch + render + events (not unit-tested)
```

- `core.js` is an ES module imported by `app.js` in the browser and by `test/*.test.js` in Node — that's the "logic separated from page and server" requirement.
- `server.js` serves `webs/` statically and the JSON API under `/api`; it reads/writes `data/lliuraments.json` with `node:fs` only.

## Data model

`data/lliuraments.json`, three lists, integer ids (max + 1 on insert), dates as `YYYY-MM-DD`:

```json
{
  "practices": [{ "id": 1, "title": "T1 - Markdown", "dueDate": "2026-02-15" }],
  "students":  [{ "id": 1, "name": "Aitana Ruiz", "group": "DAM1" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-02-14" }]
}
```

- Cell status is **derived**, never stored: no delivery → *pending*; `date ≤ dueDate` → *delivered*; `date > dueDate` → *late*.
- `(studentId, practiceId)` is unique; deleting a student or a practice cascades to its deliveries.

## API (all JSON under `/api`)

| Method + path | Effect |
|---|---|
| `GET /api/data` | whole state in one response (table + stats) |
| `POST /api/students` / `PUT /api/students/:id` / `DELETE /api/students/:id` | add / rename / remove a student (delete also removes its deliveries) |
| `POST /api/practices` / `PUT /api/practices/:id` / `DELETE /api/practices/:id` | same for practices |
| `POST /api/deliveries` `{studentId, practiceId, date}` | mark a delivery; `409` if one already exists (that's the lock, enforced server-side too) |
| `DELETE /api/deliveries/:studentId/:practiceId` | undo a delivery |

Errors: `400` (missing field, bad date format), `404` (unknown id), `409` (duplicate delivery).

## Testing strategy

**Automated** (`npm test` → `node --test`, nothing to install):
- `test/core.test.js` — pure logic: on-time/late/pending derivation (including `date === dueDate` → on time), per-student delivered/late/pending counts, per-practice delivery %, days remaining (negative when overdue), payload validation (empty name, bad date), cascade deletes, next-id assignment.
- `test/api.test.js` — server started on an ephemeral port against a temp copy of `data/lliuraments.json`: `GET /api/data`, marking a delivery, the `409` lock, undo, student/practice CRUD, cascade deletes, `404` on unknown ids.

**Manual review** (browser, no automation): visual design on desktop and mobile, keyboard navigation and screen-reader labels, the confirm dialog when undoing, and the "locked cell can't be edited" behavior at the UI level.

## The six features, in build order

1. **Read-only table**: the teacher opens `http://localhost:3000` (started with `npm start`) and sees the grid of students × practices with each cell showing *delivered*, *late* or *pending* from `data/lliuraments.json`, with no editing possible.
2. **Stats row/column**: the teacher sees, per student, how many practices are delivered, late and pending, and per practice, the delivery percentage and the days left until the due date.
3. **Mark a delivery**: the teacher clicks a pending cell, picks the delivery date, and the cell updates immediately and becomes locked.
4. **Undo a delivery**: the teacher clicks the undo button on a locked cell, confirms in a dialog, and the cell goes back to *pending* (cancelling changes nothing).
5. **Manage students**: the teacher adds, renames and deletes students through a form and a delete button, and the table updates accordingly.
6. **Manage practices**: the teacher adds, edits (title and due date) and deletes practices, and the table, the stats and the percentages update accordingly.

## Decisions

1. **Undo button scope**: on *every* marked cell, not only the late ones — an on-time delivery can be misdated too. The button is a compact `✕` with an `aria-label` naming the student and the practice.
2. **Table density**: a horizontally scrollable table with the student column frozen (`position: sticky; left: 0`) is enough; the per-student totals go in a last column of the same table, so no separate summary block is needed.
