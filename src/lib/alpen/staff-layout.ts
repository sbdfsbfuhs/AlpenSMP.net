export type StaffLayout = {
  quickTabs: string[];
  moreTabs: string[];
};

export const MAX_STAFF_QUICK_TABS = 5;

function uniqueKnown(values: unknown, allowed: Set<string>) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((value): value is string => typeof value === "string" && allowed.has(value)))];
}

export function normalizeStaffLayout(value: unknown, tabIds: readonly string[], defaultQuickTabs: readonly string[]): StaffLayout {
  const allowed = new Set(tabIds);
  const saved = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const savedQuickTabs = uniqueKnown(saved.quickTabs, allowed);
  const savedMoreTabs = uniqueKnown(saved.moreTabs, allowed);

  if (savedQuickTabs.length === 0 && savedMoreTabs.length === 0) {
    const defaults = uniqueKnown(defaultQuickTabs, allowed).slice(0, MAX_STAFF_QUICK_TABS);
    return {
      quickTabs: defaults,
      moreTabs: tabIds.filter((tab) => !defaults.includes(tab)),
    };
  }

  const quickTabs = savedQuickTabs.slice(0, MAX_STAFF_QUICK_TABS);
  const moreTabs = savedMoreTabs.filter((tab) => !quickTabs.includes(tab));
  const overflowTabs = savedQuickTabs
    .slice(MAX_STAFF_QUICK_TABS)
    .filter((tab) => !moreTabs.includes(tab));
  const missingTabs = tabIds.filter((tab) =>
    !quickTabs.includes(tab) && !moreTabs.includes(tab) && !overflowTabs.includes(tab),
  );

  return {
    quickTabs,
    moreTabs: [...moreTabs, ...overflowTabs, ...missingTabs],
  };
}

export function staffLayoutForView(
  savedLayout: unknown,
  previewing: boolean,
  visibleTabIds: readonly string[],
  defaultQuickTabs: readonly string[],
): StaffLayout {
  return normalizeStaffLayout(previewing ? null : savedLayout, visibleTabIds, defaultQuickTabs);
}

export function moveStaffLayoutTab(layout: StaffLayout, tab: string, destination: keyof StaffLayout): StaffLayout {
  const source: keyof StaffLayout = destination === "quickTabs" ? "moreTabs" : "quickTabs";
  if (!layout[source].includes(tab)) return layout;
  if (destination === "quickTabs" && layout.quickTabs.length >= MAX_STAFF_QUICK_TABS) return layout;
  return {
    ...layout,
    [source]: layout[source].filter((item) => item !== tab),
    [destination]: [...layout[destination], tab],
  };
}

export function reorderStaffLayoutTab(layout: StaffLayout, list: keyof StaffLayout, tab: string, direction: -1 | 1): StaffLayout {
  const currentIndex = layout[list].indexOf(tab);
  const nextIndex = currentIndex + direction;
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= layout[list].length) return layout;
  const values = [...layout[list]];
  [values[currentIndex], values[nextIndex]] = [values[nextIndex], values[currentIndex]];
  return { ...layout, [list]: values };
}
