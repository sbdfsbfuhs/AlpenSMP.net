import { Copy, RefreshCw } from "lucide-react";
import { CopyTick, useCopyBurst } from "@/components/site/copy-burst";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  fetchDiscordCount,
  fetchHistory,
  fetchPlayerLeaderboards,
  fetchSiteStats,
  fetchStatus,
  type HistoryPoint,
  type PlayerLeaderboards as PlayerLeaderboardsData,
  type ServerStatus,
} from "@/lib/alpen/live";
import { SITE } from "@/lib/alpen/site";

export function useServerStatus() {
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let stop = false;
    const load = () => {
      fetchStatus()
        .then((data) => {
          if (!stop) {
            setStatus(data);
            setError(false);
          }
        })
        .catch(() => {
          if (!stop) setError(true);
        });
    };
    load();
    const id = window.setInterval(load, 45000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, []);

  return { status, error };
}

export function CopyIp({ value, label, compact = false }: { value: string; label: string; compact?: boolean }) {
  const burst = useCopyBurst();
  const port = /port/i.test(label);
  return (
    <button
      type="button"
      data-copy-kind={port ? "port" : "ip"}
      className={`btn-ghost copy-slot relative w-full justify-between ${compact ? "copy-slot-compact" : ""} ${burst.copied ? "is-copied" : ""}`}
      onClick={(event) => void burst.copy(value, event)}
    >
      <span className="text-left">
        <span className={`${compact ? "inline" : "block"} text-xs font-medium text-faint`}>{burst.copied ? "✓ Kopiert" : label}</span>
        <span className={`${compact ? "ml-2" : ""} font-semibold tracking-wide text-fg`}>{value}</span>
      </span>
      {burst.copied ? <CopyTick /> : <Copy className="size-4 text-brand" />}
    </button>
  );
}

