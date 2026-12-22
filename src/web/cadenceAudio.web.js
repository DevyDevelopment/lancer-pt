// The first 380 seconds of assets/audio/cadence.mp3 in mono: 2 MB instead of 9 MB, with the same
// timing. The test ends at 376 seconds. If the recording changes, make this copy again:
//   ffmpeg -t 380 -i assets/audio/cadence.mp3 -ac 1 -b:a 48k -map_metadata -1 public/audio/cadence.mp3
const URL = '/audio/cadence.mp3';
export default URL;

let ready = null;

// Reps are judged against the recording, so it has to be on the phone before START.
export function loadCadence() {
  if (!ready) {
    ready = fetch(URL).then(async (r) => {
      if (!r.ok) throw new Error(`cadence audio: ${r.status}`);
      await r.arrayBuffer();
    });
    ready.catch(() => { ready = null; }); // allow a retry
  }
  return ready;
}
