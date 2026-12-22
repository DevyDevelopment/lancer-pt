// Admin > Calendar events: choose a PDF, check what the app found, publish.
import React, { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Banner, Button, Header } from '../components/ui';
import { COLORS, FONTS, HIT, RADIUS, SIZES, SPACING, TYPE } from '../constants/theme';
import { CATEGORY_LABELS } from '../data/calendarEvents';
import { getEventsBetween, publishCalendarImport } from '../firebase/firestoreService';
import { pickPdf } from './pickPdf';
import { readCalendar } from './readCalendar';
import { changesFrom, compareEvents, isEdited, rowProblem } from './compare';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const CATEGORIES = Object.entries(CATEGORY_LABELS);

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const short = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function CalendarImport({ onPublished }) {
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(null); // { name, note, rows }

  async function choose() {
    let file;
    try { file = await pickPdf(); } catch (e) { Alert.alert('Could not open that file', e.message); return; }
    if (!file) return;
    setBusy(true);
    // Show the spinner first, and let the iPhone's file picker finish closing:
    // iOS drops a screen that opens while another one is still closing.
    await wait(500);
    try {
      const { events, problem, note } = readCalendar(file);
      if (problem) { Alert.alert('No events read', problem); return; }
      const dates = events.flatMap(e => [e.date, e.endDate || e.date]).sort();
      const existing = await getEventsBetween(dates[0], dates[dates.length - 1]);
      setReview({ name: file.name, note, rows: compareEvents(events, existing, localToday()) });
    } catch (e) {
      Alert.alert('Could not check the calendar', e.code === 'unavailable' ? 'You need a connection to compare this PDF with the calendar. Try again when you\'re online.' : e.message);
    } finally {
      setBusy(false);
    }
  }

  async function done(message) {
    setReview(null);
    onPublished?.();
    await wait(500);
    Alert.alert('Calendar updated', message);
  }

  return (
    <View style={styles.block}>
      <Text style={styles.heading} accessibilityRole="header">Update from a PDF</Text>
      <Text style={styles.body}>Choose the battalion calendar. You check the events before anyone else sees them.</Text>
      <Button title={busy ? 'Reading' : 'Choose PDF'} icon="document-text-outline" onPress={choose} loading={busy} />
      {review ? (
        <Modal visible animationType="slide" onRequestClose={() => setReview(null)}>
          <Review {...review} onClose={() => setReview(null)} onDone={done} />
        </Modal>
      ) : null}
    </View>
  );
}

