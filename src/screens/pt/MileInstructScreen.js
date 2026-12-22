import React from 'react';
import { EVENT_META } from '../../constants/theme';
import InstructLayout from '../../components/InstructLayout';

const STEPS = [
  { title: 'Allow location', text: 'GPS tracks your route. No other setup needed.' },
  { title: 'Track or road', text: 'Works on a 400 m track or an open road.' },
  { title: 'Auto-stop at 1 mile', text: 'The session stops itself at 1,609 m and records your time.' },
  { title: 'Works offline', text: 'Your score saves on the phone and syncs when you reconnect.' },
];

export default function MileInstructScreen({ navigation }) {
  return (
    <InstructLayout
      meta={EVENT_META.mile}
      summary="Run one mile as fast as you can. GPS tracks distance and lap splits."
      warning="Spiked shoes are not allowed during timed events."
      steps={STEPS}
      tip="Most cadets go out too fast. Aim for even laps and save your sprint for the last 200 m."
      startLabel="Start run"
      onStart={() => navigation.navigate('MileSession')}
    />
  );
}
