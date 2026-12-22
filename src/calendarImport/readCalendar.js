// PDF bytes -> { events } or { problem } with words to show the admin.
import { readPdf } from './pdfText';
import { findEvents } from './findEvents';

const SCANNED = 'This PDF is a scan or a picture, so it has no text the app can read. Export the calendar as a PDF from the program it was made in (Word, Excel, Google Docs), or add the events by hand.';

export function readCalendar({ name, bytes }, today = new Date()) {
  let pages;
  try {
    ({ pages } = readPdf(bytes));
  } catch (e) {
    if (e.code === 'locked') return { problem: 'This PDF is locked, so the app can\'t read it. Open it, print it to a new PDF, and choose that one.' };
    if (e.code === 'not-pdf') return { problem: 'That file isn\'t a PDF. If it\'s a Word or Excel file, export it as a PDF first.' };
    return { problem: 'The app couldn\'t read this PDF. It may be damaged. Try exporting it again.' };
  }
  const words = pages.reduce((n, p) => n + p.words.length, 0);
  const unreadable = pages.reduce((n, p) => n + p.unreadable, 0);
  if (!words) return { problem: pages.some(p => p.hasImage) ? SCANNED : 'This PDF has no text the app can read. Export the calendar as a PDF again from the program it was made in, or add the events by hand.' };
  if (unreadable > words * 2) return { problem: 'This PDF hides its text, so the app can\'t read it. Open it, print it to a new PDF, and choose that one.' };

  const events = findEvents({ pages }, { today, fileName: name });
  if (!events.length) return { problem: 'The app read this PDF but found no dates with events. It works best with month grids and with lists that have a date on each line.' };
  const blank = pages.map((p, i) => (p.words.length < 3 && p.hasImage ? i + 1 : 0)).filter(Boolean);
  return {
    events,
    note: blank.length ? `Page ${blank.join(', ')} ${blank.length > 1 ? 'are pictures' : 'is a picture'}, so any events there are missing. Add those by hand.` : null,
  };
}
