import { can, type Area } from "./roles.ts";

export type StaffTabPermission = {
  id: string;
  area: Area;
};

export function staffTabsForRole<T extends StaffTabPermission>(
  role: string,
  tabs: readonly T[],
) {
  return tabs.filter((tab) => {
    if (tab.id === "moderation") {
      return can(role, "moderation") || can(role, "moderationRead") || can(role, "warnings") || can(role, "notes");
    }
    if (tab.id === "commands") return can(role, "commandsRead") || can(role, "staffCommands");
    if (tab.id === "rules") return can(role, "rulesRead") || can(role, "rulesEdit");
    return can(role, tab.area);
  });
}

export function diffStaffTabs<T extends { id: string }>(
  previous: readonly T[],
  current: readonly T[],
) {
  const previousIds = new Set(previous.map((tab) => tab.id));
  const currentIds = new Set(current.map((tab) => tab.id));
  return {
    added: current.filter((tab) => !previousIds.has(tab.id)),
    removed: previous.filter((tab) => !currentIds.has(tab.id)),
  };
}
