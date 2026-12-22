import React from 'react';
import { EVENT_META } from '../../constants/theme';
import InstructLayout from '../../components/InstructLayout';

const STEPS = [
  { title: 'Set up your phone', text: 'Set it on the floor in landscape, 6 to 8 ft away, so it sees your whole body from the side. Use Flip to switch cameras.' },
  { title: 'Follow the cadence', text: 'The voice says "Down", then "Up", every 2 seconds. That is one rep every 4 seconds.' },
  { title: 'AI form check counts reps', text: 'A rep counts only with arms locked out at the top, upper arms parallel at the bottom, and a straight body. It runs on your phone and no video is uploaded. Tap − or + to correct the count.' },
  { title: 'Up to 6 minutes', text: 'Keep going on the cadence as long as you can. The session ends when you stop or the 6-minute timer runs out.' },
];

export default function PushupInstructScreen({ navigation }) {
  return (
    <InstructLayout
      meta={EVENT_META.pushup}
      summary="As many push-ups as you can on a spoken cadence, one every 4 seconds, for up to 6 minutes."
      steps={STEPS}
      tip="Core braced, spine neutral, hands just outside shoulder width. Chest near the floor on every rep."
      onStart={() => navigation.navigate('PushupSession')}
    />
  );
}
