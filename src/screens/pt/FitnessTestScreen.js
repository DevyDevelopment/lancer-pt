// Fitness test: push-ups, 5 min rest, plank, 5 min rest, mile, then one score.
// The state lives in src/fitnessTest and is saved on the phone after every step.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Speech from 'expo-speech';
import { COLORS, FONTS, SIZES, SPACING, EVENT_META, TYPE } from '../../constants/theme';
import { BADGES } from '../../constants/badges';
import { useAuth } from '../../hooks/useAuth';
import { useKeepScreenOn } from '../../web/useKeepScreenOn';
import { getSessions } from '../../firebase/firestoreService';
import { getQueuedCount } from '../../utils/offlineQueue';
import { formatPlankTime } from '../../data/plankScores';
import { formatMileTime } from '../../data/mileScores';
import { Banner, Button, ListRow, Sheet, useToast } from '../../components/ui';
import InstructLayout from '../../components/InstructLayout';
import RankUpModal from '../../components/RankUpModal';
import {
  useFitnessTest, loadTest, beginTest, saveResults, abandonTest, closeTest,
} from '../../fitnessTest/flow';
import { EVENTS, phaseOf, scoreTest, problems, testsFromSessions, clock } from '../../fitnessTest/testState';
import { askForRestAlerts } from '../../fitnessTest/restAlert';

const SESSION_ROUTE = { pushup: 'PushupSession', plank: 'PlankSession', mile: 'MileSession' };

const STEPS = [
  { title: 'Push-ups', text: 'On the cadence, for up to 6 minutes. Breaking the cadence or the form rules ends the event.' },
  { title: 'Rest 5 minutes', text: 'The plank unlocks when the clock runs out. Start it within 15 minutes.' },
  { title: 'Plank', text: 'Up to 6 minutes. You get one warning for form, then the event ends.' },
  { title: 'Rest 5 minutes', text: 'Get to where you will run.' },
  { title: 'One mile run', text: 'Tracked by GPS. An unfinished mile scores 0.' },
];

const HOW_TO = {
  pushup: 'Set the phone on the floor on its side, 6 to 8 ft away, so it sees your whole body from the side.',
  plank: 'Set the phone on the floor on its side, 6 to 8 ft away, so it sees your whole body from the side.',
  mile: "Go outside for GPS and don't lock the phone while you run. A locked phone stops measuring your distance.",
};

const REASONS = {
  cadence_break: 'Broke the cadence', missed: 'Broke the cadence',
  form_break: 'Form break', body_down: 'Body touched the ground', knees_down: 'Knees touched the ground',
  hands_lifted: 'Hands left the ground', feet_lifted: 'Feet left the ground', timer: 'Full 6 minutes',
};

const PROBLEMS = {
  restarted: e => `${EVENT_META[e].label} was cut off and started again`,
  long_rest: e => `The rest before the ${EVENT_META[e].label.toLowerCase()} went over 15 minutes`,
};

function resultText(event, r) {
  if (event === 'pushup') return `${r.reps} rep${r.reps === 1 ? '' : 's'}`;
  if (event === 'plank') return formatPlankTime(r.seconds || 0);
  return r.incomplete ? 'Not finished' : formatMileTime(r.seconds);
}

export default function FitnessTestScreen({ navigation }) {
  const { cadet } = useAuth();
  const test = useFitnessTest();
  useEffect(() => { loadTest(cadet?.id); }, [cadet?.id]);
  // The event screens turn the phone sideways.
  useFocusEffect(useCallback(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []));

  if (!cadet) return null;
  if (!test) return <Intro cadet={cadet} />;
  if (EVENTS.every(e => test.results[e])) {
    return <Score key={test.id} test={test} cadet={cadet} onDone={() => { closeTest(); navigation.popTo('PTMenu'); }} />;
  }
  return <Active test={test} cadet={cadet} navigation={navigation} />;
}

