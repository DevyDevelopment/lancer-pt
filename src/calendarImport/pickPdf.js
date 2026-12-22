// Lets an admin choose a PDF on the phone. The file picker is part of
// expo-file-system, which every Expo build already includes, so this works in
// installed apps without a new install.
const MAX_MB = 25;

export async function pickPdf() {
  let File;
  // Loaded here so a missing picker can't stop the rest of the app from opening.
  try { ({ File } = require('expo-file-system')); } catch (e) { /* handled below */ }
  if (!File?.pickFileAsync) throw new Error('This version of the app can\'t open files. Install the latest one and try again.');
  let file;
  try {
    file = await File.pickFileAsync(undefined, 'application/pdf');
  } catch (e) {
    if (/cancel/i.test(`${e?.code} ${e?.message}`)) return null;
    throw e;
  }
  if (Array.isArray(file)) file = file[0];
  if (!file) return null;
  if (file.size > MAX_MB * 1048576) throw new Error(`That file is over ${MAX_MB} MB. Export a smaller PDF.`);
  let name = file.name || 'Calendar.pdf';
  try { name = decodeURIComponent(name); } catch (e) { /* keep it as it is */ }
  return { name, bytes: await file.bytes() };
}
