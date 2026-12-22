// Official JROTC Cadet Challenge Percentile Tables
// Source: U1C5L2 Text HO — Cadet Challenge (Figures 5.2.4 and 5.2.5)

// 85th Percentile Standards (Fitness Ribbon N-2-2)
export const CC_85TH = {
  male: {
    13: { curlUps: 53, partialCurlUps: 59, shuttleRun: 9.5,  vSitReach: 3.5,  sitReach: 33, mileRun: 410, pullUps: 7,  rtAnglePushUps: 39 },
    14: { curlUps: 56, partialCurlUps: 62, shuttleRun: 9.1,  vSitReach: 4.5,  sitReach: 36, mileRun: 386, pullUps: 10, rtAnglePushUps: 40 },
    15: { curlUps: 57, partialCurlUps: 75, shuttleRun: 9.0,  vSitReach: 5.0,  sitReach: 37, mileRun: 380, pullUps: 11, rtAnglePushUps: 42 },
    16: { curlUps: 56, partialCurlUps: 73, shuttleRun: 8.7,  vSitReach: 6.0,  sitReach: 38, mileRun: 368, pullUps: 11, rtAnglePushUps: 44 },
    17: { curlUps: 55, partialCurlUps: 66, shuttleRun: 8.7,  vSitReach: 7.0,  sitReach: 41, mileRun: 366, pullUps: 13, rtAnglePushUps: 53 },
  },
  female: {
    13: { curlUps: 46, partialCurlUps: 59, shuttleRun: 10.2, vSitReach: 7.0,  sitReach: 38, mileRun: 493, pullUps: 2,  rtAnglePushUps: 21 },
    14: { curlUps: 47, partialCurlUps: 48, shuttleRun: 10.1, vSitReach: 8.0,  sitReach: 40, mileRun: 479, pullUps: 2,  rtAnglePushUps: 20 },
    15: { curlUps: 48, partialCurlUps: 38, shuttleRun: 10.0, vSitReach: 8.0,  sitReach: 43, mileRun: 488, pullUps: 2,  rtAnglePushUps: 20 },
    16: { curlUps: 45, partialCurlUps: 49, shuttleRun: 10.1, vSitReach: 9.0,  sitReach: 42, mileRun: 503, pullUps: 1,  rtAnglePushUps: 24 },
    17: { curlUps: 44, partialCurlUps: 58, shuttleRun: 10.0, vSitReach: 8.0,  sitReach: 42, mileRun: 495, pullUps: 1,  rtAnglePushUps: 25 },
  },
};

// 50th Percentile Standards (Athletic Ribbon N-2-3)
export const CC_50TH = {
  male: {
    13: { curlUps: 42, partialCurlUps: 39, shuttleRun: 10.2, vSitReach: 0.5,  sitReach: 26, mileRun: 486, pullUps: 3,  rtAnglePushUps: 24, flexedArmHang: 14 },
    14: { curlUps: 45, partialCurlUps: 40, shuttleRun: 9.9,  vSitReach: 1.0,  sitReach: 28, mileRun: 464, pullUps: 5,  rtAnglePushUps: 24, flexedArmHang: 20 },
    15: { curlUps: 45, partialCurlUps: 45, shuttleRun: 9.7,  vSitReach: 2.0,  sitReach: 30, mileRun: 450, pullUps: 6,  rtAnglePushUps: 30, flexedArmHang: 30 },
    16: { curlUps: 45, partialCurlUps: 37, shuttleRun: 9.4,  vSitReach: 3.0,  sitReach: 30, mileRun: 430, pullUps: 7,  rtAnglePushUps: 30, flexedArmHang: 28 },
    17: { curlUps: 44, partialCurlUps: 42, shuttleRun: 9.4,  vSitReach: 3.0,  sitReach: 34, mileRun: 424, pullUps: 8,  rtAnglePushUps: 37, flexedArmHang: 30 },
  },
  female: {
    13: { curlUps: 37, partialCurlUps: 40, shuttleRun: 11.1, vSitReach: 3.5,  sitReach: 31, mileRun: 623, pullUps: 1,  rtAnglePushUps: 11, flexedArmHang: 8  },
    14: { curlUps: 37, partialCurlUps: 30, shuttleRun: 11.2, vSitReach: 4.5,  sitReach: 33, mileRun: 606, pullUps: 1,  rtAnglePushUps: 10, flexedArmHang: 9  },
    15: { curlUps: 36, partialCurlUps: 26, shuttleRun: 11.0, vSitReach: 5.0,  sitReach: 36, mileRun: 598, pullUps: 1,  rtAnglePushUps: 15, flexedArmHang: 7  },
    16: { curlUps: 35, partialCurlUps: 26, shuttleRun: 10.9, vSitReach: 5.5,  sitReach: 34, mileRun: 631, pullUps: 1,  rtAnglePushUps: 12, flexedArmHang: 7  },
    17: { curlUps: 34, partialCurlUps: 40, shuttleRun: 11.0, vSitReach: 4.5,  sitReach: 35, mileRun: 622, pullUps: 1,  rtAnglePushUps: 16, flexedArmHang: 7  },
  },
};

