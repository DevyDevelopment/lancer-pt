// MoveNet Thunder in the browser: the same model as the iPhone app, run with TensorFlow.js.
// Imported on demand, so people who never open the camera don't download it.
import * as tf from '@tensorflow/tfjs-core';
import { loadGraphModel } from '@tensorflow/tfjs-converter';
import '@tensorflow/tfjs-backend-webgl';

const SIZE = 256;
let modelPromise = null;

export function loadPoseModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      if (!(await tf.setBackend('webgl'))) throw new Error('This browser has no WebGL');
      const model = await loadGraphModel('/models/movenet-thunder/model.json');
      // The first run compiles the shaders and takes seconds; do it before "ready".
      const warm = tf.tidy(() => model.execute(tf.zeros([1, SIZE, SIZE, 3], 'int32')));
      await warm.data();
      warm.dispose();
      return makeEstimator(model);
    })();
    modelPromise.catch(() => { modelPromise = null; }); // allow a retry
  }
  return modelPromise;
}

function makeEstimator(model) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  // Returns a pose with keypoints in source pixels, or null if the frame isn't ready.
  return async function estimate(source, W, H) {
    if (!W || !H) return null;
    // Letterbox into the square input, like the native resizer's 'contain'.
    const scale = Math.min(SIZE / W, SIZE / H);
    const cw = W * scale;
    const ch = H * scale;
    const padX = (SIZE - cw) / 2;
    const padY = (SIZE - ch) / 2;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(source, padX, padY, cw, ch);

    const result = tf.tidy(() => model.execute(tf.expandDims(tf.browser.fromPixels(canvas), 0)));
    const out = await result.data();
    result.dispose();

    const keypoints = [];
    for (let i = 0; i < 17; i++) {
      keypoints.push({
        x: ((out[i * 3 + 1] * SIZE - padX) / cw) * W,
        y: ((out[i * 3] * SIZE - padY) / ch) * H,
        score: out[i * 3 + 2],
      });
    }
    return { keypoints, width: W, height: H };
  };
}
