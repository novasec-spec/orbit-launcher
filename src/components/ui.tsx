import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Palette } from '../lib/theme';
import type { IconName } from '../types';

export function Sheet({
  visible,
  onClose,
  p,
  title,
  children,
  full,
  scroll = true,
}: {
  visible: boolean;
  onClose: () => void;
  p: Palette;
  title?: string;
  children: React.ReactNode;
  full?: boolean;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const Body = scroll ? ScrollView : View;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.backdrop, { backgroundColor: p.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View
          style={[
            styles.sheet,
            { backgroundColor: p.sheet, paddingBottom: insets.bottom + 12, borderColor: p.border },
            p.liquid && { borderTopLeftRadius: 34, borderTopRightRadius: 34, borderWidth: 1, overflow: 'hidden' },
            full && { height: '100%', borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingTop: insets.top + 8 },
          ]}
        >
          {p.liquid ? (
            <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)']} locations={[0, 0.25]} style={StyleSheet.absoluteFill} />
          ) : null}
          {!full && <View style={[styles.grip, { backgroundColor: p.border }]} />}
          {title ? (
            <View style={styles.header}>
              <Text style={[styles.title, { color: p.text }]}>{title}</Text>
              <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
                <Ionicons name="close" size={24} color={p.textDim} />
              </Pressable>
            </View>
          ) : null}
          <Body {...(scroll ? { keyboardShouldPersistTaps: 'handled' as const, contentContainerStyle: { paddingBottom: 12 } } : { style: { flex: 1 } })}>
            {children}
          </Body>
        </View>
      </View>
    </Modal>
  );
}

export function Row({
  p,
  icon,
  title,
  subtitle,
  onPress,
  right,
  danger,
  style,
}: {
  p: Palette;
  icon?: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  danger?: boolean;
  style?: ViewStyle;
}) {
  const color = danger ? p.danger : p.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }, style]}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      {icon ? <Ionicons name={icon} size={22} color={danger ? p.danger : p.accent} style={{ width: 30 }} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.rowSub, { color: p.textDim }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

export function SwitchRow({ p, icon, title, subtitle, value, onChange }: { p: Palette; icon?: IconName; title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row
      p={p}
      icon={icon}
      title={title}
      subtitle={subtitle}
      onPress={() => onChange(!value)}
      right={<Switch value={value} onValueChange={onChange} trackColor={{ true: p.accent, false: p.border }} thumbColor="#fff" />}
    />
  );
}

export function Stepper({ p, icon, title, value, min, max, step = 1, format, onChange }: { p: Palette; icon?: IconName; title: string; value: number; min: number; max: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
  return (
    <Row
      p={p}
      icon={icon}
      title={title}
      right={
        <View style={styles.stepper}>
          <Pressable onPress={() => onChange(clamp(value - step))} hitSlop={8} accessibilityLabel={`Decrease ${title}`}>
            <Ionicons name="remove-circle-outline" size={26} color={p.accent} />
          </Pressable>
          <Text style={[styles.stepValue, { color: p.text }]}>{format ? format(value) : value}</Text>
          <Pressable onPress={() => onChange(clamp(value + step))} hitSlop={8} accessibilityLabel={`Increase ${title}`}>
            <Ionicons name="add-circle-outline" size={26} color={p.accent} />
          </Pressable>
        </View>
      }
    />
  );
}

export function Chips<T extends string>({ p, options, value, onChange }: { p: Palette; options: Array<{ value: T; label: string; icon?: IconName }>; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.chip, { borderColor: on ? p.accent : p.border, backgroundColor: on ? p.accent + '22' : 'transparent' }]}
          >
            {o.icon ? <Ionicons name={o.icon} size={16} color={on ? p.accent : p.textDim} /> : null}
            <Text style={{ color: on ? p.accent : p.text, fontSize: 14 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SectionTitle({ p, children }: { p: Palette; children: string }) {
  return <Text style={[styles.section, { color: p.accent }]}>{children.toUpperCase()}</Text>;
}

export function Field({ p, value, onChangeText, placeholder, onSubmit, autoFocus }: { p: Palette; value: string; onChangeText: (t: string) => void; placeholder?: string; onSubmit?: () => void; autoFocus?: boolean }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={p.textDim}
      onSubmitEditing={onSubmit}
      autoFocus={autoFocus}
      style={[styles.field, { color: p.text, borderColor: p.border, backgroundColor: p.dark ? '#ffffff0d' : '#0000000a' }]}
    />
  );
}

export function Button({ p, title, icon, onPress, kind = 'primary' }: { p: Palette; title: string; icon?: IconName; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger' }) {
  const bg = kind === 'primary' ? p.accent : 'transparent';
  const fg = kind === 'primary' ? '#0B1020' : kind === 'danger' ? p.danger : p.text;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, borderColor: kind === 'primary' ? bg : p.border, opacity: pressed ? 0.7 : 1 }]}
    >
      {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '600', fontSize: 15 }}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 8, borderWidth: StyleSheet.hairlineWidth },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  title: { fontSize: 20, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 10 },
  rowTitle: { fontSize: 16 },
  rowSub: { fontSize: 13, marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepValue: { minWidth: 44, textAlign: 'center', fontSize: 16, fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  section: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginTop: 18, marginBottom: 2 },
  field: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, marginVertical: 6 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, marginVertical: 4 },
});