// Events where lower value = better performance
export const CC_LOWER_IS_BETTER = ['shuttleRun', 'mileRun'];

// Event metadata
export const CC_EVENTS = [
  {
    key: 'curlUps',
    label: 'Curl-Ups',
    altKey: 'partialCurlUps',
    altLabel: 'Partial Curl-Ups',
    unit: 'reps',
    description: 'Max reps in 60 seconds',
  },
  {
    key: 'shuttleRun',
    label: 'Shuttle Run',
    unit: 'sec',
    description: 'Best of 2 runs (30 ft x2), to nearest 0.1s',
    lowerBetter: true,
  },
  {
    key: 'vSitReach',
    label: 'V-Sit Reach',
    altKey: 'sitReach',
    altLabel: 'Sit and Reach',
    unit: 'in',
    altUnit: 'cm',
    description: 'Inches past baseline (+) or behind (-)',
  },
  {
    key: 'mileRun',
    label: 'One-Mile Run/Walk',
    unit: 'sec',
    description: 'Time in seconds',
    lowerBetter: true,
  },
  {
    key: 'pullUps',
    label: 'Pull-Ups',
    altKey: 'rtAnglePushUps',
    altLabel: 'Right Angle Push-Ups',
    alt2Key: 'flexedArmHang',
    alt2Label: 'Flexed-Arm Hang',
    unit: 'reps',
    alt2Unit: 'sec',
    description: 'Reps (no time limit) or alternative event',
  },
];

/**
 * Get percentile band for a given score.
 * Returns 85 if meets 85th percentile standard,
 *         50 if meets 50th percentile standard,
 *         0  if below 50th percentile standard.
 *
 * Note: flexedArmHang has no 85th percentile standard in the official tables
 * (it is an alternative used only when a cadet cannot perform pull-ups).
 * For those events only the 50th standard is checked.
 */
export function getCCPercentile(eventKey, value, age, gender) {
  const ageKey    = Math.min(Math.max(Math.round(age), 13), 17);
  const genderKey = gender === 'Female' ? 'female' : 'male';

  const std85 = CC_85TH[genderKey]?.[ageKey]?.[eventKey];  // may be undefined (e.g. flexedArmHang)
  const std50 = CC_50TH[genderKey]?.[ageKey]?.[eventKey];

  if (std50 === undefined) return 0; // no data at all for this event/age/gender

  const lowerBetter = CC_LOWER_IS_BETTER.includes(eventKey);

  if (lowerBetter) {
    if (std85 !== undefined && value <= std85) return 85;
    if (value <= std50) return 50;
    return 0;
  } else {
    if (std85 !== undefined && value >= std85) return 85;
    if (value >= std50) return 50;
    return 0;
  }
}

// Convert mile time string "MM:SS" to seconds
export function parseMileTime(str) {
  if (!str) return 0;
  const parts = String(str).split(':');
  if (parts.length === 2) return parseInt(parts[0]) * 60 + parseInt(parts[1]);
  return parseFloat(str);
}
