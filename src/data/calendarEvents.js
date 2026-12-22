// Calendar event types. The events themselves are in Firestore (src/firebase/calendar.js).

export const CATEGORY_COLORS = {
  pt:          '#00FF88',  // green   – PT tests, ACFT
  ceremony:    '#FFD700',  // gold    – parades, balls, reviews
  competition: '#FF8C00',  // orange  – Raider, Cadet Challenge
  holiday:     '#888888',  // gray    – school / federal holidays
  training:    '#4FC3F7',  // blue    – leadership labs, JCLC, field training
  event:       '#CE93D8',  // purple  – battalion org events, Org Day
  school:      '#80DEEA',  // cyan    – school calendar items (AP testing, last day)
};

/** Human-readable label for each category */
export const CATEGORY_LABELS = {
  pt:          'PT',
  ceremony:    'Ceremony',
  competition: 'Competition',
  holiday:     'Holiday / No School',
  training:    'Training',
  event:       'Event',
  school:      'School',
};
