// Compares the events found in a PDF with the ones already on the calendar, so
// uploading an updated calendar changes events instead of doubling them.
import { fromIso } from './findEvents';

export const titleKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const slug = s => String(s).replace(/[^a-zA-Z0-9]/g, '_').toLowerCase().slice(0, 40);

// importKey and importDate remember what the PDF said, so an event an admin
// renamed or re-dated is still recognized the next time.
const keyOf = ev => ev.importKey || titleKey(ev.title);
const dateOf = ev => ev.importDate || ev.date;

/**
 * found:    events from findEvents()
 * existing: events on the calendar from the first to the last found date
 * today:    'YYYY-MM-DD'
 * Returns review rows: { key, status, on, id, title, date, endDate, category, ... }
 *   status 'new'     not on the calendar yet
 *          'same'    already there, nothing to do
 *          'changed' already there, but the PDF has a new date or end date
 *          'gone'    came from an earlier PDF and isn't in this one
 */
export function compareEvents(found, existing, today) {
  const left = new Set(existing);
  const take = test => { for (const ev of left) if (test(ev)) { left.delete(ev); return ev; } return null; };
  const rows = found.map((ev, i) => ({
    key: `f${i}`, title: ev.title, date: ev.date, endDate: ev.endDate || '', category: ev.category, check: ev.check || null,
    pdf: { key: titleKey(ev.title), date: ev.date, endDate: ev.endDate || '' }, source: 'pdf',
  }));

  for (const row of rows) {
    const old = take(ev => (keyOf(ev) === row.pdf.key && dateOf(ev) === row.pdf.date)
      || (titleKey(ev.title) === row.pdf.key && ev.date === row.pdf.date));
    if (old) match(row, old, 'same');
  }
  // Same title on another date: the event moved. Only when there is no doubt which one.
  for (const row of rows) {
    if (row.status || rows.filter(r => !r.status && r.pdf.key === row.pdf.key).length > 1) continue;
    const olds = [...left].filter(ev => ev.source === 'pdf' && keyOf(ev) === row.pdf.key && ev.date >= today);
    if (olds.length !== 1) continue;
    left.delete(olds[0]);
    match(row, olds[0], 'changed');
  }
  const ids = new Set(existing.map(ev => ev.id));
  for (const row of rows) {
    if (row.status) continue;
    let id = `${row.date}_${slug(row.title)}`;
    for (let n = 2; ids.has(id); n++) id = `${row.date}_${slug(row.title)}_${n}`;
    ids.add(id);
    Object.assign(row, { status: 'new', on: true, id });
  }
  // Events typed in by hand, and days already past, are never offered for removal.
  for (const ev of left) {
    if (ev.source !== 'pdf' || (ev.endDate || ev.date) < today) continue;
    rows.push({ key: `g${ev.id}`, status: 'gone', on: true, id: ev.id, title: ev.title, date: ev.date, endDate: ev.endDate || '', category: ev.category });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

// Lines a found event up with the one already on the calendar, keeping any fixes
// an admin made to its title or category.
function match(row, old, status) {
  const from = { title: old.title, date: old.date, endDate: old.endDate || '', category: old.category || 'event' };
  const newEnd = row.pdf.endDate !== (old.importEndDate ?? from.endDate);
  Object.assign(row, { on: true, id: old.id, from, title: from.title, category: from.category, source: old.source || null });
  if (status === 'same') {
    row.date = from.date;
    if (!newEnd) row.endDate = from.endDate;
    row.check = null;
  }
  row.status = status === 'same' && newEnd ? 'changed' : status;
}

export const isEdited = row => !!row.from && ['title', 'date', 'endDate', 'category'].some(k => row[k] !== row.from[k]);

// What is wrong with a row, in words an admin can act on. Null when it's fine.
export function rowProblem(row) {
  if (!row.title.trim()) return 'Add a title.';
  const start = fromIso(row.date);
  if (start == null) return 'Write the date like 2026-04-15.';
  if (!row.endDate) return null;
  const end = fromIso(row.endDate);
  if (end == null) return 'Write the last day like 2026-04-17, or leave it empty.';
  if (end < start) return 'The last day is before the first day.';
  if (end - start > 60) return 'An event can be at most 60 days long.';
  return null;
}

// The rows an admin approved -> what to save. Rows with nothing to change are left out.
export function changesFrom(rows) {
  const save = [], remove = [];
  for (const row of rows) {
    if (!row.on) continue;
    if (row.status === 'gone') { remove.push(row.id); continue; }
    if (row.status !== 'new' && !isEdited(row)) continue;
    save.push({
      id: row.id, isNew: row.status === 'new',
      data: {
        title: row.title.trim(), date: row.date.trim(), endDate: row.endDate.trim() || null, category: row.category,
        source: row.source, importKey: row.pdf.key, importDate: row.pdf.date, importEndDate: row.pdf.endDate,
      },
    });
  }
  return { save, remove };
}