// ─── Before the test ────────────────────────────────────────────────────────
function Intro({ cadet }) {
  const [past, setPast] = useState([]);
  useEffect(() => {
    let live = true;
    getSessions(cadet.id, 60).then(s => { if (live) setPast(testsFromSessions(s)); }).catch(() => {});
    return () => { live = false; };
  }, [cadet.id]);

  async function start() {
    await askForRestAlerts();
    beginTest(cadet.gender);
  }

  return (
    <InstructLayout
      meta={{ color: COLORS.primary }}
      summary="The full test in order, with 5 minutes of rest between events. You get one score out of 300 at the end."
      steps={STEPS}
      tip="It takes about 35 minutes, so charge your phone first. If the app closes, open Train to pick up where you left off."
      startLabel="Start test"
      onStart={start}
    >
      {past.length > 0 ? (
        <View style={{ marginBottom: SPACING.xl }}>
          <Text style={TYPE.overline}>YOUR LAST TESTS</Text>
          {past.slice(0, 3).map(t => (
            <ListRow
              key={t.id}
              title={new Date(t.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
              subtitle={`Push-ups ${t.counted.pushup}, plank ${t.counted.plank}, mile ${t.counted.mile}${t.official ? '' : '. Not official'}`}
              right={t.total}
            />
          ))}
        </View>
      ) : null}
    </InstructLayout>
  );
}

// ─── During the test ────────────────────────────────────────────────────────
function Active({ test, cadet, navigation }) {
  useKeepScreenOn();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const toast = useToast();
  const { setQueuedSessions } = useAuth();
  const [now, setNow] = useState(Date.now());
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);
  const lastLeft = useRef(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [test]);

  const phase = phaseOf(test, now);
  const { event } = phase;
  const resting = phase.kind === 'rest';
  const left = resting ? Math.ceil((phase.readyAt - now) / 1000) : 0;

  // Spoken calls. Only when the clock crosses the mark, so coming back late stays quiet.
  useEffect(() => {
    const before = lastLeft.current;
    lastLeft.current = resting ? left : 0;
    if (before === null || !focused || !event) return;
    const crossed = s => before > s && lastLeft.current <= s && before - lastLeft.current <= 3;
    const name = EVENT_META[event].label;
    if (crossed(60)) Speech.speak(`One minute left. ${name} is next.`);
    else if (crossed(10)) Speech.speak('Ten seconds.');
    else if (crossed(0)) Speech.speak(`Rest is over. Start your ${name} when you're ready.`);
  }, [left, resting, focused, event]);

  async function end() {
    setEnding(true);
    const out = await abandonTest(cadet.id);
    getQueuedCount().then(setQueuedSessions).catch(() => {});
    if (!out || out.queued) toast.show("Test ended. Your finished events will save when you're back online.", 'info');
    else toast.show('Test ended', 'info');
  }

  const lateLeft = phase.lateAt ? phase.lateAt - now : null;
  const finished = EVENTS.filter(e => test.results[e]);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {phase.kind === 'expired' ? (
          <>
            <Text style={styles.big}>Out of time</Text>
            <Text style={styles.lead}>
              This test was left unfinished for over 3 hours, so it can't be scored.
              {finished.length ? ' The events you finished will be saved as normal sessions.' : ''}
            </Text>
          </>
        ) : resting ? (
          <>
            <Text style={TYPE.overline}>REST</Text>
            <Text style={styles.clock} accessibilityLabel={`${left} seconds of rest left`}>{clock(phase.readyAt - now)}</Text>
            <Text style={styles.lead}>{EVENT_META[event].label} is next. {HOW_TO[event]}</Text>
          </>
        ) : (
          <>
            <Text style={TYPE.overline}>EVENT {EVENTS.indexOf(event) + 1} OF 3</Text>
            <Text style={styles.big}>{EVENT_META[event].label}</Text>
            <Text style={styles.lead}>{HOW_TO[event]}</Text>
            {lateLeft !== null ? (
              <Text style={[styles.late, lateLeft < 60000 && { color: COLORS.warning }]}>
                {lateLeft > 0
                  ? `Start within ${clock(lateLeft)} to keep the test official.`
                  : 'You rested over 15 minutes. You can still finish, but the test will be marked not official.'}
              </Text>
            ) : null}
          </>
        )}

        {test.notice ? <Banner color={COLORS.danger} text={`${test.notice} That try didn't count.`} /> : null}

        <View style={{ marginTop: SPACING.lg }}>
          {EVENTS.map(e => <EventRow key={e} event={e} test={test} active={e === event} />)}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: SPACING.base + insets.bottom }]}>
        {phase.kind === 'expired' ? (
          <Button title="Close test" size="lg" onPress={end} loading={ending} />
        ) : (
          <>
            <Button
              title={resting ? `Rest ${clock(phase.readyAt - now)}` : `Start ${EVENT_META[event].label}`}
              icon={resting ? undefined : 'play'}
              size="lg"
              disabled={resting}
              onPress={() => navigation.navigate(SESSION_ROUTE[event], { fitnessTestId: test.id })}
            />
            <Button title="End test" variant="ghost" color={COLORS.textMuted} style={{ marginTop: SPACING.sm }}
              onPress={() => setConfirmEnd(true)} />
          </>
        )}
      </View>

      <Sheet visible={confirmEnd} onClose={() => setConfirmEnd(false)} title="End the test?">
        <Text style={TYPE.body}>
          You won't get a test score.{finished.length ? ' The events you finished are saved as normal sessions.' : ''}
        </Text>
        <Button title="Keep going" style={{ marginTop: SPACING.lg }} onPress={() => setConfirmEnd(false)} />
        <Button title="End test" variant="danger" style={{ marginTop: SPACING.sm }} loading={ending} onPress={end} />
      </Sheet>
    </View>
  );
}

