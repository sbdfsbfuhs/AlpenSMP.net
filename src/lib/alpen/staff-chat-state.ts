export function parseHiddenMessageIds(value: string | null): string[] {
  if (value === null) return [];
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== "string" || id.length === 0)) {
    throw new Error("Ungültige Liste ausgeblendeter Nachrichten.");
  }
  return Array.from(new Set(parsed));
}

export function addHiddenMessageId(ids: string[], id: string): string[] {
  return Array.from(new Set([...ids, id]));
}

export function insertChatEmoji(
  text: string,
  emoji: string,
  selectionStart: number,
  selectionEnd: number,
  maxLength = 800,
): { text: string; cursor: number } | null {
  const start = Math.max(0, Math.min(text.length, Math.min(selectionStart, selectionEnd)));
  const end = Math.max(start, Math.min(text.length, Math.max(selectionStart, selectionEnd)));
  const next = `${text.slice(0, start)}${emoji}${text.slice(end)}`;
  return next.length <= maxLength ? { text: next, cursor: start + emoji.length } : null;
}
