#!/usr/bin/env node
// Downloads Google's MoveNet SinglePose Thunder (float16) TFLite model into
// assets/models/movenet-thunder.tflite. Run once after cloning: `npm run fetch-pose-model`.
// CI runs it before every iOS build. Model license: Apache 2.0 (Google).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'assets', 'models', 'movenet-thunder.tflite');
const SOURCES = [
  'https://www.kaggle.com/api/v1/models/google/movenet/tfLite/singlepose-thunder-tflite-float16/1/download',
  'https://tfhub.dev/google/lite-model/movenet/singlepose/thunder/tflite/float16/4?lite-format=tflite',
  'https://storage.googleapis.com/tfhub-lite-models/google/lite-model/movenet/singlepose/thunder/tflite/float16/4.tflite',
];

const isTflite = b => b.length > 1_000_000 && b.toString('latin1', 4, 8) === 'TFL3';

// Minimal tar reader: returns the first *.tflite entry.
function fromTar(buf) {
  let off = 0;
  while (off + 512 <= buf.length) {
    const name = buf.toString('utf8', off, off + 100).replace(/\0.*$/s, '');
    if (!name) break;
    const size = parseInt(buf.toString('utf8', off + 124, off + 136).replace(/\0.*$/s, '').trim() || '0', 8);
    const data = buf.subarray(off + 512, off + 512 + size);
    if (name.endsWith('.tflite') || isTflite(data)) return data;
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}

function unpack(buf) {
  if (isTflite(buf)) return buf;
  if (buf[0] === 0x1f && buf[1] === 0x8b) return unpack(zlib.gunzipSync(buf));
  const tarred = fromTar(buf);
  if (tarred && isTflite(tarred)) return tarred;
  return null;
}

(async () => {
  if (fs.existsSync(OUT) && isTflite(fs.readFileSync(OUT)) && !process.argv.includes('--force')) {
    console.log(`Pose model already present: ${OUT}`);
    return;
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  for (const url of SOURCES) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) { console.warn(`  ${res.status} from ${url}`); continue; }
      const model = unpack(Buffer.from(await res.arrayBuffer()));
      if (!model) { console.warn(`  ${url} did not contain a .tflite model`); continue; }
      fs.writeFileSync(OUT, model);
      console.log(`Saved MoveNet Thunder (${(model.length / 1e6).toFixed(1)} MB) to ${OUT}`);
      return;
    } catch (e) {
      console.warn(`  ${url} failed: ${e.message}`);
    }
  }
  console.error('Could not download the MoveNet model from any source.');
  // --soft (used by postinstall) warns instead of failing, so offline installs still work.
  process.exit(process.argv.includes('--soft') ? 0 : 1);
})();
