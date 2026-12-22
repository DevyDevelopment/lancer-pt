// Lets an admin choose a PDF in the browser.
const MAX_MB = 25;

export function pickPdf() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.style.display = 'none';
    const done = (fn, value) => { input.remove(); fn(value); };
    input.addEventListener('cancel', () => done(resolve, null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return done(resolve, null);
      if (file.size > MAX_MB * 1048576) return done(reject, new Error(`That file is over ${MAX_MB} MB. Export a smaller PDF.`));
      return file.arrayBuffer().then(b => done(resolve, { name: file.name, bytes: new Uint8Array(b) }), e => done(reject, e));
    });
    // Some browsers only open the picker for an input that is on the page.
    document.body.append(input);
    input.click();
  });
}
