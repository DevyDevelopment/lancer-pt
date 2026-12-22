// Shared UI kit for Lancer PT. Build screens from these instead of ad-hoc styles.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, Animated, Modal, Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, SIZES, SPACING, RADIUS, TYPE, HIT } from '../constants/theme';

// ─── Screen ─────────────────────────────────────────────────────────────────
// Handles safe areas, background, optional header and scrolling.
export function Screen({
  children, scroll = true, title, subtitle, onBack, right, refreshControl,
  contentStyle, padded = true, edges = ['top'], headerAccent, style,
}) {
  const insets = useSafeAreaInsets();
  const top = edges.includes('top') ? insets.top : 0;
  const header = (title || onBack || right) ? (
    <Header title={title} subtitle={subtitle} onBack={onBack} right={right} accent={headerAccent} />
  ) : null;

  return (
    <View style={[styles.screen, { paddingTop: top }, style]}>
      {header}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[padded && styles.screenPad, { paddingBottom: SPACING.xxxl + insets.bottom }, contentStyle]}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, padded && styles.screenPad, contentStyle]}>{children}</View>
      )}
    </View>
  );
}

export function Header({ title, subtitle, onBack, right, accent }) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          style={styles.headerBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={26} color={COLORS.text} />
        </TouchableOpacity>
      ) : null}
      <View style={{ flex: 1 }}>
        {!!title && (
          <Text style={[styles.headerTitle, accent && { color: accent }]} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
        )}
        {!!subtitle && <Text style={styles.headerSub} numberOfLines={1}>{subtitle}</Text>}
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
}

export function IconButton({ icon, onPress, label, color = COLORS.textMuted, size = 22, badge }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.iconBtn}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
    >
      <Ionicons name={icon} size={size} color={color} />
      {badge ? (
        <View style={styles.iconBadge}><Text style={styles.iconBadgeText}>{badge}</Text></View>
      ) : null}
    </TouchableOpacity>
  );
}

// ─── Card ───────────────────────────────────────────────────────────────────
export function Card({ children, onPress, accent, style, padded = true, label }) {
  const content = (
    <View style={[styles.card, padded && { padding: SPACING.lg }, style]}>
      {children}
    </View>
  );
  if (!onPress) return content;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={label}>
      {content}
    </TouchableOpacity>
  );
}

