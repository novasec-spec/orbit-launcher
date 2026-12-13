import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppGlyph, AppIcon } from '../components/AppIcon';
import { Button, Field, Row, Sheet } from '../components/ui';
import { canUseShortcuts, getShortcuts, hasNative, native, Shortcut, startShortcut } from '../lib/native';
import { ACCENTS, Palette } from '../lib/theme';
import { useStore } from '../state/store';
import type { AppEntry } from '../types';
import type { PickerRequest } from './AppPicker';

/** Long-press menu for an app. */
export function AppSheet({ target, onClose, p, pick }: { target: { app: AppEntry; homeId?: string } | null; onClose: () => void; p: Palette; pick: (r: PickerRequest) => void }) {
  const { state, dispatch, labelOf, mode, authenticate } = useStore();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  useEffect(() => {
    setRenaming(false);
    setName(target ? labelOf(target.app) : '');
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  // 0.4: the app's own shortcuts (new chat, scan, etc.).
  const [shortcuts, setShortcuts] = useState<Shortcut[]>([]);
  useEffect(() => {
    setShortcuts([]);
    if (!target) return;
    let alive = true;
    getShortcuts(target.app.pkg).then((list) => alive && setShortcuts(list));
    return () => {
      alive = false;
    };
  }, [target]);
  if (!target) return null;
  const { app, homeId } = target;
  const key = app.key;
  const onHome = state.home.some((h) => h.type === 'app' && h.ref === key);
  const inDock = mode.dock.includes(key);
  const hidden = state.hidden.includes(key);
  const locked = state.locked.includes(key);
  const mindful = state.mindful.includes(key);
  const budget = state.budgets[key];
  const u = state.usage[key];
  const folders = Object.values(state.folders);
  const done = (fn: () => void) => () => {
    fn();
    onClose();
  };

  const toggleLock = async () => {
    // Removing a lock needs the same unlock as opening the app.
    if (locked && !(await authenticate(`Remove lock from ${labelOf(app)}`))) return;
    dispatch({ type: 'TOGGLE_LIST', list: 'locked', key });
    onClose();
  };

  const chooseBudget = () => {
    Alert.alert(`Daily limit for ${labelOf(app)}`, 'After this many opens in a day, Orbit shows a pause card first.', [
      { text: 'No limit', onPress: () => dispatch({ type: 'SET_BUDGET', key, limit: null }) },
      { text: '3 a day', onPress: () => dispatch({ type: 'SET_BUDGET', key, limit: 3 }) },
      { text: '10 a day', onPress: () => dispatch({ type: 'SET_BUDGET', key, limit: 10 }) },
    ]);
  };

  const addToFolder = () => {
    const options = [
      ...folders.slice(0, 4).map((f) => ({
        text: f.name,
        onPress: () => {
          dispatch({ type: 'UPDATE_FOLDER', folder: { ...f, apps: f.apps.includes(key) ? f.apps : [...f.apps, key] } });
          if (homeId) dispatch({ type: 'REMOVE_HOME', id: homeId });
        },
      })),
      {
        text: 'New folder',
        onPress: () =>
          pick({
            title: 'Pick apps for the new folder',
            multi: true,
            initial: [key],
            confirmLabel: 'Create folder',
            onDone: (keys) => keys.length && dispatch({ type: 'CREATE_FOLDER', name: 'Folder', apps: keys, color: ACCENTS[Object.keys(state.folders).length % ACCENTS.length] }),
          }),
      },
    ];
    Alert.alert('Add to folder', undefined, options);
    onClose();
  };

  return (
    <Sheet visible onClose={onClose} p={p}>
      <View style={styles.head}>
        <AppGlyph liquid={p.liquid} app={app} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: p.text }]}>{labelOf(app)}</Text>
          <Text style={{ color: p.textDim, fontSize: 12 }} numberOfLines={1}>
            {app.pkg}
          </Text>
          <Text style={{ color: p.textDim, fontSize: 12 }}>
            {u ? `Opened ${u.count} times, ${u.day === new Date().toISOString().slice(0, 10) ? u.today : 0} today` : 'Not opened from Orbit yet'}
            {budget ? `, limit ${budget} a day` : ''}
          </Text>
        </View>
      </View>
      {renaming ? (
        <View>
          <Field p={p} value={name} onChangeText={setName} placeholder={app.label} autoFocus onSubmit={done(() => dispatch({ type: 'RENAME', key, name }))} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button p={p} kind="ghost" title="Reset name" onPress={done(() => dispatch({ type: 'RENAME', key, name: null }))} /></View>
            <View style={{ flex: 1 }}><Button p={p} title="Save" onPress={done(() => dispatch({ type: 'RENAME', key, name }))} /></View>
          </View>
        </View>
      ) : (
        <>
          {shortcuts.length ? (
            <View style={[styles.shortcuts, { borderColor: p.border }]}>
              {shortcuts.map((sc) => (
                <Pressable key={sc.id} onPress={done(() => startShortcut(app.pkg, sc.id))} style={({ pressed }) => [styles.shortcut, { opacity: pressed ? 0.6 : 1 }]} accessibilityRole="button" accessibilityLabel={sc.longLabel || sc.label}>
                  {sc.icon ? <Image source={{ uri: sc.icon }} style={styles.shortcutIcon} /> : <Ionicons name="flash-outline" size={20} color={p.accent} style={{ width: 26, textAlign: 'center' }} />}
                  <Text style={{ color: p.text, fontSize: 15, flex: 1 }} numberOfLines={1}>
                    {sc.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : hasNative && !canUseShortcuts() ? (
            <Text style={{ color: p.textDim, fontSize: 12, marginBottom: 6 }}>Set Orbit as your default home app to see this app's shortcuts here.</Text>
          ) : null}
          {onHome && homeId ? (
            <>
              <Row p={p} icon="remove-circle-outline" title="Remove from home" onPress={done(() => dispatch({ type: 'REMOVE_HOME', id: homeId }))} />
              {!state.settings.lockLayout ? (
                <View style={{ flexDirection: 'row' }}>
                  <Row style={{ flex: 1 }} p={p} icon="arrow-back-outline" title="Move back" onPress={() => dispatch({ type: 'MOVE_HOME', id: homeId, delta: -1 })} />
                  <Row style={{ flex: 1 }} p={p} icon="arrow-forward-outline" title="Move forward" onPress={() => dispatch({ type: 'MOVE_HOME', id: homeId, delta: 1 })} />
                </View>
              ) : null}
            </>
          ) : !onHome ? (
            <Row p={p} icon="add-circle-outline" title="Add to home screen" onPress={done(() => dispatch({ type: 'ADD_HOME', key }))} />
          ) : null}
          <Row p={p} icon={inDock ? 'albums-outline' : 'albums'} title={inDock ? `Remove from ${mode.name} dock` : `Add to ${mode.name} dock`} subtitle={!inDock && mode.dock.length >= 6 ? 'Dock is full (6 apps)' : undefined} onPress={done(() => dispatch({ type: inDock ? 'DOCK_REMOVE' : 'DOCK_ADD', key }))} />
          <Row p={p} icon="folder-open-outline" title="Add to folder" onPress={addToFolder} />
          <Row p={p} icon="pencil-outline" title="Rename" onPress={() => setRenaming(true)} />
          <Row p={p} icon={locked ? 'lock-open-outline' : 'lock-closed-outline'} title={locked ? 'Remove lock' : 'Lock with fingerprint'} subtitle="Only applies when opened from Orbit" onPress={toggleLock} />
          <Row p={p} icon="leaf-outline" title={mindful ? 'Turn off mindful launch' : 'Mindful launch'} subtitle="Shows a short pause before it opens" onPress={done(() => dispatch({ type: 'TOGGLE_LIST', list: 'mindful', key }))} />
          <Row p={p} icon="speedometer-outline" title="Daily limit" subtitle={budget ? `${budget} opens a day` : 'No limit'} onPress={chooseBudget} />
          <Row p={p} icon={hidden ? 'eye-outline' : 'eye-off-outline'} title={hidden ? 'Unhide' : 'Hide app'} subtitle={hidden ? undefined : 'Find it later by typing your private phrase in search'} onPress={done(() => dispatch({ type: 'TOGGLE_LIST', list: 'hidden', key }))} />
          <Row p={p} icon="information-circle-outline" title="App info" onPress={done(() => native.appInfo(app.pkg))} />
          {!app.system ? <Row p={p} icon="trash-outline" title="Uninstall" danger onPress={done(() => native.uninstall(app.pkg))} /> : null}
        </>
      )}
    </Sheet>
  );
}

/** Folder contents, rename, recolour and delete. */
export function FolderSheet({ id, onClose, p, onAppLongPress, pick }: { id: string | null; onClose: () => void; p: Palette; onAppLongPress: (a: AppEntry) => void; pick: (r: PickerRequest) => void }) {
  const { state, dispatch, appMap, labelOf, launch, isVisible } = useStore();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const folder = id ? state.folders[id] : null;
  useEffect(() => {
    setEditing(false);
    setName(folder?.name ?? '');
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!folder) return null;
  const apps = folder.apps.map((k) => appMap.get(k)).filter((a): a is AppEntry => !!a && isVisible(a.key));

  return (
    <Sheet visible onClose={onClose} p={p} title={folder.name}>
      <View style={styles.folderGrid}>
        {apps.map((a) => (
          <AppIcon liquid={p.liquid} key={a.key} app={a} label={labelOf(a)} size={52} width={78} showLabel labelColor={p.text} locked={state.locked.includes(a.key)} onPress={() => { onClose(); launch(a); }} onLongPress={() => { onClose(); onAppLongPress(a); }} />
        ))}
      </View>
      {editing ? (
        <View>
          <Field p={p} value={name} onChangeText={setName} placeholder="Folder name" autoFocus />
          <View style={styles.colors}>
            {ACCENTS.map((c) => (
              <Pressable key={c} onPress={() => dispatch({ type: 'UPDATE_FOLDER', folder: { ...folder, color: c } })} style={[styles.swatch, { backgroundColor: c, borderWidth: folder.color === c ? 3 : 0, borderColor: p.text }]} accessibilityLabel={`Colour ${c}`} />
            ))}
          </View>
          <Button p={p} title="Save" onPress={() => { dispatch({ type: 'UPDATE_FOLDER', folder: { ...folder, name: name.trim() || folder.name } }); setEditing(false); }} />
        </View>
      ) : (
        <>
          <Row p={p} icon="pencil-outline" title="Rename and colour" onPress={() => setEditing(true)} />
          <Row
            p={p}
            icon="apps-outline"
            title="Choose apps"
            onPress={() =>
              pick({ title: `Apps in ${folder.name}`, multi: true, initial: folder.apps, onDone: (keys) => dispatch({ type: 'UPDATE_FOLDER', folder: { ...folder, apps: keys } }) })
            }
          />
          <Row
            p={p}
            icon="trash-outline"
            danger
            title="Delete folder"
            subtitle="Its apps go back on the home screen"
            onPress={() =>
              Alert.alert('Delete folder?', `The apps in ${folder.name} go back on the home screen.`, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'DELETE_FOLDER', id: folder.id }); onClose(); } },
              ])
            }
          />
        </>
      )}
    </Sheet>
  );
}

