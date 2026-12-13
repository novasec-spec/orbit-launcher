import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { AppGlyph } from '../components/AppIcon';
import { Button, Field, Sheet } from '../components/ui';
import { searchApps } from '../lib/search';
import type { Palette } from '../lib/theme';
import { useStore } from '../state/store';

export type PickerRequest = {
  title: string;
  multi: boolean;
  initial?: string[];
  /** Include hidden apps (for the hidden list in settings). */
  includeHidden?: boolean;
  confirmLabel?: string;
  onDone: (keys: string[]) => void;
};

export function AppPicker({ req, onClose, p }: { req: PickerRequest | null; onClose: () => void; p: Palette }) {
  const { apps, labelOf, state } = useStore();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);

  useEffect(() => {
    setQ('');
    setSel(req?.initial ?? []);
  }, [req]);

  const pool = useMemo(() => (req?.includeHidden ? apps : apps.filter((a) => !state.hidden.includes(a.key))), [apps, req, state.hidden]);
  const data = useMemo(() => (q.trim() ? searchApps(q, pool, labelOf, state.usage, 50) : [...pool].sort((a, b) => labelOf(a).localeCompare(labelOf(b)))), [q, pool, labelOf, state.usage]);

  if (!req) return null;
  const pick = (key: string) => {
    if (!req.multi) {
      req.onDone([key]);
      onClose();
      return;
    }
    setSel((s) => (s.includes(key) ? s.filter((k) => k !== key) : [...s, key]));
  };

  return (
    <Sheet visible onClose={onClose} p={p} title={req.title} scroll={false} full>
      <Field p={p} value={q} onChangeText={setQ} placeholder="Search apps" />
      <FlatList
        data={data}
        keyExtractor={(a) => a.key}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        renderItem={({ item }) => {
          const on = sel.includes(item.key);
          return (
            <Pressable onPress={() => pick(item.key)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 }}>
              <AppGlyph liquid={p.liquid} app={item} size={38} />
              <Text style={{ color: p.text, fontSize: 16, flex: 1 }} numberOfLines={1}>
                {labelOf(item)}
              </Text>
              {req.multi ? <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? p.accent : p.textDim} /> : null}
            </Pressable>
          );
        }}
      />
      {req.multi ? (
        <View style={{ paddingTop: 8 }}>
          <Button
            p={p}
            icon="checkmark"
            title={`${req.confirmLabel ?? 'Done'}${sel.length ? ` (${sel.length})` : ''}`}
            onPress={() => {
              req.onDone(sel);
              onClose();
            }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}
