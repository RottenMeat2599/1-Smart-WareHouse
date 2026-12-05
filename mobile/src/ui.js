import React from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const color = {
  page: '#F3F4EF', white: '#FFFFFF', ink: '#172923', muted: '#4C665B', line: '#DCE4DA',
  forest: '#122D25', softForest: '#1C3C32', mint: '#DFF0D7', green: '#27583C',
  accent: '#D8F485', amber: '#FFF1C9', amberInk: '#634600', red: '#8E2D27', redBg: '#FDE9E4',
};

export const ui = StyleSheet.create({
  body: { color: color.ink, fontSize: 16, lineHeight: 23 },
  muted: { color: color.muted, fontSize: 14, lineHeight: 21 },
  strong: { color: color.ink, fontSize: 17, fontWeight: '700' },
  title: { color: color.ink, fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  section: { color: color.ink, fontSize: 19, fontWeight: '800' },
  eyebrow: { color: color.muted, fontSize: 13, fontWeight: '700', letterSpacing: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  vertical: { gap: 12 },
  flex: { flex: 1 },
  panel: { padding: 16, gap: 12, borderRadius: 17, backgroundColor: color.white, borderWidth: 1, borderColor: color.line },
  input: {
    backgroundColor: color.white, color: color.ink, fontSize: 16, paddingHorizontal: 14, minHeight: 50,
    paddingVertical: 11, borderWidth: 1, borderColor: color.line, borderRadius: 12,
  },
});

export function Button({ label, onPress, variant = 'primary', disabled, busy, style }) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, isPrimary && styles.primary, (disabled || busy || pressed) && styles.dim, style]}
    >
      {busy && <ActivityIndicator size="small" color={isPrimary ? color.white : color.green} />}
      <Text style={[styles.buttonText, isPrimary && styles.primaryText]}>{label}</Text>
    </Pressable>
  );
}

export function Tag({ children, tone = 'green' }) {
  return <Text style={[styles.tag, tone === 'amber' && styles.amberTag, tone === 'gray' && styles.grayTag]}>{children}</Text>;
}

export function Message({ children, error = false }) {
  if (!children) return null;
  return (
    <View style={[styles.message, error && styles.error]} accessibilityLiveRegion="polite">
      <Text style={[ui.muted, error && styles.errorText]}>{children}</Text>
    </View>
  );
}

export function Sheet({ title, onClose, children }) {
  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose ?? (() => {})}>
      <View style={styles.backdrop}>
        <SafeAreaView edges={['top', 'bottom']} style={styles.sheet}>
          <View style={styles.grip} />
          <View style={styles.sheetHeader}>
            <Text accessibilityRole="header" style={[ui.title, ui.flex]}>{title}</Text>
            {onClose && (
              <Pressable accessibilityRole="button" accessibilityLabel="Закрыть" onPress={onClose} style={styles.close}>
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            )}
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={styles.sheetBody}
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export function Route({ from, to }) {
  return (
    <View style={styles.route}>
      {from && <View style={styles.routeCell}><Text style={ui.muted}>Откуда</Text><Text style={ui.strong}>{from}</Text></View>}
      {from && to && <Text style={styles.direction} accessibilityLabel="в">›</Text>}
      {to && <View style={styles.routeCell}><Text style={ui.muted}>Куда</Text><Text style={ui.strong}>{to}</Text></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14, minHeight: 48, borderWidth: 1,
    borderColor: color.line, backgroundColor: color.white, justifyContent: 'center', alignItems: 'center',
    flexDirection: 'row', gap: 9,
  },
  primary: { backgroundColor: color.forest, borderColor: color.forest },
  buttonText: { color: color.ink, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  primaryText: { color: color.white },
  dim: { opacity: 0.55 },
  tag: {
    alignSelf: 'flex-start', borderRadius: 30, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5,
    fontSize: 12, fontWeight: '700', backgroundColor: color.mint, color: color.green,
  },
  amberTag: { backgroundColor: color.amber, color: color.amberInk },
  grayTag: { backgroundColor: color.page, color: color.muted },
  message: { borderRadius: 11, padding: 12, backgroundColor: color.mint },
  error: { backgroundColor: color.redBg },
  errorText: { color: color.red },
  backdrop: { flex: 1, backgroundColor: '#0A201B90', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%', maxWidth: 650, maxHeight: '94%', marginTop: 16, backgroundColor: color.page,
    borderTopLeftRadius: 26, borderTopRightRadius: 26,
  },
  grip: { backgroundColor: '#BDCDBF', width: 40, height: 4, borderRadius: 4, alignSelf: 'center', marginTop: 12 },
  sheetHeader: { ...ui.between, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  sheetBody: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20, gap: 14 },
  close: {
    backgroundColor: color.white, minWidth: 44, minHeight: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center',
  },
  closeText: { color: color.ink, fontSize: 29, lineHeight: 31 },
  route: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  routeCell: { flex: 1, backgroundColor: color.page, borderRadius: 10, padding: 10, gap: 1 },
  direction: { color: color.green, fontSize: 25 },
});
