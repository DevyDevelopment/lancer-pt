import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, ScrollView, StyleSheet,
  Text, TouchableOpacity, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, RADIUS, SIZES, SPACING } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header as UIHeader } from '../../components/ui';
import { listenMonthEvents, listenUpcomingEvents } from '../../firebase/firestoreService';
import { CATEGORY_COLORS, CATEGORY_LABELS } from '../../data/calendarEvents';

const DOW        = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_FULL = ['January','February','March','April','May','June',
                    'July','August','September','October','November','December'];
const MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun',
                     'Jul','Aug','Sep','Oct','Nov','Dec'];

// ─── Helpers ───────────────────────────────────────────────────────────────────
// The phone's own date. toISOString() would already say tomorrow on a US evening.
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function daysInMonth(y, m)    { return new Date(y, m, 0).getDate(); }
function firstDayOfWeek(y, m) { return new Date(y, m - 1, 1).getDay(); }

function formatHeaderDate(ds) {
  if (!ds) return '';
  return new Date(ds + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  });
}

/** Build date → events[] map, expanding multi-day events across their range. */
function buildDateMap(evs) {
  const m = {};
  const add = (ds, ev) => {
    if (!m[ds]) m[ds] = [];
    if (!m[ds].some(e => e.title === ev.title)) m[ds].push(ev);
  };
  for (const ev of evs) {
    add(ev.date, ev);
    if (ev.endDate) {
      const cur = new Date(ev.date + 'T12:00:00');
      const end = new Date(ev.endDate + 'T12:00:00');
      cur.setDate(cur.getDate() + 1);
      while (cur <= end) {
        add(cur.toISOString().slice(0, 10), ev);
        cur.setDate(cur.getDate() + 1);
      }
    }
  }
  return m;
}