function EventRow({ event, test, active, points }) {
  const r = test.results[event];
  const detail = r ? (r.reasonText || REASONS[r.reason]) : null;
  return (
    <ListRow
      title={EVENT_META[event].label}
      subtitle={r ? [resultText(event, r), detail].filter(Boolean).join('. ') : active ? 'Next' : 'Not started'}
      right={r && points !== undefined ? `${points} pts` : r ? 'Done' : ' '}
    />
  );
}

// ─── The score ──────────────────────────────────────────────────────────────
function Score({ test, cadet, onDone }) {
  const insets = useSafeAreaInsets();
  const { setQueuedSessions, clearPendingRankUp } = useAuth();
  const [state, setState] = useState('saving'); // saving | saved | queued | failed
  const [saved, setSaved] = useState({ badges: [], refused: null });
  const newTier = useRef(null);
  const [rankUp, setRankUp] = useState(null);
  const { counted, raw, total, capped } = scoreTest(test);
  const issues = problems(test);

  async function save() {
    setState('saving');
    try {
      const out = await saveResults(cadet.id);
      setSaved({ badges: [...new Set(out.badges)], refused: out.refused });
      if (out.newTier) newTier.current = out.newTier;
      if (out.queued) setQueuedSessions(n => (n || 0) + out.queued);
      setState(out.queued ? 'queued' : 'saved');
    } catch (e) {
      console.warn('[fitnessTest] save failed:', e?.message);
      setState('failed');
    }
  }
  useEffect(() => { save(); }, []);

  // The rank-up screen covers everything, so the score gets seen first.
  function done() {
    if (newTier.current) setRankUp(newTier.current);
    else onDone();
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={TYPE.overline}>YOUR SCORE</Text>
        <Text style={styles.clock}>{total}</Text>
        <Text style={styles.lead}>out of 300, {test.gender.toLowerCase()} standards</Text>

        <View style={{ marginVertical: SPACING.lg }}>
          {EVENTS.map(e => <EventRow key={e} event={e} test={test} points={counted[e]} />)}
        </View>

        {capped ? (
          <Text style={styles.note}>
            {EVENTS.filter(e => raw[e] > 100).map(e => `${EVENT_META[e].label} earned ${raw[e]}`).join(' and ')}, but
            points over 100 only count when all three events reach 100.
          </Text>
        ) : null}
        {issues.length ? (
          <Text style={styles.note}>
            Not an official test. {issues.map(p => PROBLEMS[p.code](p.event)).join('. ')}.
          </Text>
        ) : null}

        {state === 'saved' ? <Banner color={COLORS.success} text="Saved to your profile" /> : null}
        {state === 'queued' ? <Banner color={COLORS.warning} text="Saved on this phone. It'll sync when you're back online." /> : null}
        {state === 'failed' ? <Banner color={COLORS.danger} text="Couldn't save your score. It's still on this phone, so try again." /> : null}
        {saved.refused ? <Banner color={COLORS.danger} text={saved.refused} /> : null}

        {saved.badges.length ? (
          <View style={{ marginTop: SPACING.base }}>
            <Text style={TYPE.overline}>BADGES EARNED</Text>
            {saved.badges.map(id => BADGES[id] && <ListRow key={id} title={BADGES[id].name} subtitle={BADGES[id].desc} />)}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: SPACING.base + insets.bottom }]}>
        {state === 'failed'
          ? <Button title="Try again" size="lg" onPress={save} />
          : <Button title="Done" size="lg" loading={state === 'saving'} onPress={done} />}
      </View>

      <RankUpModal tier={rankUp} gender={cadet.gender} visible={!!rankUp}
        onDismiss={() => { setRankUp(null); clearPendingRankUp(); onDone(); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.base, paddingBottom: SPACING.xl },
  big: { fontFamily: FONTS.display, fontSize: SIZES.huge, lineHeight: 64, color: COLORS.text },
  clock: { fontFamily: FONTS.display, fontSize: 112, lineHeight: 136, color: COLORS.primary, fontVariant: ['tabular-nums'] },
  lead: { fontFamily: FONTS.body, fontSize: SIZES.base, lineHeight: 23, color: COLORS.textMuted },
  late: { ...TYPE.body, color: COLORS.textDim, marginTop: SPACING.md },
  note: { ...TYPE.body, marginBottom: SPACING.md },
  footer: { paddingHorizontal: SPACING.base, paddingTop: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.border },
});
