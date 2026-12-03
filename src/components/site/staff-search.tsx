import { useState } from "react";
import { useLive } from "@/components/site/staff-live";
import { entries, formatRemaining, formatWhen, isPermanentBan, type ModItem } from "@/lib/alpen/staff";
import { formatBanDuration } from "@/lib/alpen/moderation";

export function PlayerSearch() {
  const bans = useLive<ModItem>("bans");
  const warns = useLive<ModItem>("warns");
  const notes = useLive<ModItem>("notes");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const grouped = new Map<string, { kind: string; detail: string; ts?: number; perm: boolean; proof?: string; extra?: string }[]>();
  if (needle.length >= 2) {
    const add = (name: string, row: { kind: string; detail: string; ts?: number; perm: boolean; proof?: string; extra?: string }) => {
      const key = name.trim() || "Ohne Namen";
      const blob = `${key} ${row.detail} ${row.extra || ""}`.toLowerCase();
      if (!blob.includes(needle)) return;
      const list = grouped.get(key) ?? [];
      list.push(row);
      grouped.set(key, list);
    };
    for (const [, item] of entries(bans)) {
      const duration = formatBanDuration(item) || item.duration || formatRemaining(item.endsAt);
      const durationLabel = /^(?:permanent|abgelaufen|bis\s)/i.test(duration) ? duration : `für ${duration}`;
      add(item.name || "", { kind: "Ban", detail: `${item.reason || ""} · ${durationLabel}${item.pending ? " · wartet" : ""}${item.archived ? " · archiviert" : ""}`, ts: item.ts, perm: isPermanentBan(item), proof: item.proof });
    }
    for (const [, item] of entries(warns)) {
      add(item.name || "", { kind: "Warnung", detail: `${item.reason || ""} · ${item.duration || ""}${item.archived ? " · archiviert" : ""}`, ts: item.ts, perm: false });
    }
    for (const [, item] of entries(notes)) {
      add(item.name || "", { kind: "Notiz", detail: item.text || "", ts: item.ts, perm: false, extra: item.text });
    }
  }

  return (
    <section className="card card-still mt-4 p-4">
      <label className="text-sm font-semibold" htmlFor="player-search">Spieler-Akte</label>
      <input id="player-search" className="field mt-2" placeholder="Spielername" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-3 space-y-3">
        {[...grouped.entries()].slice(0, 8).map(([name, rows]) => (
          <article key={name} className="rounded-md border border-line p-3">
            <h2 className="font-semibold">{name}</h2>
            <ul className="mt-2 space-y-2">
              {rows.map((row, index) => (
                <li key={`${row.kind}-${index}`} className={row.perm ? "text-sm text-red-200" : "text-sm text-muted"}>
                  <span className="font-semibold text-fg">{row.kind}.</span> {row.detail} · {formatWhen(row.ts)}
                  {row.proof && /^https?:\/\//i.test(row.proof) ? <a className="ml-2 text-brand" href={row.proof} target="_blank" rel="noreferrer">Beweis</a> : null}
                </li>
              ))}
            </ul>
          </article>
        ))}
        {needle.length >= 2 && grouped.size === 0 ? <p className="text-sm text-muted">Nichts zu diesem Namen</p> : null}
      </div>
    </section>
  );
}