export function StatusCard({ compact = false }: { compact?: boolean }) {
  const { status, error } = useServerStatus();
  const online = status?.online;
  return (
    <aside className={`card p-5${compact ? " home-status-card" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">Serverstatus</p>
        <span className={`inline-flex items-center gap-2 text-sm font-semibold ${online ? "text-ice" : "text-ember"}`}>
          <span className={online ? "pulse-dot" : "pulse-dot off"} aria-hidden="true" />
          {status ? (online ? "Online" : "Offline") : error ? "Unbekannt" : "Lädt…"}
        </span>
      </div>
      <p className={`display mt-4 text-fg ${compact ? "text-5xl" : "text-4xl"}`}>
        {status ? <CountUp value={status.players} /> : "–"}
        <span className="text-xl text-muted"> / {status ? <CountUp value={status.max} /> : "–"}</span>
      </p>
      <p className="mt-1 text-sm text-muted">Spieler gerade auf dem Server</p>
      {!compact ? (
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-faint">Software</dt>
            <dd className="font-medium">{status ? `${status.software} ${status.version}` : "Paper 1.21.11"}</dd>
          </div>
          <div>
            <dt className="text-faint">Empfohlen</dt>
            <dd className="font-medium">Minecraft {SITE.version}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-1 text-xs text-faint">Java & Bedrock · empfohlen: Minecraft {SITE.version}</p>
      )}
      <div className="mt-5 space-y-2">
        <CopyIp value={SITE.ip} label="Java-Adresse" compact={compact} />
        <div className="space-y-2">
          <CopyIp value={SITE.play} label="Bedrock-Adresse" compact={compact} />
          <CopyIp value={SITE.bedrockPort} label="Bedrock-Port" compact={compact} />
        </div>
      </div>
    </aside>
  );
}

export type SiteNotice = {
  title?: string;
  message?: string;
  is_active?: boolean;
  lockdown?: boolean;
  color?: string;
  button_label?: string;
  button_href?: string;
  type?: string;
  status_type?: string;
};

export function useSiteNotice() {
  const [notice, setNotice] = useState<SiteNotice | null>(null);
  useEffect(() => {
    let stop = false;
    const pull = () => {
      if (document.hidden) return;
      fetch(`${SITE.fb}/site_status/active.json`)
        .then((res) => res.json())
        .then((data) => {
          if (!stop && data && typeof data === "object") setNotice(data as SiteNotice);
        })
        .catch(() => {});
    };
    pull();
    const id = window.setInterval(pull, 120000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, []);
  return notice;
}

function ink(hex: string) {
  const h = hex.replace("#", "");
  if (h.length !== 6) return "#14080b";
  const r = Number.parseInt(h.slice(0, 2), 16);
  const g = Number.parseInt(h.slice(2, 4), 16);
  const b = Number.parseInt(h.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return "#14080b";
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? "#14080b" : "#fff6f6";
}

export function CautionTape({ notice }: { notice: SiteNotice | null }) {
  if (!notice?.is_active || !notice.title) return null;
  const color = notice.color?.startsWith("#") ? notice.color : "#f5c400";
  const line = `${notice.title}${notice.message ? ` — ${notice.message}` : ""}`;
  return (
    <div className="caution" style={{ background: color, color: ink(color) }}>
      <div className="caution-track">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i}>{line}</span>
        ))}
      </div>
      {notice.button_label ? (
        <a className="caution-btn" href={notice.button_href || "/server"}>
          {notice.button_label}
        </a>
      ) : null}
    </div>
  );
}

export function SiteBanner() {
  return null;
}

export function MotdNotice() {
  const { status } = useServerStatus();
  const lines = status?.motd ?? [];
  if (!lines.length) return null;
  return (
    <p className="rounded-md border border-brand/30 bg-brand/10 px-4 py-3 text-sm text-fg">
      <span className="font-semibold text-brand">Vom Server: </span>
      {lines.join(" · ")}
    </p>
  );
}

export function StatStrip() {
  const { status } = useServerStatus();
  const [total, setTotal] = useState<number | null>(null);
  const [discord, setDiscord] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [onlinePulse, setOnlinePulse] = useState(false);
  const seenOnline = useRef<number | null>(null);

  useEffect(() => {
    fetchSiteStats().then((row) => setTotal(row.total)).catch(() => {});
    fetchDiscordCount().then(setDiscord).catch(() => {});
    fetchHistory(300).then(setHistory).catch(() => {});
  }, []);

  useEffect(() => {
    const next = status?.players;
    if (next == null) return;
    if (seenOnline.current != null && seenOnline.current !== next) {
      setOnlinePulse(true);
      const id = window.setTimeout(() => setOnlinePulse(false), 700);
      seenOnline.current = next;
      return () => window.clearTimeout(id);
    }
    seenOnline.current = next;
  }, [status]);

  const windowed = useMemo(() => {
    const now = Date.now();
    const day = history.filter((p) => now - p.t < 86400000);
    const source = day.length ? day : history;
    const peak = source.reduce((m, p) => Math.max(m, p.n), 0);
    const avg = source.length ? Math.round(source.reduce((s, p) => s + p.n, 0) / source.length) : 0;
    return { peak, avg, span: day.length ? "24 Stunden" : "geladener Verlauf" };
  }, [history]);

  const items = [
    { label: "Unique-Spieler", value: total, hint: "je auf dem Server" },
    { label: "Online jetzt", value: status ? status.players : null, hint: status ? `von ${status.max}` : "Live", live: true },
    { label: "Peak", value: history.length ? windowed.peak : null, hint: windowed.span },
    { label: "Schnitt", value: history.length ? windowed.avg : null, hint: windowed.span },
    { label: "Discord", value: discord, hint: "Mitglieder" },
    { label: "Stimmen", value: 14, suffix: "+", hint: "freigegebene Rezensionen" },
  ];

  return (
    <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <div key={item.label} className="card px-4 py-4">
          <p className={`display text-3xl text-fg ${item.live && onlinePulse ? "stat-pulse" : ""}`}>
            <CountUp value={item.value} suffix={"suffix" in item ? item.suffix : ""} />
          </p>
          <p className="mt-1 text-sm font-medium">{item.label}</p>
          <p className="text-xs text-faint">{item.hint}</p>
        </div>
      ))}
    </div>
  );
}

export function PlayerLeaderboards() {
  const [snapshot, setSnapshot] = useState<PlayerLeaderboardsData | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const requestPending = useRef(false);
  const mounted = useRef(false);

  const load = useCallback(async (force = false) => {
    if ((document.hidden && !force) || requestPending.current) return;
    requestPending.current = true;
    if (mounted.current) setRefreshing(true);
    try {
      const data = await fetchPlayerLeaderboards();
      if (mounted.current) {
        setSnapshot(data);
        setError("");
      }
    } catch (cause: unknown) {
      if (mounted.current) {
        setError(cause instanceof Error
          ? cause.message
          : "Spieler-Ranglisten konnten nicht geladen werden.");
      }
    } finally {
      requestPending.current = false;
      if (mounted.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load(true);
    const id = window.setInterval(() => load(), 60_000);
    const onVisibilityChange = () => void load();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      mounted.current = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [load]);

  const boardTitles = [
    { id: "playtime", title: "Spielzeit" },
    { id: "player_kills", title: "Spieler-Kills" },
    { id: "deaths", title: "Tode" },
    { id: "mob_kills", title: "Mob-Kills" },
  ] as const;

  return (
    <section className="card p-5" aria-labelledby="player-leaderboards-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 id="player-leaderboards-title" className="text-base font-semibold">Spieler-Ranglisten</h3>
          <p className="text-sm text-muted">Top-Spieler nach den Statistiken aus der Hauptwelt.</p>
        </div>
        <div className="flex items-center gap-3">
          {snapshot ? (
            <p className="text-xs text-faint">
              Aktualisiert {new Date(snapshot.generatedAt).toLocaleTimeString("de-CH", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          ) : null}
          <button
            type="button"
            className="btn-ghost inline-flex min-h-9 items-center gap-2 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
            onClick={() => void load(true)}
            disabled={refreshing}
            aria-label="Spieler-Ranglisten aktualisieren"
            aria-busy={refreshing}
          >
            <RefreshCw
              className={`size-3.5${refreshing ? " animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
            {refreshing ? "Lädt …" : "Aktualisieren"}
          </button>
        </div>
      </div>
      {!snapshot ? (
        <p className="mt-4 text-sm text-muted" role={error ? "alert" : "status"}>
          {error || "Ranglisten werden geladen…"}
        </p>
      ) : (
        <>
          {error ? <p className="mt-3 text-sm text-ember" role="status">{error}</p> : null}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {boardTitles.map(({ id, title }) => (
              <article key={id} className="rounded-xl border border-line bg-bg-raised p-4">
                <h4 className="font-semibold">{title}</h4>
                {snapshot.boards[id].length ? (
                  <ol className="mt-3 space-y-2">
                    {snapshot.boards[id].map((entry) => (
                      <li key={`${entry.rank}-${entry.name}`} className="flex items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate">
                          <span className="mr-2 text-faint">{entry.rank}.</span>
                          <span className="font-medium">{entry.name}</span>
                        </span>
                        <span className="shrink-0 text-muted">
                          {id === "playtime"
                            ? `${new Intl.NumberFormat("de-CH", { maximumFractionDigits: 1 }).format(entry.value / 72_000)} h`
                            : entry.value.toLocaleString("de-CH")}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 text-sm text-muted">Noch keine Einträge.</p>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function CountUp({ value, suffix = "" }: { value: number | null; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  const shown = useCount(value, ready);
  const celebrated = useRef<number | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReady(true);
      return;
    }
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setReady(true);
        seen.disconnect();
      },
      { threshold: 0.45 },
    );
    seen.observe(node);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!ready || value == null || value < 1000 || value % 1000 !== 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const node = ref.current;
    if (!node) return;
    const timer = window.setTimeout(() => {
      if (celebrated.current === value) return;
      celebrated.current = value;
      const box = node.getBoundingClientRect();
      void import("canvas-confetti").then(({ default: confetti }) => {
        void confetti({
          particleCount: 36,
          spread: 48,
          startVelocity: 16,
          ticks: 64,
          gravity: 1.15,
          scalar: 0.65,
          origin: {
            x: (box.left + box.width / 2) / window.innerWidth,
            y: (box.top + box.height / 2) / window.innerHeight,
          },
          colors: ["#E1062C", "#ffffff", "#e8e8e8", "#9a9a9a"],
          disableForReducedMotion: true,
        });
      });
    }, 1700);
    return () => window.clearTimeout(timer);
  }, [ready, value]);

  if (value == null) return <span ref={ref}>–</span>;
  return (
    <span ref={ref}>
      {shown}
      {suffix}
    </span>
  );
}

function useCount(target: number | null, run: boolean, ms = 1700) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    if (target == null || !run) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = from.current;
    const delta = target - start;
    const t0 = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const eased = 1 - (1 - p) ** 3;
      setShown(Math.round(start + delta * eased));
      if (p < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, run, ms]);

  return shown;
}

export function PlayerChart() {
  const { status } = useServerStatus();
  const [range, setRange] = useState<"1h" | "5h" | "24h" | "7d">("24h");
  const [points, setPoints] = useState<HistoryPoint[]>([]);
  const [chartRows, setChartRows] = useState<{ t: number; spieler: number }[]>([]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const chartRowsRef = useRef(chartRows);
  const chartInitialized = useRef(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let stop = false;
    const load = () => {
      if (document.hidden) return;
      fetchHistory(700)
        .then((rows) => {
          if (!stop) setPoints(rows);
        })
        .catch(() => {});
    };
    load();
    const id = window.setInterval(load, 15 * 60 * 1000);
    document.addEventListener("visibilitychange", load);
    return () => {
      stop = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  const rows = useMemo(() => {
    const span = range === "1h" ? 3600000 : range === "5h" ? 18000000 : range === "24h" ? 86400000 : 7 * 86400000;
    const now = Date.now();
    const series = [...points];
    if (status && Number.isFinite(status.players)) series.push({ t: now, n: status.players });
    return series
      .filter((p) => p.t <= now + 60000 && now - p.t <= span)
      .map((p) => ({ t: p.t, spieler: p.n }));
  }, [points, range, status]);

  const targetRows = useMemo(() => {
    if (!rows.length) return [];
    const count = 60;
    return Array.from({ length: count }, (_, index) => {
      const position = (index / (count - 1)) * (rows.length - 1);
      const before = Math.floor(position);
      const after = Math.min(rows.length - 1, before + 1);
      const amount = position - before;
      const current = rows[before];
      const next = rows[after];
      return {
        t: Math.round((current?.t ?? 0) + ((next?.t ?? 0) - (current?.t ?? 0)) * amount),
        spieler: (current?.spieler ?? 0) + ((next?.spieler ?? 0) - (current?.spieler ?? 0)) * amount,
      };
    });
  }, [rows]);

  useEffect(() => {
    if (!targetRows.length) {
      chartRowsRef.current = [];
      setChartRows([]);
      return;
    }

    if (!chartInitialized.current || reducedMotion) {
      chartInitialized.current = true;
      chartRowsRef.current = targetRows;
      setChartRows(targetRows);
      return;
    }

    const startRows = chartRowsRef.current;
    const startedAt = performance.now();
    const duration = 520;
    let frame = 0;
    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const nextRows = targetRows.map((row, index) => {
        const from = startRows[index]?.spieler ?? row.spieler;
        return { t: row.t, spieler: from + (row.spieler - from) * eased };
      });
      chartRowsRef.current = nextRows;
      setChartRows(nextRows);
      if (progress < 1) {
        frame = requestAnimationFrame(animate);
      } else {
        chartRowsRef.current = targetRows;
      }
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [targetRows, reducedMotion]);

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Spieler online – Verlauf</h3>
          <p className="text-sm text-muted">Unten: Uhrzeit · links: Spielerzahl. Älter als 7 Tage wird gelöscht.</p>
        </div>
        <div
          className="player-chart-ranges"
          role="group"
          aria-label="Zeitraum auswählen"
          data-active-range={range}
        >
          <span className="player-chart-range-indicator" aria-hidden="true" />
          {(["1h", "5h", "24h", "7d"] as const).map((key) => (
            <button
              key={key}
              type="button"
              className="player-chart-range"
              data-range={key}
              aria-pressed={key === range}
              onClick={() => setRange(key)}
            >
              {key === "1h" ? "1 Std" : key === "5h" ? "5 Std" : key === "24h" ? "24 Std" : "7 Tage"}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 h-72 min-w-0">
        <ChartGuard>
          {chartRows.length > 0 ? (
            <div className="player-chart-canvas">
              <ResponsiveContainer width="100%" height="100%" minWidth={1}>
                <LineChart data={chartRows} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
                  <CartesianGrid stroke="var(--color-line)" vertical={false} />
                  <XAxis
                    dataKey="t"
                    type="number"
                    scale="time"
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={(value: number) => {
                      const date = new Date(value);
                      return range === "7d"
                        ? date.toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit" })
                        : date.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
                    }}
                    tick={{ fill: "var(--color-muted)", fontSize: 12 }}
                    tickLine={{ stroke: "var(--color-muted)" }}
                    axisLine={{ stroke: "var(--color-line)" }}
                    tickCount={range === "7d" ? 7 : 6}
                    minTickGap={24}
                    tickMargin={8}
                    height={36}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, status && status.max > 0 ? status.max : 30]}
                    width={42}
                    stroke="var(--color-muted)"
                    fontSize={15}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--color-muted)", strokeDasharray: "4 4" }}
                    content={({ active, payload, label }) => {
                      const value = payload?.[0]?.value;
                      if (!active || typeof value !== "number" || !Number.isFinite(Number(label))) return null;
                      return (
                        <div className="rounded-xl border border-line bg-surface px-4 py-3 shadow-xl">
                          <p className="text-sm text-muted">
                            {new Date(Number(label)).toLocaleString("de-CH", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                          <p className="mt-1 text-base font-semibold text-fg">
                            {Math.round(value).toLocaleString("de-CH")} Spieler online
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="spieler"
                    stroke="var(--color-brand)"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-muted">In diesem Zeitraum gibt es noch keine Messung.</p>
          )}
        </ChartGuard>
      </div>
    </div>
  );
}

class ChartGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return <p className="text-sm text-muted">Der Verlauf kann gerade nicht gezeichnet werden.</p>;
    return this.props.children;
  }
}
