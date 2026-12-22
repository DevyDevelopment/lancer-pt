// Plank scoring — same table for M and F per NWDRC PST document
// Source: Chapter 6 - Physical Strength document (image table, M/F column identical)
// 100 pts = 3:20 (200s) for both genders
// Extended: +1 pt per additional 5 seconds above 200s, max 6:00 (360s)

// Sorted [minSeconds, score] breakpoints directly from document
const PLANK_BREAKPOINTS = [
  [0, 0], [40, 0], [41, 2], [42, 4], [43, 6], [44, 8], [45, 10], [46, 12], [47, 14],
  [48, 16], [49, 18], [50, 20], [51, 22], [52, 24], [53, 26], [54, 28], [55, 30],
  [56, 32], [57, 34], [58, 36], [59, 38], [60, 40], [61, 42], [62, 44], [63, 46],
  [64, 48], [65, 50], [66, 52], [67, 54], [68, 56], [69, 58], [70, 60],
  // Above 1:10 (70s): variable intervals per document table
  [73, 61], [76, 62], [80, 63], [83, 64], [86, 65], [90, 66], [93, 67], [96, 68],
  [99, 69], [102, 70], [106, 71], [109, 72], [112, 73], [116, 74], [119, 75],
  [122, 76], [125, 77], [128, 78], [132, 79], [135, 80], [138, 81], [142, 82],
  [145, 83], [148, 84], [151, 85], [155, 86], [158, 87], [161, 88], [164, 89],
  [167, 90], [171, 91], [174, 92], [177, 93], [181, 94], [184, 95], [187, 96],
  [190, 97], [194, 98], [197, 99], [200, 100],
  // Extended: +1 per 5s above 200s, max 360s
  [205, 101], [210, 102], [215, 103], [220, 104], [225, 105], [230, 106], [235, 107],
  [240, 108], [245, 109], [250, 110], [255, 111], [260, 112], [265, 113], [270, 114],
  [275, 115], [280, 116], [285, 117], [290, 118], [295, 119], [300, 120], [305, 121],
  [310, 122], [315, 123], [320, 124], [325, 125], [330, 126], [335, 127], [340, 128],
  [345, 129], [350, 130], [355, 131], [360, 132],
];

export const PLANK_100PT_SECONDS = 200; // 3:20 — same for both genders
export const PLANK_MAX_SECONDS = 360;   // 6:00

// Gender param kept for API compat but table is identical for M and F
export function getPlankScore(seconds, _gender) {
  if (!seconds || seconds < 0) return 0;
  const capped = Math.min(seconds, PLANK_MAX_SECONDS);
  let score = 0;
  for (const [minSec, pts] of PLANK_BREAKPOINTS) {
    if (capped >= minSec) score = pts;
    else break;
  }
  return score;
}

export function formatPlankTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
