interface MinecraftSkinEvent {
  url: URL;
  req: { method: string };
}

const SKIN_CACHE_MS = 60_000;
const skinCache = new Map<string, { expiresAt: number; bytes: ArrayBuffer; type: string }>();

export default async function minecraftSkinMiddleware(
  event: MinecraftSkinEvent,
  next: () => unknown | Promise<unknown>,
): Promise<unknown> {
  if ((event.req.method ?? "GET").toUpperCase() !== "GET") return next();

  const match = /^\/api\/minecraft-skin\/([A-Za-z0-9_]{3,16})$/.exec(event.url.pathname);
  if (!match) return next();

  const name = match[1];
  const now = Date.now();
  const cached = skinCache.get(name);
  if (cached && cached.expiresAt > now) {
    return new Response(cached.bytes, {
      headers: {
        "content-type": cached.type,
        "cache-control": "public, max-age=30",
      },
    });
  }

  for (const provider of [
    `https://mc-heads.net/skin/${encodeURIComponent(name)}`,
    `https://minotar.net/skin/${encodeURIComponent(name)}`,
  ]) {
    try {
      const upstream = await fetch(provider, {
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
        headers: { "user-agent": "AlpenSMP/Team-Ride" },
      });
      if (!upstream.ok) continue;
      const type = upstream.headers.get("content-type") ?? "";
      if (!type.startsWith("image/")) continue;
      const bytes = await upstream.arrayBuffer();
      if (bytes.byteLength < 100) continue;
      skinCache.set(name, { expiresAt: now + SKIN_CACHE_MS, bytes, type });
      return new Response(bytes, {
        headers: {
          "content-type": type,
          "cache-control": "public, max-age=30",
        },
      });
    } catch {
      continue;
    }
  }

  return new Response("Minecraft-Skin nicht erreichbar", {
    status: 502,
    headers: { "cache-control": "no-store" },
  });
}