// ─── Section header ─────────────────────────────────────────────────────────
export function SectionHeader({ title, action, onAction, style }) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      {action ? (
        <TouchableOpacity onPress={onAction} hitSlop={10} accessibilityRole="button">
          <Text style={styles.sectionAction}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

// ─── Stat tile ──────────────────────────────────────────────────────────────
export function StatTile({ value, label, color = COLORS.text, icon, style, small }) {
  return (
    <View style={[styles.stat, style]} accessible accessibilityLabel={`${label}: ${value}`}>
      {icon ? <Ionicons name={icon} size={18} color={color} style={{ marginBottom: 2 }} /> : null}
      <Text style={[styles.statValue, small && { fontSize: SIZES.lg }, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// ─── Progress bar ───────────────────────────────────────────────────────────
export function ProgressBar({ value = 0, color = COLORS.primary, height = 8, style }) {
  const pct = Math.max(0, Math.min(1, value || 0));
  return (
    <View
      style={[styles.barTrack, { height, borderRadius: height / 2 }, style]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
    >
      <View style={{ width: `${pct * 100}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

// ─── Segmented control ──────────────────────────────────────────────────────
export function Segmented({ options, value, onChange, color = COLORS.text, style, scrollable }) {
  const items = options.map(o => {
    const active = o.key === value;
    return (
      <TouchableOpacity
        key={o.key}
        onPress={() => onChange(o.key)}
        style={[styles.segItem, scrollable && styles.segItemScroll, active && { backgroundColor: color, borderColor: color }]}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
      >
        <Text style={[styles.segText, active && { color: '#0C0C0B' }]} numberOfLines={scrollable ? undefined : 1}>{o.label}</Text>
      </TouchableOpacity>
    );
  });
  if (scrollable) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ flexGrow: 0 }, style]}>
        <View style={styles.seg}>{items}</View>
      </ScrollView>
    );
  }
  return <View style={[styles.seg, style]}>{items}</View>;
}

// ─── Chip ───────────────────────────────────────────────────────────────────
export function Chip({ label, selected, onPress, color = COLORS.primary, icon }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      style={[styles.chip, selected && { backgroundColor: color + '26', borderColor: color }]}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ selected: !!selected }}
    >
      {icon ? <Ionicons name={icon} size={14} color={selected ? color : COLORS.textDim} /> : null}
      <Text style={[styles.chipText, selected && { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Buttons ────────────────────────────────────────────────────────────────
export function Button({
  title, onPress, variant = 'primary', color = COLORS.primary, icon, loading, disabled, style, size = 'md',
}) {
  const isPrimary = variant === 'primary';
  const isDanger = variant === 'danger';
  const bg = isPrimary ? color : isDanger ? COLORS.danger + '1F' : 'transparent';
  const border = isPrimary ? color : isDanger ? COLORS.danger : variant === 'secondary' ? COLORS.border : 'transparent';
  const fg = isPrimary ? (color === COLORS.onPrimary ? COLORS.text : COLORS.onPrimary) : isDanger ? COLORS.danger : variant === 'ghost' ? color : COLORS.text;
  const big = size === 'lg';
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={[
        styles.btn, big && styles.btnLg,
        { backgroundColor: bg, borderColor: border },
        (disabled) && { opacity: 0.45 },
        style,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Ionicons name={icon} size={big ? 22 : 18} color={fg} /> : null}
          <Text style={[styles.btnText, big && { fontSize: SIZES.xl }, { color: fg }]}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

// ─── List row ───────────────────────────────────────────────────────────────
export function ListRow({ icon, iconColor = COLORS.textMuted, title, subtitle, right, onPress, chevron = !!onPress, style, leading }) {
  const Comp = onPress ? TouchableOpacity : View;
  return (
    <Comp
      onPress={onPress}
      activeOpacity={0.75}
      style={[styles.row, style]}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      {leading}
      {icon ? (
        <Ionicons name={icon} size={20} color={iconColor} style={styles.rowIcon} />
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={styles.rowSub} numberOfLines={2}>{subtitle}</Text>}
      </View>
      {typeof right === 'string' || typeof right === 'number'
        ? <Text style={styles.rowRight}>{right}</Text>
        : right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={COLORS.textFaint} /> : null}
    </Comp>
  );
}

// ─── Empty state ────────────────────────────────────────────────────────────
export function EmptyState({ icon = 'sparkles-outline', title, text, action, onAction }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={36} color={COLORS.textFaint} />
      {!!title && <Text style={styles.emptyTitle}>{title}</Text>}
      {!!text && <Text style={styles.emptyText}>{text}</Text>}
      {action ? <Button title={action} onPress={onAction} variant="secondary" style={{ marginTop: SPACING.base }} /> : null}
    </View>
  );
}

// ─── Banner (inline notice) ─────────────────────────────────────────────────
export function Banner({ icon = 'information-circle-outline', text, color = COLORS.info, onPress }) {
  const Comp = onPress ? TouchableOpacity : View;
  return (
    <Comp onPress={onPress} style={styles.banner}
      accessibilityRole={onPress ? 'button' : undefined}>
      <View style={[styles.bannerMark, { backgroundColor: color }]} />
      <Text style={styles.bannerText}>{text}</Text>
      {onPress ? <Ionicons name="chevron-forward" size={16} color={COLORS.textDim} /> : null}
    </Comp>
  );
}

// ─── Bottom sheet ───────────────────────────────────────────────────────────
export function Sheet({ visible, onClose, title, children }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetOverlay} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: SPACING.xl + insets.bottom }]}>
        <View style={styles.sheetHandle} />
        {!!title && <Text style={styles.sheetTitle}>{title}</Text>}
        {children}
      </View>
    </Modal>
  );
}

// ─── Toasts ─────────────────────────────────────────────────────────────────
const ToastContext = createContext({ show: () => {} });

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);
  const insets = useSafeAreaInsets();

  const show = useCallback((message, type = 'success') => {
    clearTimeout(timer.current);
    setToast({ message, type });
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    timer.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setToast(null));
    }, 2600);
  }, [opacity]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const color = toast?.type === 'error' ? COLORS.danger : toast?.type === 'info' ? COLORS.info : COLORS.success;
  const icon = toast?.type === 'error' ? 'alert-circle' : toast?.type === 'info' ? 'information-circle' : 'checkmark-circle';

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.toast, { top: insets.top + SPACING.sm, opacity, borderColor: color + '88' }]}
          accessibilityLiveRegion="polite"
        >
          <Ionicons name={icon} size={20} color={color} />
          <Text style={styles.toastText}>{toast.message}</Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

// ─── Styles ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  screenPad: { paddingHorizontal: SPACING.base, paddingTop: SPACING.sm },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    paddingHorizontal: SPACING.base, paddingTop: SPACING.sm, paddingBottom: SPACING.md, minHeight: 52,
  },
  headerBack: { width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center', marginLeft: -SPACING.sm },
  headerTitle: { ...TYPE.title },
  headerSub: { ...TYPE.caption, marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },

  iconBtn: { width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' },
  iconBadge: {
    position: 'absolute', top: 6, right: 4, minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: COLORS.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  iconBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },

  card: {
    backgroundColor: COLORS.surface, borderRadius: RADIUS.xl,
    marginBottom: SPACING.md, overflow: 'hidden',
  },

  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: SPACING.lg, marginBottom: SPACING.sm,
  },
  sectionTitle: { ...TYPE.overline },
  sectionAction: { fontFamily: FONTS.body, fontSize: SIZES.sm, color: COLORS.primary, fontWeight: '600' },

  stat: { flex: 1, alignItems: 'center', paddingVertical: SPACING.xs },
  statValue: { fontFamily: FONTS.display, fontSize: SIZES.xxl },
  statLabel: { ...TYPE.caption, marginTop: 2, textAlign: 'center' },

  barTrack: { backgroundColor: COLORS.surfaceRaised, overflow: 'hidden', width: '100%' },

  seg: { flexDirection: 'row', gap: SPACING.sm },
  segItem: { flex: 1, minHeight: 40, borderRadius: RADIUS.round, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACING.sm },
  segItemScroll: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: SPACING.base },
  segText: { fontFamily: FONTS.body, fontSize: SIZES.sm, fontWeight: '700', color: COLORS.text },

  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.round,
    paddingHorizontal: SPACING.md, minHeight: 34, backgroundColor: COLORS.surface,
  },
  chipText: { fontFamily: FONTS.body, fontSize: SIZES.sm, color: COLORS.textMuted, fontWeight: '500' },

  btn: {
    minHeight: 52, borderRadius: RADIUS.round, borderWidth: 1, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: SPACING.sm, paddingHorizontal: SPACING.lg,
  },
  btnLg: { minHeight: 60, borderRadius: RADIUS.round },
  btnText: { fontFamily: FONTS.subheading, fontSize: SIZES.base, letterSpacing: 1.5, textTransform: 'uppercase' },

  row: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md, minHeight: 60,
    paddingVertical: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border,
  },
  rowIcon: { width: 24, textAlign: 'center' },
  rowTitle: { fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text, fontWeight: '600' },
  rowSub: { ...TYPE.caption, marginTop: 2 },
  rowRight: { fontFamily: FONTS.display, fontSize: SIZES.lg, color: COLORS.text },

  empty: { alignItems: 'center', paddingVertical: SPACING.xxl, paddingHorizontal: SPACING.xl, gap: SPACING.sm },
  emptyTitle: { fontFamily: FONTS.subheading, fontSize: SIZES.lg, color: COLORS.text, textAlign: 'center' },
  emptyText: { ...TYPE.body, textAlign: 'center', color: COLORS.textDim },

  banner: {
    flexDirection: 'row', alignItems: 'center', gap: SPACING.md, backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg, paddingVertical: SPACING.md, paddingHorizontal: SPACING.base, marginBottom: SPACING.sm,
  },
  bannerMark: { width: 8, height: 8, borderRadius: 4 },
  bannerText: { flex: 1, fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text, lineHeight: 20 },

  sheetOverlay: { flex: 1, backgroundColor: COLORS.overlay },
  sheet: {
    backgroundColor: COLORS.surface, borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.xl, paddingTop: SPACING.sm,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: COLORS.surfaceRaised, marginBottom: SPACING.md },
  sheetTitle: { ...TYPE.heading, marginBottom: SPACING.md },

  toast: {
    position: 'absolute', left: SPACING.base, right: SPACING.base,
    flexDirection: 'row', alignItems: 'center', gap: SPACING.sm,
    backgroundColor: COLORS.surfaceAlt, borderWidth: 1, borderRadius: RADIUS.lg,
    paddingVertical: SPACING.md, paddingHorizontal: SPACING.base,
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
  toastText: { flex: 1, fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.text, fontWeight: '500' },
});
