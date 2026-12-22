import React from 'react';
import { EVENT_META } from '../../constants/theme';
import InstructLayout from '../../components/InstructLayout';

const STEPS = [
  { title: 'Set up your phone', text: 'Prop it at ground level on its side so it sees your whole body from the side. Use Flip to switch cameras.' },
  { title: 'Get into position', text: 'Elbows under shoulders, spine neutral, head in line, toes tucked.' },
  { title: 'Hold as long as you can', text: 'AI form check tracks your body on your phone (no video is uploaded) and draws your skeleton on screen. The timer pauses on a form break. Turn voice coaching on or off during the session.' },
  { title: 'Two warnings ends it', text: 'A second form warning, or touching the ground, ends the session.' },
];

export default function PlankInstructScreen({ navigation }) {
  return (
    <InstructLayout
      meta={EVENT_META.plank}
      summary="Hold a forearm plank. 3:20 scores 100 points, and every 5 seconds after that adds a point, up to 6:00."
      steps={STEPS}
      tip="Squeeze your glutes and push the floor away with your forearms. Breathe steadily instead of holding your breath."
      onStart={() => navigation.navigate('PlankSession')}
    />
  );
}