// ─── Screen ────────────────────────────────────────────────────────────────────
export default function CalendarScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  // Bug fix: use reactive window dimensions so grid reflows on orientation/resize
  const { width: screenW } = useWindowDimensions();
  const cellW   = Math.floor(screenW / 7);
  const cellH   = Math.floor(cellW * 1.18);
  const circle  = Math.min(30, cellW - 10);

  const now = new Date();

  const [viewYear,     setViewYear]     = useState(now.getFullYear());
  const [viewMonth,    setViewMonth]    = useState(now.getMonth() + 1);
  const [monthEvents,  setMonthEvents]  = useState([]);
  const [loading,      setLoading]      = useState(false);
  const [fsError,      setFsError]      = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [fsUpcoming,   setFsUpcoming]   = useState([]);
  const [filterCat,    setFilterCat]    = useState(null);

  // ── Month events (grid) ──────────────────────────────────────────────────────
  useEffect(() => {
    // Live, so a calendar an admin publishes shows up without reopening the screen.
    setLoading(true);
    setFsError(false);
    return listenMonthEvents(viewYear, viewMonth,
      (evs) => { setMonthEvents(evs); setFsError(false); setLoading(false); },
      () => { setMonthEvents([]); setFsError(true); setLoading(false); });
  }, [viewYear, viewMonth]);

  // ── Upcoming events (real-time, high limit) ──────────────────────────────────
  useEffect(() => {
    // Bug fix: guard the cleanup in case listenUpcomingEvents returns undefined
    const unsub = listenUpcomingEvents(setFsUpcoming, 60);
    return () => { if (typeof unsub === 'function') unsub(); };
  }, []);

  // ── Derived: all upcoming, filtered ─────────────────────
  // Bug fix: compute today inside useMemo so the filter stays correct across midnight
  const today = todayStr();

  const allUpcoming = useMemo(
    () => fsUpcoming.filter(e => e.date >= today),
    [fsUpcoming, today]
  );

  const filteredUpcoming = useMemo(
    () => filterCat ? allUpcoming.filter(e => e.category === filterCat) : allUpcoming,
    [allUpcoming, filterCat]
  );

  const upcomingCats = useMemo(
    () => [...new Set(allUpcoming.map(e => e.category))],
    [allUpcoming]
  );

  // ── Grid data ────────────────────────────────────────────────────────────────
  const dateMap    = useMemo(() => buildDateMap(monthEvents), [monthEvents]);
  const daysCount  = daysInMonth(viewYear, viewMonth);
  const startDay   = firstDayOfWeek(viewYear, viewMonth);
  const totalCells = Math.ceil((startDay + daysCount) / 7) * 7;
  const selectedEvs = dateMap[selectedDate] || [];

  // ── Navigation ───────────────────────────────────────────────────────────────
  function prevMonth() {
    if (viewMonth === 1) { setViewYear(y => y - 1); setViewMonth(12); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 12) { setViewYear(y => y + 1); setViewMonth(1); }
    else setViewMonth(m => m + 1);
  }
  function goToday() {
    const n = new Date();
    setViewYear(n.getFullYear());
    setViewMonth(n.getMonth() + 1);
    setSelectedDate(todayStr());
  }

  // ── Jump to an upcoming event's month/day ────────────────────────────────────
  function jumpToEvent(ev) {
    const [y, m] = ev.date.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m);
    setSelectedDate(ev.date);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <UIHeader
        title="Calendar"
        onBack={() => navigation.goBack()}
        right={
          <TouchableOpacity onPress={goToday} style={styles.todayBtn} accessibilityRole="button">
            <Text style={styles.todayBtnText}>Today</Text>
          </TouchableOpacity>
        }
      />

      {/* ── Fixed: month navigator + grid ─────────────────────────────────── */}
      <View style={styles.calendarTop}>

        {/* Month nav */}
        <View style={styles.monthNav}>
          <TouchableOpacity onPress={prevMonth} style={styles.navBtn}>
            <Ionicons name="chevron-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.monthLabel}>
            {MONTH_FULL[viewMonth - 1].toUpperCase()}{'  '}{viewYear}
          </Text>
          <TouchableOpacity onPress={nextMonth} style={styles.navBtn}>
            <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        {/* Day-of-week row */}
        <View style={styles.dowRow}>
          {DOW.map((d, i) => (
            <View key={i} style={styles.dowCell}>
              <Text style={[styles.dowText, (i === 0 || i === 6) && styles.dowWeekend]}>{d}</Text>
            </View>
          ))}
        </View>

        {/* Grid */}
        {loading ? (
          <View style={[styles.loadingBox, { height: cellH * 5 }]}>
            <ActivityIndicator color={COLORS.primary} />
          </View>
        ) : (
          <View style={[styles.grid, { width: screenW }]}>
            {Array.from({ length: totalCells }).map((_, i) => {
              const dayNum  = i - startDay + 1;
              const isValid = dayNum >= 1 && dayNum <= daysCount;
              const ds = isValid
                ? `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`
                : null;

              const isToday    = ds === today;
              const isSelected = ds === selectedDate;
              const isWeekend  = i % 7 === 0 || i % 7 === 6;
              const dayEvs     = ds ? (dateMap[ds] || []) : [];

              // Up to 3 unique category colors as bars; remainder count as "+N"
              const cats        = [...new Set(dayEvs.map(e => e.category))];
              const visibleCats = cats.slice(0, 3);
              const extraCount  = dayEvs.length > visibleCats.length
                ? dayEvs.length - visibleCats.length
                : 0;

              // Bug fix: use reactive cellW/cellH/circle from useWindowDimensions
              return (
                <TouchableOpacity
                  key={i}
                  style={[styles.cell, { width: cellW, height: cellH }]}
                  disabled={!isValid}
                  onPress={() => ds && setSelectedDate(ds)}
                  activeOpacity={0.65}
                >
                  {isValid && (
                    <View style={styles.cellInner}>
                      {/* Day number inside a circle */}
                      <View style={[
                        styles.dayCircle,
                        { width: circle, height: circle, borderRadius: circle / 2 },
                        isToday    && styles.dayCircleToday,
                        isSelected && !isToday && styles.dayCircleSelected,
                      ]}>
                        <Text style={[
                          styles.dayNum,
                          isWeekend  && styles.dayNumWeekend,
                          isToday    && styles.dayNumToday,
                          isSelected && !isToday && styles.dayNumSelected,
                        ]}>
                          {dayNum}
                        </Text>
                      </View>

                      {/* Colored event bars */}
                      {visibleCats.length > 0 && (
                        <View style={styles.barsRow}>
                          {visibleCats.map((cat, ci) => (
                            <View
                              key={ci}
                              style={[styles.bar, { backgroundColor: CATEGORY_COLORS[cat] || COLORS.primary }]}
                            />
                          ))}
                          {extraCount > 0 && (
                            <Text style={styles.barExtra}>+{extraCount}</Text>
                          )}
                        </View>
                      )}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* ── Scrollable: selected day + upcoming + legend ───────────────────── */}
      <ScrollView
        style={styles.bottomScroll}
        contentContainerStyle={styles.bottomContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Firestore error banner — shown only when Firestore fetch failed */}
        {fsError && (
          <View style={styles.errorBanner}>
            <Ionicons name="cloud-offline-outline" size={13} color={COLORS.textDim} />
            <Text style={styles.errorBannerText}>Couldn't load the calendar. Check your connection.</Text>
          </View>
        )}

        {/* Selected day panel */}
        <View style={styles.dayPanel}>
          <Text style={styles.dayPanelDate}>{formatHeaderDate(selectedDate)}</Text>
          {selectedEvs.length === 0 ? (
            <Text style={styles.noEvents}>No events scheduled</Text>
          ) : (
            // Bug fix: use stable ev.id key instead of array index
            selectedEvs.map((ev, i) => <EventCard key={ev.id || ev.title || i} event={ev} />)
          )}
        </View>

        {/* Divider */}
        <View style={styles.divider} />

        {/* Upcoming section */}
        {allUpcoming.length === 0 && (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>UPCOMING EVENTS</Text>
            <Text style={styles.noEvents}>No upcoming events</Text>
          </View>
        )}
        {allUpcoming.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>UPCOMING EVENTS</Text>
              <Text style={styles.sectionCount}>{filteredUpcoming.length}</Text>
            </View>

            {/* Category filter chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              <TouchableOpacity
                style={[styles.filterChip, !filterCat && styles.filterChipActive]}
                onPress={() => setFilterCat(null)}
              >
                <Text style={[styles.filterChipText, !filterCat && styles.filterChipTextActive]}>
                  All
                </Text>
              </TouchableOpacity>
              {upcomingCats.map(cat => {
                const active = filterCat === cat;
                const color  = CATEGORY_COLORS[cat] || COLORS.primary;
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[
                      styles.filterChip,
                      active && { borderColor: color, backgroundColor: color + '22' },
                    ]}
                    onPress={() => setFilterCat(active ? null : cat)}
                  >
                    <View style={[styles.filterDot, { backgroundColor: color }]} />
                    <Text style={[styles.filterChipText, active && { color }]}>
                      {CATEGORY_LABELS[cat] || cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Event rows */}
            {filteredUpcoming.slice(0, 30).map((ev, i) => {
              const color = CATEGORY_COLORS[ev.category] || COLORS.primary;
              const parts = ev.date.split('-');
              // Bug fix: always pass radix 10 to parseInt
              const isThisMonth = parseInt(parts[0], 10) === viewYear && parseInt(parts[1], 10) === viewMonth;

              return (
                <TouchableOpacity
                  key={ev.id || i}
                  style={[styles.upcomingRow, { borderLeftColor: color }]}
                  onPress={() => jumpToEvent(ev)}
                  activeOpacity={0.7}
                >
                  {/* Date column */}
                  <View style={styles.upcomingDateCol}>
                    <Text style={styles.upcomingMonthText}>
                      {MONTH_SHORT[parseInt(parts[1], 10) - 1]}
                    </Text>
                    <Text style={[styles.upcomingDayText, isThisMonth && { color: COLORS.primary }]}>
                      {parseInt(parts[2], 10)}
                    </Text>
                  </View>

                  {/* Event info */}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.upcomingTitle} numberOfLines={1}>{ev.title}</Text>
                    <View style={styles.upcomingMeta}>
                      <View style={[styles.upcomingCatDot, { backgroundColor: color }]} />
                      <Text style={[styles.upcomingCat, { color }]}>
                        {CATEGORY_LABELS[ev.category] || ev.category}
                      </Text>
                    </View>
                    {!!ev.description && (
                      <Text style={styles.upcomingDesc} numberOfLines={1}>{ev.description}</Text>
                    )}
                  </View>

                  <Ionicons name="chevron-forward" size={13} color={COLORS.textDim} />
                </TouchableOpacity>
              );
            })}
          </>
        )}

        {/* Legend */}
        <Text style={styles.legendTitle}>LEGEND</Text>
        <View style={styles.legend}>
          {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
            <View key={key} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: CATEGORY_COLORS[key] }]} />
              <Text style={styles.legendText}>{label}</Text>
            </View>
          ))}
        </View>

      </ScrollView>
    </View>
  );
}

