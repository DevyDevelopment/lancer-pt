// Battalion calendar: events/{id}. Everyone in the battalion can read it and
// only admins can write (firestore.rules).
//   date     'YYYY-MM-DD', endDate the same (optional, last day of a longer event)
//   title, category, description
//   source   'pdf' when it came from an uploaded calendar, with importKey,
//            importDate and importEndDate remembering what that PDF said
import {
  collection, deleteField, doc, getDocsFromServer, onSnapshot, orderBy, query, serverTimestamp, where, writeBatch,
} from 'firebase/firestore';

const MAX_DAYS = 62;   // the longest event a search has to look back for
const BATCH = 450;     // Firestore allows 500 writes at a time

const shift = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const readAll = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));

export function makeCalendar(db) {
  // Events that touch any day from first to last, also ones that began earlier.
  const between = (first, last) => query(
    collection(db, 'events'), where('date', '>=', shift(first, -MAX_DAYS)), where('date', '<=', last), orderBy('date', 'asc'),
  );
  const touching = (list, first) => list.filter(ev => (ev.endDate || ev.date) >= first);

  return {
    /** Always asks the server, so an import is never compared with old data. */
    async getEventsBetween(first, last) {
      return touching(readAll(await getDocsFromServer(between(first, last))), first);
    },

    /** Live events for one month (month is 1 to 12). Returns the unsubscribe function. */
    listenMonthEvents(year, month, callback, onError) {
      const first = `${year}-${String(month).padStart(2, '0')}-01`;
      const last = `${first.slice(0, 8)}31`;
      return onSnapshot(between(first, last), snap => callback(touching(readAll(snap), first)),
        (err) => { console.warn('[listenMonthEvents] error:', err.message); onError?.(err); });
    },

    /** Saves the changes an admin approved: { save: [{ id, isNew, data }], remove: [id] }. */
    async publishCalendarImport({ save, remove }) {
      const steps = [
        ...save.map(({ id, isNew, data }) => batch => batch.set(doc(db, 'events', id), {
          ...data,
          endDate: data.endDate || (isNew ? null : deleteField()),
          ...(isNew ? { description: '', createdAt: serverTimestamp() } : { updatedAt: serverTimestamp() }),
        }, { merge: true })),
        ...remove.map(id => batch => batch.delete(doc(db, 'events', id))),
      ];
      for (let i = 0; i < steps.length; i += BATCH) {
        const batch = writeBatch(db);
        steps.slice(i, i + BATCH).forEach(step => step(batch));
        await batch.commit();
      }
    },
  };
}
