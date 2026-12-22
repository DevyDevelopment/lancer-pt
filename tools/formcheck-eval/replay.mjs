// Replays MoveNet keypoints saved by run_movenet.py through the app's analyzers.
// node --experimental-default-type=module --loader ./scripts/esm-ext-loader.mjs tools/formcheck-eval/replay.mjs <dir> [ids...] [--trace]
import fs from 'node:fs';
import { createPushupAnalyzer } from '../../src/formcheck/pushupAnalyzer.js';
import { createPlankAnalyzer } from '../../src/formcheck/plankAnalyzer.js';
import { createSmoother } from '../../src/formcheck/poseMath.js';
import { checkSetup } from '../../src/formcheck/setupCheck.js';

const [dir, ...rest] = process.argv.slice(2);
const trace = rest.includes('--trace');
const ids = rest.filter(a => !a.startsWith('--'));
const index = JSON.parse(fs.readFileSync(`${dir}/index.json`));
for (const clip of index) {
  if (ids.length && !ids.includes(clip.id)) continue;
  const data = JSON.parse(fs.readFileSync(`${dir}/${clip.id}.json`));
  const W = Math.max(...data.frames.flatMap(f => f.kps.map(k => k[0]))) > 700 ? 1280 : 640;
  const an = createPushupAnalyzer();
  const pl = createPlankAnalyzer();
  const sm = createSmoother();
  const ev = [];
  const setupHints = {};
  let lastState = '';
  for (const f of data.frames) {
    const kps = sm.push(f.kps.map(([x, y, score]) => ({ x, y, score })));
    const pose = { keypoints: kps, width: data.width || W, height: data.height || 720, t: f.t * 1000 };
    const r = an.push(pose);
    const p = pl.push(pose);
    const s = checkSetup(pose, 'unknown');
    setupHints[s.issue || 'ok'] = (setupHints[s.issue || 'ok'] || 0) + 1;
    if (r.event) ev.push(`${f.t.toFixed(1)}s ${r.event.type}${r.event.reason ? ':' + r.event.reason : ''}`);
    if (trace) {
      const m = r.metrics;
      const line = m ? `elbow ${m.elbow.toFixed(0)} hip ${m.hipOffset.toFixed(3)} tilt ${m.tilt.toFixed(0)} knee ${m.kneeAngle?.toFixed(0)} ${m.fault || ''}` : 'lost';
      const st = `${an.state} ${r.cue}`;
      console.log(`${f.t.toFixed(2)} ${line} | ${st}${r.event ? ' <<' + r.event.type + ':' + (r.event.reason || r.event.count) : ''}`);
    }
  }
  console.log(`${clip.id} (${clip.class}, ${clip.duration.toFixed(0)}s) ${clip.title.slice(5, 60)}`);
  console.log(`  reps ${an.reps} no-reps ${an.noReps} | plank warnings ${pl.warnings} | setup: ${JSON.stringify(setupHints)}`);
  if (ev.length) console.log('  ' + ev.join(', '));
}