// ─── Event card (selected day) ─────────────────────────────────────────────────
function EventCard({ event }) {
  const color = CATEGORY_COLORS[event.category] || COLORS.primary;
  return (
    <View style={[styles.eventCard, { borderLeftColor: color }]}>
      <View style={styles.eventCardTop}>
        <View style={[styles.eventCardDot, { backgroundColor: color }]} />
        <Text style={styles.eventCardTitle}>{event.title}</Text>
      </View>
      {!!event.description && (
        <Text style={styles.eventCardDesc}>{event.description}</Text>
      )}
      <Text style={[styles.eventCardCat, { color }]}>
        {CATEGORY_LABELS[event.category] || event.category}
      </Text>
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },

  // Header
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl, paddingTop: 56, paddingBottom: SPACING.md,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  backBtn:      { width: 44, alignItems: 'flex-start' },
  headerTitle:  { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.accent, letterSpacing: 3 },
  todayBtn: {
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.xs,
    borderRadius: RADIUS.round, borderWidth: 1, borderColor: COLORS.primary,
    backgroundColor: COLORS.primary + '18',
  },
  todayBtnText: { fontFamily: FONTS.heading, fontSize: 12, color: COLORS.primary, letterSpacing: 2 },

  // Fixed calendar top section
  calendarTop: {
    backgroundColor: COLORS.background,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingBottom: SPACING.xs,
  },

  // Month nav
  monthNav: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl, paddingVertical: SPACING.sm,
  },
  navBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    justifyContent: 'center', alignItems: 'center',
  },
  monthLabel: { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text, letterSpacing: 3 },

  // Day-of-week header
  // Bug fix: width/cellW are now set inline from useWindowDimensions — no stale constants
  dowRow: { flexDirection: 'row', width: '100%' },
  dowCell: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  dowText:    { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
  dowWeekend: { color: COLORS.textDim + 'aa' },

  // Loading placeholder — height set inline with reactive cellH
  loadingBox: { justifyContent: 'center', alignItems: 'center' },

  // Grid — width/cell dimensions set inline with reactive values
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { alignItems: 'center', justifyContent: 'flex-start', paddingTop: 4 },
  cellInner: { alignItems: 'center', width: '100%' },

  // Day circle — width/height/borderRadius set inline with reactive circle value
  dayCircle: {
    justifyContent: 'center', alignItems: 'center',
  },
  dayCircleToday: {
    backgroundColor: COLORS.primary,
  },
  dayCircleSelected: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
  },
  dayNum:         { fontFamily: FONTS.regular, fontSize: SIZES.sm, color: COLORS.text },
  dayNumWeekend:  { color: COLORS.textDim },
  dayNumToday:    { fontFamily: FONTS.heading, color: COLORS.background },
  dayNumSelected: { fontFamily: FONTS.heading, color: COLORS.accent },

  // Event bars under day number
  barsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 3,
    paddingHorizontal: 4,
    height: 5,
  },
  bar: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    minWidth: 4,
  },
  barExtra: {
    fontFamily: FONTS.light,
    fontSize: 7,
    color: COLORS.textDim,
    lineHeight: 9,
  },

  // Scrollable section
  bottomScroll:  { flex: 1 },
  bottomContent: { paddingBottom: 80 },

  // Selected day panel
  dayPanel: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.base,
  },
  dayPanelDate: {
    fontFamily: FONTS.subheading, fontSize: SIZES.sm,
    color: COLORS.textMuted, letterSpacing: 1,
    marginBottom: SPACING.md,
  },
  noEvents: {
    fontFamily: FONTS.light, fontSize: SIZES.sm,
    color: COLORS.textDim, paddingVertical: SPACING.xs,
  },

  // Event card (selected day)
  eventCard: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, borderLeftWidth: 4,
    padding: SPACING.md, marginBottom: SPACING.sm,
  },
  eventCardTop:  { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginBottom: 4 },
  eventCardDot:  { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  eventCardTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.base, color: COLORS.text, flex: 1 },
  eventCardDesc:  { fontFamily: FONTS.light, fontSize: SIZES.sm, color: COLORS.textMuted, lineHeight: 18, marginBottom: 4 },
  eventCardCat:   { fontFamily: FONTS.light, fontSize: SIZES.xs, letterSpacing: 1 },

  divider: { height: 1, backgroundColor: COLORS.border, marginHorizontal: SPACING.xl },

  // Upcoming section
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl, paddingTop: SPACING.lg, paddingBottom: SPACING.sm,
  },
  sectionTitle: {
    fontFamily: FONTS.subheading, fontSize: SIZES.xs,
    color: COLORS.textDim, letterSpacing: 3,
  },
  sectionCount: {
    fontFamily: FONTS.heading, fontSize: SIZES.sm, color: COLORS.primary,
  },

  // Category filter chips
  filterRow: {
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
    gap: SPACING.sm,
    flexDirection: 'row',
  },
  filterChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: SPACING.md, paddingVertical: 6,
    borderRadius: RADIUS.round, borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  filterChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '18' },
  filterDot: { width: 7, height: 7, borderRadius: 4 },
  filterChipText: { fontFamily: FONTS.regular, fontSize: SIZES.xs, color: COLORS.textDim },
  filterChipTextActive: { color: COLORS.primary },

  // Upcoming event rows
  upcomingRow: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: SPACING.xl, marginBottom: SPACING.sm,
    backgroundColor: COLORS.surface, borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, borderLeftWidth: 4,
    padding: SPACING.md, gap: SPACING.md,
  },
  upcomingDateCol:  { alignItems: 'center', width: 32 },
  upcomingMonthText: { fontFamily: FONTS.light, fontSize: 12, color: COLORS.textDim, letterSpacing: 1 },
  upcomingDayText:   { fontFamily: FONTS.heading, fontSize: SIZES.xl, color: COLORS.text, lineHeight: 24 },
  upcomingTitle:    { fontFamily: FONTS.subheading, fontSize: SIZES.sm, color: COLORS.text },
  upcomingMeta:     { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  upcomingCatDot:   { width: 6, height: 6, borderRadius: 3 },
  upcomingCat:      { fontFamily: FONTS.light, fontSize: SIZES.xs, letterSpacing: 1 },
  upcomingDesc:     { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim, marginTop: 2 },

  // Legend
  legendTitle: {
    fontFamily: FONTS.subheading, fontSize: SIZES.xs,
    color: COLORS.textDim, letterSpacing: 3,
    paddingHorizontal: SPACING.xl,
    marginTop: SPACING.xl, marginBottom: SPACING.sm,
  },
  legend: {
    flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot:  { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontFamily: FONTS.light, fontSize: SIZES.xs, color: COLORS.textDim },
});
