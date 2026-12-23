import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Empty, ErrorState, Loading, Row, T } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { fmt, useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

import { childrenQuery, type PortalChild } from './api';

interface ChildState {
  children: PortalChild[];
  child: PortalChild;
  select: (studentId: string) => void;
}

const ChildContext = createContext<ChildState | null>(null);

/** The chosen child, kept above the navigator so every screen agrees. */
const SelectionContext = createContext<[string | null, (id: string | null) => void]>([
  null,
  () => {},
]);

export function ChildSelectionProvider({ children }: { children: ReactNode }) {
  const state = useState<string | null>(null);
  return <SelectionContext.Provider value={state}>{children}</SelectionContext.Provider>;
}

/** Choose the child on screen from outside the parent screens (a tapped notification). */
export function useSelectChild(): (id: string | null) => void {
  return useContext(SelectionContext)[1];
}

/** Loads the user's children and remembers which one is on screen. */
export function ChildProvider({ children: content }: { children: ReactNode }) {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const query = useQuery(childrenQuery());
  const [selected, setSelected] = useContext(SelectionContext);

  if (query.isPending) {
    return (
      <SafeAreaView style={styles.full}>
        <Loading />
      </SafeAreaView>
    );
  }
  if (query.error) {
    return (
      <SafeAreaView style={styles.full}>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </SafeAreaView>
    );
  }
  const list = query.data ?? [];
  const child = list.find((c) => c.studentId === selected) ?? list[0];
  if (!child) {
    return (
      <SafeAreaView style={[styles.full, { padding: space.lg }]}>
        <Empty text={t.child.none} />
        <Button kind="secondary" label={t.settings.signOut} onPress={() => void signOut()} />
      </SafeAreaView>
    );
  }
  return (
    <ChildContext.Provider value={{ children: list, child, select: setSelected }}>
      {content}
    </ChildContext.Provider>
  );
}

export function useChild(): ChildState {
  const ctx = useContext(ChildContext);
  if (!ctx) throw new Error('useChild needs ChildProvider');
  return ctx;
}

export function classLine(child: PortalChild, t: ReturnType<typeof useI18n>['t']): string {
  const e = child.enrollment;
  if (!e) return t.child.notEnrolled;
  const line = fmt(t.child.classSection, { className: e.className, sectionName: e.sectionName });
  return e.rollNo ? `${line} · ${fmt(t.child.roll, { roll: e.rollNo })}` : line;
}

/** Page title, the selected child, a switcher when there are several, and settings. */
export function ChildHeader({ title }: { title: string }) {
  const { t } = useI18n();
  const { children, child, select } = useChild();
  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <T variant="title" style={{ flexShrink: 1 }}>
          {title}
        </T>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel={t.common.settings}
          hitSlop={12}
          style={styles.settings}>
          <Text style={styles.settingsIcon}>⚙︎</Text>
        </Pressable>
      </Row>
      {children.length > 1 ? (
        <View accessibilityRole="tablist" accessibilityLabel={t.child.switch} style={styles.chips}>
          {children.map((c) => {
            const on = c.studentId === child.studentId;
            return (
              <Pressable
                key={c.studentId}
                onPress={() => select(c.studentId)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{c.name}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <T variant="muted">
        {child.name} · {classLine(child, t)}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: colors.background, justifyContent: 'center' },
  settings: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  settingsIcon: { fontSize: 20, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
});