function Review({ name, note, rows: first, onClose, onDone }) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState(first);
  const [open, setOpen] = useState(null);
  const [saving, setSaving] = useState(false);

  const change = (key, patch) => setRows(all => all.map(r => (r.key === key ? { ...r, ...patch } : r)));
  const { save, remove } = useMemo(() => changesFrom(rows), [rows]);
  const wrong = rows.filter(r => r.on && r.status !== 'gone' && rowProblem(r));
  const count = status => rows.filter(r => r.status === status).length;
  const total = save.length + remove.length;

  // Month headings stay put while a date is being typed, so rows don't jump around.
  const groups = useMemo(() => {
    const out = [];
    for (const r of first) {
      const [y, m] = r.date.split('-');
      const label = `${MONTHS[m - 1]} ${y}`;
      if (out[out.length - 1]?.label !== label) out.push({ label, keys: [] });
      out[out.length - 1].keys.push(r.key);
    }
    return out;
  }, [first]);
  const byKey = new Map(rows.map(r => [r.key, r]));

  function close() {
    if (saving) return;
    if (!total) { onClose(); return; }
    Alert.alert('Leave without publishing?', 'The calendar stays as it was.', [
      { text: 'Keep checking', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: onClose },
    ]);
  }

  async function publish() {
    if (wrong.length) {
      setOpen(wrong[0].key);
      Alert.alert('Check one event', `${wrong[0].title || 'Untitled event'}: ${rowProblem(wrong[0])}`);
      return;
    }
    setSaving(true);
    try {
      await publishCalendarImport({ save, remove });
      onDone(`Everyone sees the changes now: ${[save.length && `${plural(save.length, 'event')} added or changed`, remove.length && `${remove.length} removed`].filter(Boolean).join(', ')}.`);
    } catch (e) {
      setSaving(false);
      Alert.alert('Not published', e.code === 'permission-denied' ? 'Only admins can change the calendar.' : e.message);
    }
  }

  const summary = [
    count('new') && `${count('new')} new`, count('changed') && `${count('changed')} changed`,
    count('same') && `${count('same')} already there`, count('gone') && `${count('gone')} to remove`,
  ].filter(Boolean).join(' · ');

  return (
    <KeyboardAvoidingView style={[styles.screen, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Check the events" subtitle={name} onBack={close} />
      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        <Text style={styles.summary}>{summary}</Text>
        <Text style={styles.body}>Tap an event to fix it. Untick anything you don't want to publish.</Text>
        {note ? <Banner text={note} color={COLORS.warning} /> : null}
        {groups.map(g => (
          <View key={g.label}>
            <Text style={styles.month} accessibilityRole="header">{g.label}</Text>
            {g.keys.map(k => (
              <Row key={k} row={byKey.get(k)} open={open === k} onOpen={() => setOpen(open === k ? null : k)} onChange={patch => change(k, patch)} />
            ))}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: SPACING.md + insets.bottom }]}>
        <Button title={total ? `Publish ${plural(total, 'change')}` : 'Nothing to change'} onPress={publish} disabled={!total} loading={saving} size="lg" />
      </View>
    </KeyboardAvoidingView>
  );
}

function statusText(row) {
  if (row.status === 'gone') return row.on ? 'Not in this PDF. Will be removed.' : 'Not in this PDF. Staying on the calendar.';
  if (!row.on) return row.status === 'new' ? 'Won\'t be added' : 'Won\'t be changed';
  const problem = rowProblem(row);
  if (problem) return problem;
  if (row.status === 'changed' && row.date !== row.from.date) return `Moved from ${short(row.from.date)}`;
  if (row.status === 'changed') return 'Last day changed';
  if (row.status === 'same') return isEdited(row) ? 'Edited' : 'Already on the calendar';
  return row.check || 'New';
}

function Row({ row, open, onOpen, onChange }) {
  const gone = row.status === 'gone';
  const quiet = !row.on || (row.status === 'same' && !isEdited(row));
  const alert = row.on && (gone || !!rowProblem(row));
  const [, , day] = row.date.split('-');
  return (
    <View style={styles.row}>
      <View style={styles.rowTop}>
        <TouchableOpacity
          style={styles.tick} onPress={() => onChange({ on: !row.on })}
          accessibilityRole="checkbox" accessibilityState={{ checked: row.on }} accessibilityLabel={`${gone ? 'Remove' : 'Publish'} ${row.title}`}
        >
          <Ionicons name={row.on ? (gone ? 'trash' : 'checkbox') : 'square-outline'} size={22} color={!row.on ? COLORS.textDim : gone ? COLORS.danger : quiet ? COLORS.textDim : COLORS.primary} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.rowMain} onPress={gone ? undefined : onOpen} disabled={gone} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <Text style={[styles.day, quiet && { color: COLORS.textDim }]}>{Number(day) || '?'}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, quiet && { color: COLORS.textDim }, gone && row.on && styles.struck]}>{row.title || 'Untitled event'}</Text>
            <Text style={styles.caption}>
              {short(row.date)}{row.endDate ? ` to ${short(row.endDate)}` : ''} · {CATEGORY_LABELS[row.category] || row.category}
            </Text>
            <Text style={[styles.caption, { color: alert ? COLORS.danger : row.on && row.check && row.status === 'new' ? COLORS.warning : row.on && !quiet ? COLORS.primary : COLORS.textDim }]}>{statusText(row)}</Text>
          </View>
          {gone ? null : <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.textDim} />}
        </TouchableOpacity>
      </View>
      {open ? (
        <View style={styles.editor}>
          <Field label="Title" value={row.title} onChangeText={title => onChange({ title })} />
          <View style={{ flexDirection: 'row', gap: SPACING.md }}>
            <Field label="Date" value={row.date} onChangeText={date => onChange({ date })} placeholder="2026-04-15" keyboardType="numbers-and-punctuation" style={{ flex: 1 }} />
            <Field label="Last day (if longer)" value={row.endDate} onChangeText={endDate => onChange({ endDate })} placeholder="Same day" keyboardType="numbers-and-punctuation" style={{ flex: 1 }} />
          </View>
          <Text style={styles.label}>Type</Text>
          <View style={styles.chips}>
            {CATEGORIES.map(([value, label]) => {
              const on = row.category === value;
              return (
                <TouchableOpacity key={value} style={[styles.chip, on && styles.chipOn]} onPress={() => onChange({ category: value })} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Text style={[styles.chipText, on && { color: COLORS.onPrimary }]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Field({ label, style, ...props }) {
  return (
    <View style={style}>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} placeholderTextColor={COLORS.textDim} autoCorrect={false} accessibilityLabel={label} {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginBottom: SPACING.xl, gap: SPACING.sm },
  heading: { ...TYPE.heading },
  body: { ...TYPE.body, marginBottom: SPACING.sm },

  screen: { flex: 1, backgroundColor: COLORS.background },
  list: { paddingHorizontal: SPACING.base, paddingBottom: SPACING.xl },
  summary: { fontFamily: FONTS.display, fontSize: SIZES.lg, color: COLORS.primary, marginBottom: SPACING.xs },
  month: { ...TYPE.heading, marginTop: SPACING.lg, marginBottom: SPACING.xs },

  row: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
  rowTop: { flexDirection: 'row', alignItems: 'center' },
  tick: { width: HIT, minHeight: HIT, alignItems: 'flex-start', justifyContent: 'center' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.md },
  day: { fontFamily: FONTS.display, fontSize: SIZES.xl, color: COLORS.text, width: 30, textAlign: 'center' },
  title: { fontFamily: FONTS.body, fontSize: SIZES.md, fontWeight: '600', color: COLORS.text },
  struck: { textDecorationLine: 'line-through', color: COLORS.textDim },
  caption: { ...TYPE.caption, marginTop: 2 },

  editor: { paddingBottom: SPACING.base, gap: SPACING.md },
  label: { ...TYPE.caption, marginBottom: SPACING.xs },
  input: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md,
    minHeight: HIT, paddingHorizontal: SPACING.md, color: COLORS.text, fontFamily: FONTS.body, fontSize: SIZES.base,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: SPACING.md, borderRadius: RADIUS.round, borderWidth: 1, borderColor: COLORS.border },
  chipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontFamily: FONTS.body, fontSize: SIZES.sm, color: COLORS.text },

  footer: { paddingHorizontal: SPACING.base, paddingTop: SPACING.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border, backgroundColor: COLORS.background },
});
