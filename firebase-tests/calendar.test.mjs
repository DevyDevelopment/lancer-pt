// Calendar import: publishing, uploading again, and who may do it.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDocs, collection } from 'firebase/firestore';
import { makeCalendar } from './.build/firebase/calendar.mjs';
import { compareEvents, changesFrom } from './.build/calendarImport/compare.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const env = await initializeTestEnvironment({
  projectId: 'demo-lancer-calendar',
  firestore: { rules: fs.readFileSync(new URL('../src/firebase/firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});
await env.clearFirestore();
let passed = 0;
async function t(name, fn) { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '-', e.message); process.exitCode = 1; } }
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), 'cadets/admin'), { isAdmin: true });
  await setDoc(doc(ctx.firestore(), 'cadets/cadet'), { isAdmin: false });
  await setDoc(doc(ctx.firestore(), 'events/typed'), { title: 'Staff meeting', date: '2027-01-12', category: 'event' });
});
const as = uid => { const db = env.authenticatedContext(uid).firestore(); return { db, ...makeCalendar(db) }; };
const admin = as('admin'), cadet = as('cadet'), stranger = as('stranger');
const TODAY = '2026-12-21';
const ev = (date, title, endDate) => ({ date, title, category: 'event', ...(endDate ? { endDate } : {}) });
const upload = async (who, pdf) => {
  const dates = pdf.flatMap(e => [e.date, e.endDate || e.date]).sort();
  const rows = compareEvents(pdf, await who.getEventsBetween(dates[0], dates[dates.length - 1]), TODAY);
  await who.publishCalendarImport(changesFrom(rows));
};
const all = async who => (await getDocs(collection(who.db, 'events'))).docs.map(d => d.data()).map(e => `${e.date}${e.endDate ? `>${e.endDate}` : ''} ${e.title}`).sort();

const first = [ev('2026-12-22', 'Winter Break', '2027-01-02'), ev('2027-01-05', 'Lab 9'), ev('2027-01-20', 'Ball'), ev('2027-01-25', 'Picnic')];
await t('a cadet cannot publish', async () => { await assert.rejects(upload(cadet, first), /permission/i); });
await t('someone who has not joined cannot read it', async () => { await assert.rejects(all(stranger), /permission/i); });
await t('an admin publishes and every cadet sees it', async () => {
  await upload(admin, first);
  assert.deepEqual(await all(cadet), ['2026-12-22>2027-01-02 Winter Break', '2027-01-05 Lab 9', '2027-01-12 Staff meeting', '2027-01-20 Ball', '2027-01-25 Picnic']);
});
await t('the same PDF again adds nothing', async () => { const before = await all(cadet); await upload(admin, first); assert.deepEqual(await all(cadet), before); });
await t('an updated PDF moves, shortens and removes, and leaves typed events alone', async () => {
  await upload(admin, [ev('2026-12-22', 'Winter Break', '2026-12-31'), ev('2027-01-05', 'Lab 9'), ev('2027-01-27', 'Ball')]);
  assert.deepEqual(await all(cadet), ['2026-12-22>2026-12-31 Winter Break', '2027-01-05 Lab 9', '2027-01-12 Staff meeting', '2027-01-27 Ball']);
});
await t('a month shows events that began the month before', async () => {
  await upload(admin, [ev('2026-12-22', 'Winter Break', '2027-01-02')]);
  // Live: the first answer can be an older copy, so wait for the change to arrive.
  const jan = await new Promise((resolve, reject) => {
    const stop = cadet.listenMonthEvents(2027, 1, (e) => { if (e.length === 4) { stop(); resolve(e); } }, reject);
    setTimeout(() => reject(new Error('the change never arrived')), 5000);
  });
  assert.deepEqual(jan.map(e => e.title), ['Winter Break', 'Lab 9', 'Staff meeting', 'Ball']);
});
await t('a very long calendar (500 events) is saved', async () => {
  await upload(admin, Array.from({ length: 500 }, (_, i) => ev(`2028-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, `Event ${i}`)));
  assert.equal((await all(cadet)).length, 504);
});
console.log(`${passed} passed`);
await env.cleanup();
process.exit();