/** Pause card for mindful apps and daily limits. */
export function MindfulCard({ p }: { p: Palette }) {
  const { mindfulPending, clearMindful, launch, labelOf, state } = useStore();
  const total = state.settings.mindfulSeconds;
  const [left, setLeft] = useState(total);
  useEffect(() => {
    if (!mindfulPending) return;
    setLeft(total);
    const t = setInterval(() => setLeft((x) => (x > 0 ? x - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [mindfulPending, total]);
  if (!mindfulPending) return null;
  const a = mindfulPending;
  const u = state.usage[a.key];
  const today = u && u.day === new Date().toISOString().slice(0, 10) ? u.today : 0;
  const budget = state.budgets[a.key];
  const over = budget && today >= budget;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={clearMindful} statusBarTranslucent>
      <View style={[styles.center, { backgroundColor: 'rgba(0,0,0,0.7)' }]}>
        <View style={[styles.mindful, { backgroundColor: p.sheet, borderColor: p.border }]}>
          <Ionicons name="leaf-outline" size={34} color={p.accent} />
          <Text style={[styles.mTitle, { color: p.text }]}>Take a breath</Text>
          <AppGlyph liquid={p.liquid} app={a} size={56} />
          <Text style={{ color: p.text, fontSize: 16, textAlign: 'center' }}>
            {over ? `You have opened ${labelOf(a)} ${today} times today, your limit is ${budget}.` : `You have opened ${labelOf(a)} ${today} ${today === 1 ? 'time' : 'times'} today.`}
          </Text>
          <Text style={{ color: p.textDim, textAlign: 'center' }}>Is this what you want to do right now?</Text>
          <View style={{ alignSelf: 'stretch', gap: 4, marginTop: 8 }}>
            <Button p={p} title="Not now" icon="close" onPress={clearMindful} />
            <Button
              p={p}
              kind="ghost"
              title={left > 0 ? `Open anyway in ${left}` : 'Open anyway'}
              onPress={() => {
                if (left > 0) return;
                clearMindful();
                launch(a, { skipMindful: true });
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Quick capture notes. */
export function NotesSheet({ visible, onClose, p }: { visible: boolean; onClose: () => void; p: Palette }) {
  const { state, dispatch } = useStore();
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim()) return;
    dispatch({ type: 'ADD_NOTE', text, at: Date.now() });
    setText('');
  };
  return (
    <Sheet visible={visible} onClose={onClose} p={p} title="Quick notes">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field p={p} value={text} onChangeText={setText} placeholder="Write a thought and press enter" onSubmit={add} autoFocus={visible && state.notes.length === 0} />
        </View>
        <Pressable onPress={add} hitSlop={8} accessibilityLabel="Add note">
          <Ionicons name="add-circle" size={36} color={p.accent} />
        </Pressable>
      </View>
      {state.notes.length === 0 ? <Text style={{ color: p.textDim, marginTop: 10 }}>Notes you save here, or by typing "note ..." in search, show up on your home screen.</Text> : null}
      {state.notes.map((n) => (
        <Row
          key={n.id}
          p={p}
          icon={n.done ? 'checkmark-circle' : 'ellipse-outline'}
          title={n.text}
          subtitle={new Date(n.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
          onPress={() => dispatch({ type: 'TOGGLE_NOTE', id: n.id })}
          right={
            <Pressable onPress={() => dispatch({ type: 'DELETE_NOTE', id: n.id })} hitSlop={10} accessibilityLabel="Delete note">
              <Ionicons name="trash-outline" size={20} color={p.textDim} />
            </Pressable>
          }
        />
      ))}
    </Sheet>
  );
}

/** Mode switcher plus focus session. */
export function ModesSheet({ visible, onClose, p, openSettings }: { visible: boolean; onClose: () => void; p: Palette; openSettings: () => void }) {
  const { state, dispatch } = useStore();
  return (
    <Sheet visible={visible} onClose={onClose} p={p} title="Modes">
      {state.modes.map((m) => (
        <Row
          key={m.id}
          p={p}
          icon={m.icon}
          title={m.name}
          subtitle={[m.blockCategories.length ? `Hides ${m.blockCategories.join(', ')}` : 'Shows everything', m.allow ? `${m.allow.length} allowed apps` : null, m.startHour != null && state.settings.autoModes ? `Auto ${m.startHour}:00 to ${m.endHour}:00` : null].filter(Boolean).join(' · ')}
          onPress={() => {
            dispatch({ type: 'SET_MODE', id: m.id });
            onClose();
          }}
          right={state.activeMode === m.id ? <Ionicons name="radio-button-on" size={22} color={m.accent} /> : <Ionicons name="radio-button-off" size={22} color={p.textDim} />}
        />
      ))}
      <View style={{ height: 8 }} />
      {state.focus ? (
        <Button p={p} kind="ghost" icon="stop-circle-outline" title="End focus session" onPress={() => { dispatch({ type: 'END_FOCUS' }); onClose(); }} />
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[25, 50].map((min) => (
            <View key={min} style={{ flex: 1 }}>
              <Button p={p} icon="hourglass-outline" title={`Focus ${min} min`} onPress={() => { dispatch({ type: 'START_FOCUS', minutes: min, at: Date.now() }); onClose(); }} />
            </View>
          ))}
        </View>
      )}
      <Button p={p} kind="ghost" icon="options-outline" title="Edit modes" onPress={() => { onClose(); openSettings(); }} />
    </Sheet>
  );
}

/** Long press on empty home space. */
export function LauncherMenu({ visible, onClose, p, openSettings, openNotes, openModes, pick }: { visible: boolean; onClose: () => void; p: Palette; openSettings: () => void; openNotes: () => void; openModes: () => void; pick: (r: PickerRequest) => void }) {
  const { state, dispatch } = useStore();
  const isDefault = native.isDefault();
  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <Sheet visible={visible} onClose={onClose} p={p} title="Orbit">
      {!isDefault ? <Row p={p} icon="home-outline" title="Set Orbit as default home app" subtitle="Makes the Home button open Orbit" onPress={go(native.homeSettings)} /> : null}
      <Row
        p={p}
        icon="add-circle-outline"
        title="Add apps to home screen"
        onPress={go(() =>
          pick({
            title: 'Add to home screen',
            multi: true,
            confirmLabel: 'Add',
            onDone: (keys) => keys.forEach((key) => dispatch({ type: 'ADD_HOME', key })),
          })
        )}
      />
      <Row
        p={p}
        icon="folder-outline"
        title="New folder"
        onPress={go(() =>
          pick({
            title: 'Pick apps for the folder',
            multi: true,
            confirmLabel: 'Create folder',
            onDone: (keys) => keys.length && dispatch({ type: 'CREATE_FOLDER', name: 'Folder', apps: keys, color: ACCENTS[Object.keys(state.folders).length % ACCENTS.length] }),
          })
        )}
      />
      <Row p={p} icon="planet-outline" title="Modes and focus" onPress={go(openModes)} />
      <Row p={p} icon="create-outline" title="Quick notes" onPress={go(openNotes)} />
      <Row p={p} icon="image-outline" title="Change wallpaper" onPress={go(() => native.systemSettings('android.intent.action.SET_WALLPAPER'))} />
      <Row p={p} icon={state.settings.lockLayout ? 'lock-closed-outline' : 'lock-open-outline'} title={state.settings.lockLayout ? 'Unlock layout' : 'Lock layout'} onPress={() => dispatch({ type: 'SET_SETTINGS', patch: { lockLayout: !state.settings.lockLayout } })} />
      <Row p={p} icon="settings-outline" title="Orbit settings" onPress={go(openSettings)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 10 },
  title: { fontSize: 20, fontWeight: '700' },
  shortcuts: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4, marginBottom: 6 },
  shortcut: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4 },
  shortcutIcon: { width: 26, height: 26, borderRadius: 7 },
  folderGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 8 },
  colors: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginVertical: 8 },
  swatch: { width: 30, height: 30, borderRadius: 15 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  mindful: { width: '100%', maxWidth: 380, borderRadius: 28, padding: 24, alignItems: 'center', gap: 12, borderWidth: StyleSheet.hairlineWidth },
  mTitle: { fontSize: 22, fontWeight: '700' },
});
