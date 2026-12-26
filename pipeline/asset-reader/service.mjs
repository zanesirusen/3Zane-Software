/**
 * Roblox asset reader used by the Vercel download function.
 * Cookies and downloaded bytes remain in memory for the duration of a request.
 */
import { Readable } from "node:stream";
import { resolveAssetExtension } from "./internals/asset-format.mjs";
import { creatorGames, universePlaces } from "./internals/experience-discovery.mjs";
import httpHeaders from "../http-headers.js";

const { formatAttachmentDisposition } = httpHeaders;

const MAX_BYTES = 64 * 1024 * 1024;
const TIMEOUT_MS = 30_000;
const MAX_BODY = 64 * 1024;

const UPSTREAM = "https://assetdelivery.roblox.com/v1/asset";
const CLIENT_UA = "Roblox/WinInet";

function throwIfAborted(signal) {
  if (signal?.aborted) throw signal.reason || new DOMException("The request was cancelled.", "AbortError");
}

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};

/* ------------------------------ utilities ------------------------------ */

/**
 * .ROBLOSECURITY bisa kepaste dalam beberapa bentuk. Yang dikirim ke Roblox
 * harus CUMA nilai - kalau bukan, header jadi ".ROBLOSECURITY=.ROBLOSECURITY=..."
 * dan cookie dianggap tidak valid.
 *
 *   abc123                              -> apa adanya
 *   .ROBLOSECURITY=abc123               -> prefix dibuang
 *   ".ROBLOSECURITY"=abc123             -> quote dibuang
 *   a=b; .ROBLOSECURITY=abc123          -> diekstrak dari cookie string
 *   \n / spasi di sekitar                -> dipangkas
 */
function normalizeCookie(raw) {
  let value = String(raw ?? "").trim();
  if (!value) return { value: "", note: null, error: null };

  value = value.replace(/^["']|["']$/g, "").trim();

  if (value.includes(";")) {
    const pair = value
      .split(";")
      .map((part) => part.trim())
      .find((part) => /^\.roblosecurity\s*=/i.test(part));
    if (!pair) {
      return { value: "", note: null, error: "Cookie string nggak punya .ROBLOSECURITY" };
    }
    value = pair.slice(pair.indexOf("=") + 1).trim();
    return { value, note: "cookie string utuh -> .ROBLOSECURITY diekstrak" };
  }

  if (/^\.roblosecurity\s*=/i.test(value)) {
    value = value.slice(value.indexOf("=") + 1).trim();
    return { value, note: "prefix .ROBLOSECURITY= dibuang otomatis" };
  }

  return { value, note: null, error: null };
}

function sanitizeAssetId(input) {
  const digits = String(input ?? "").replace(/\D+/g, "");
  if (!digits || digits.length > 20) return null;
  return digits;
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let oversized = false;
    req.on("data", (chunk) => {
      if (oversized) return;
      size += chunk.length;
      if (size > limit) {
        oversized = true;
        reject(Object.assign(new Error("Payload terlalu besar"), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (oversized) return;
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Body bukan JSON valid"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

/* ------------------------------ download ------------------------------- */

async function fetchAsset({
  assetId,
  cookie,
  placeId,
  signal,
  acquireAssetBudget,
  reserveBytes,
  releaseBytes,
  commitBytes,
  maxBytes = MAX_BYTES,
}) {
  const byteLease = acquireAssetBudget ? await acquireAssetBudget(MAX_BYTES) : null;
  const effectiveMaxBytes = byteLease?.maxBytes ?? maxBytes;
  const byteLimitCode = effectiveMaxBytes < MAX_BYTES ? "REQUEST_BYTE_LIMIT" : "ASSET_TOO_LARGE";
  let leaseSettled = false;
  const releaseLease = () => {
    if (leaseSettled || !byteLease) return;
    leaseSettled = true;
    byteLease.release();
  };
  if (effectiveMaxBytes <= 0) {
    releaseLease();
    return {
      ok: false,
      status: 413,
      message: "Batas ukuran data pada request ini sudah tercapai",
      code: "REQUEST_BYTE_LIMIT",
    };
  }
  const headers = {
    "User-Agent": CLIENT_UA,
    Cookie: `.ROBLOSECURITY=${cookie}`,
  };
  if (placeId) headers["Roblox-Place-Id"] = placeId;

  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException(`Roblox request timed out after ${TIMEOUT_MS / 1000}s.`, "TimeoutError"));
  }, TIMEOUT_MS);
  const requestSignal = signal
    ? AbortSignal.any([signal, controller.signal])
    : controller.signal;
  try {
    const upstream = await fetch(`${UPSTREAM}?id=${encodeURIComponent(assetId)}`, {
      headers,
      signal: requestSignal,
      redirect: "follow",
    });

    if (!upstream.ok) {
      let detail = { message: upstream.statusText, code: String(upstream.status) };
      try {
        const parsed = JSON.parse(await upstream.text());
        const first = parsed?.errors?.[0];
        if (first) {
          detail = {
            message: first.message || detail.message,
            code: String(first.customErrorCode ?? first.code ?? detail.code),
          };
        }
      } catch {
        /* body bukan JSON, pakai statusText */
      }
      releaseLease();
      return { ok: false, status: upstream.status, ...detail };
    }

    const declared = Number(upstream.headers.get("content-length") || 0);
    if (declared > effectiveMaxBytes) {
      await upstream.body?.cancel().catch(() => {});
      releaseLease();
      return {
        ok: false,
        status: 413,
        message: byteLimitCode === "REQUEST_BYTE_LIMIT"
          ? "Sisa batas ukuran data pada request tidak cukup untuk file ini"
          : "File melebihi batas ukuran per asset",
        code: byteLimitCode,
      };
    }

    const chunks = [];
    let size = 0;
    let reservedSize = 0;
    const reader = upstream.body?.getReader();
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const exceedsAssetBudget = size + value.byteLength > effectiveMaxBytes;
          const exceedsRequestBudget = !exceedsAssetBudget
            && reserveBytes
            && !(await reserveBytes(value.byteLength, reservedSize));
          if (exceedsAssetBudget || exceedsRequestBudget) {
            await reader.cancel().catch(() => {});
            if (reservedSize && releaseBytes) releaseBytes(reservedSize);
            releaseLease();
            const errorCode = exceedsRequestBudget ? "REQUEST_BYTE_LIMIT" : byteLimitCode;
            return {
              ok: false,
              status: 413,
              message: errorCode === "REQUEST_BYTE_LIMIT"
                ? "Sisa batas ukuran data pada request tidak cukup untuk file ini"
                : "File melebihi batas ukuran per asset",
              code: errorCode,
            };
          }
          size += value.byteLength;
          if (reserveBytes) reservedSize += value.byteLength;
          chunks.push(Buffer.from(value));
        }
      } catch (error) {
        if (reservedSize && releaseBytes) releaseBytes(reservedSize);
        releaseLease();
        throw error;
      } finally {
        reader.releaseLock();
      }
    }

    const buffer = Buffer.concat(chunks, size);
    if (byteLease) {
      leaseSettled = true;
      byteLease.commit(size);
    } else if (reservedSize && commitBytes) commitBytes(reservedSize);
    return { ok: true, buffer };
  } catch (error) {
    releaseLease();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------- creator -> place lookup ---------------------- */

const LOOKUP_TIMEOUT = 8000;

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await mapper(items[index], index);
    }
  }));
  return results;
}

const json = async (url, headers = {}, signal) => {
  const res = await fetch(url, {
    headers: { "User-Agent": CLIENT_UA, Accept: "application/json", ...headers },
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(LOOKUP_TIMEOUT)])
      : AbortSignal.timeout(LOOKUP_TIMEOUT),
  });
  if (!res.ok) return null;
  const payload = await res.json().catch(() => {
    throwIfAborted(signal);
    return null;
  });
  throwIfAborted(signal);
  return payload;
};

async function publicUserGroups(userId, signal) {
  const data = await json(
    `https://groups.roblox.com/v2/users/${encodeURIComponent(userId)}/groups/roles`,
    {},
    signal,
  );
  return (data?.data || []).flatMap((entry) => {
    const group = entry.group || entry;
    const id = group.id ?? entry.id;
    if (!id) return [];
    return [{
      id: String(id),
      name: group.name || entry.name || "",
      role: entry.role?.name || "",
    }];
  });
}

/**
 * Kumpulkan kandidat Place ID dari beberapa sumber, berurutan dari yang
 * paling mungkin: creator asset -> group creator -> game akun sendiri -> group sendiri.
 * Daftar game dan place memakai sesi login agar pengalaman privat yang terlihat oleh
 * akun atau group-nya juga dapat menjadi kandidat.
 */
async function gatherCandidates(assetId, cookie, assetDetails = null, signal) {
  throwIfAborted(signal);
  const sources = [];
  let assetMeta = null;

  const [detailsResult, me] = await Promise.all([
    assetDetails ? Promise.resolve(assetDetails) : fetchAssetDetails(assetId, signal),
    whoAmI(cookie, signal),
  ]);
  throwIfAborted(signal);

  if (detailsResult?.creator?.id) {
    assetMeta = { name: detailsResult.name || null, assetTypeId: detailsResult.assetTypeId ?? null };
    const creatorType = detailsResult.creator.type;
    const creatorId = String(creatorType === "Group"
      ? detailsResult.creator.targetId || detailsResult.creator.id
      : detailsResult.creator.id);
    sources.push({
      label: `creator asset: ${detailsResult.creator.name || creatorId}`,
      type: creatorType,
      id: creatorId,
    });

    if (creatorType !== "Group") {
      const creatorGroups = await publicUserGroups(creatorId, signal).catch(() => {
        throwIfAborted(signal);
        return [];
      });
      for (const group of creatorGroups) {
        if (sources.some((source) => source.type === "Group" && source.id === group.id)) continue;
        sources.push({
          label: `group creator: ${group.name} (${group.role})`,
          type: "Group",
          id: group.id,
        });
      }
    }
  }

  if (me.identified) {
    sources.push({ label: `akun lo: ${me.username}`, type: "User", id: me.userId });
    for (const group of me.groups) {
      if (sources.some((source) => source.type === "Group" && source.id === group.id)) continue;
      sources.push({ label: `group: ${group.name} (${group.role})`, type: "Group", id: group.id });
    }
  }

  // Semua sumber independen: ambil daftar game-nya bareng-bareng, bukan
  // satu per satu. Owner asset biasanya皋 jadi kandidat terkuat, tapi urutan
  // assembling di bawah tetap dijaga supaya root place tetap di depan.
  const usable = sources;
  const gamesPerSource = await mapWithConcurrency(
    usable,
    5,
    (source) => creatorGames(source.type, source.id, cookie, fetch, { signal }).catch(() => {
      throwIfAborted(signal);
      return [];
    })
  );
  throwIfAborted(signal);

  const places = [];
  const universes = [];
  const seen = new Set();
  const seenUniverses = new Set();
  const add = (place) => {
    if (!place?.id || seen.has(place.id)) return;
    seen.add(place.id);
    places.push(place);
  };

  const rootPlacesPerSource = [];
  for (let index = 0; index < usable.length; index++) {
    const source = usable[index];
    const games = gamesPerSource[index] || [];

    for (const game of games) {
      if (!seenUniverses.has(game.universeId)) {
        seenUniverses.add(game.universeId);
        universes.push({
          universeId: game.universeId,
          name: game.name,
          rootPlaceId: game.rootPlaceId ? String(game.rootPlaceId) : null,
          source: source.label,
          sourceType: source.type,
          sourceId: source.id,
        });
      }
    }
    rootPlacesPerSource.push(games
      .filter((game) => game.rootPlaceId)
      .map((game) => ({
        id: String(game.rootPlaceId),
        game: game.name,
        source: source.label,
        sourceType: source.type,
        sourceId: source.id,
        root: true,
      })));
  }

  const sourceOffsets = rootPlacesPerSource.map(() => 0);
  let addedRootPlace = true;
  while (addedRootPlace) {
    addedRootPlace = false;
    for (let index = 0; index < rootPlacesPerSource.length; index++) {
      const candidate = rootPlacesPerSource[index][sourceOffsets[index]];
      sourceOffsets[index] += 1;
      if (!candidate) continue;
      add(candidate);
      addedRootPlace = true;
    }
  }

  return {
    places,
    universes,
    assetMeta,
    user: me,
    sources: usable.map(({ type, label, id }) => ({ type, label, id })),
  };
}

async function gatherPublicFallbackPlaces(resolved, cookie, signal) {
  const gamesPerSource = await mapWithConcurrency(
    resolved.sources || [],
    5,
    (source) => creatorGames(source.type, source.id, "", fetch, {
      accessFilters: [null],
      includeCookie: false,
      maxPages: 10,
      signal,
    }).catch(() => {
      throwIfAborted(signal);
      return [];
    })
  );
  throwIfAborted(signal);
  const seenPlaces = new Set(resolved.places.map((place) => place.id));
  const seenUniverses = new Set(resolved.universes.map((universe) => String(universe.universeId)));
  const rootPlacesPerSource = [];
  const addedUniverses = [];

  for (let index = 0; index < (resolved.sources || []).length; index++) {
    const source = resolved.sources[index];
    const games = gamesPerSource[index] || [];
    const rootPlaces = [];

    for (const game of games) {
      const universeKey = String(game.universeId);
      if (!seenUniverses.has(universeKey)) {
        seenUniverses.add(universeKey);
        const universe = {
          universeId: game.universeId,
          name: game.name,
          rootPlaceId: game.rootPlaceId ? String(game.rootPlaceId) : null,
          source: source.label,
          sourceType: source.type,
          sourceId: source.id,
        };
        resolved.universes.push(universe);
        addedUniverses.push(universe);
      }

      if (game.rootPlaceId && !seenPlaces.has(String(game.rootPlaceId))) {
        seenPlaces.add(String(game.rootPlaceId));
        rootPlaces.push({
          id: String(game.rootPlaceId),
          game: game.name,
          source: source.label,
          sourceType: source.type,
          sourceId: source.id,
          root: true,
        });
      }
    }
    rootPlacesPerSource.push(rootPlaces);
  }

  const fallbackPlaces = rootPlacesPerSource.flat();
  const expanded = await mapWithConcurrency(
    addedUniverses,
    10,
    async (universe) => ({
      universe,
      places: await universePlaces(universe.universeId, cookie, fetch, signal),
    })
  );
  for (const { universe, places } of expanded) {
    for (const place of places) {
      if (place.id === universe.rootPlaceId || seenPlaces.has(place.id)) continue;
      seenPlaces.add(place.id);
      fallbackPlaces.push({
        ...place,
        game: place.name || universe.name,
        source: universe.source,
        sourceType: universe.sourceType,
        sourceId: universe.sourceId,
        root: false,
      });
    }
  }

  resolved.places.push(...fallbackPlaces);
  return fallbackPlaces;
}

async function expandUniverseCandidates(resolved, cookie, signal) {
  throwIfAborted(signal);
  if (!resolved.universes?.length) return resolved;

  const seen = new Set(resolved.places.map((place) => place.id));
  const expanded = await mapWithConcurrency(
    resolved.universes,
    10,
    async (universe) => ({
      universe,
      places: await universePlaces(universe.universeId, cookie, fetch, signal),
    })
  );

  for (const { universe, places } of expanded) {
    for (const place of places) {
      if (place.id === universe.rootPlaceId || seen.has(place.id)) continue;
      seen.add(place.id);
      resolved.places.push({
        ...place,
        game: place.name || universe.name,
        source: universe.source,
        sourceType: universe.sourceType,
        sourceId: universe.sourceId,
        root: false,
      });
    }
  }

  return resolved;
}

/**
 * Identitas cookie hanya dipakai untuk menemukan experience milik akun login;
 * kegagalan endpoint identitas tidak dianggap sebagai validasi cookie.
 */
async function whoAmI(cookie, signal) {
  const headers = { "User-Agent": CLIENT_UA, Cookie: `.ROBLOSECURITY=${cookie}`, Accept: "application/json" };
  const out = { identified: false, userId: null, username: null, groups: [] };
  const authenticated = await json("https://users.roblox.com/v1/users/authenticated", headers, signal).catch(() => null);
  throwIfAborted(signal);
  if (!authenticated?.id) return out;

  out.identified = true;
  out.userId = String(authenticated.id);
  out.username = authenticated.name || authenticated.displayName || null;
  out.groups = await publicUserGroups(out.userId, signal).catch(() => {
    throwIfAborted(signal);
    return [];
  });
  throwIfAborted(signal);
  return out;
}

/* -------------------------- asset metadata ----------------------------- */

const metadataCache = new Map();
const NAME_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_NAME_CACHE_ENTRIES = 1000;

function cacheAssetMetadata(assetId, metadata) {
  const at = Date.now();
  metadataCache.delete(assetId);
  metadataCache.set(assetId, { metadata, at });
  for (const [id, entry] of metadataCache) {
    if (at - entry.at >= NAME_TTL_MS) metadataCache.delete(id);
  }
  while (metadataCache.size > MAX_NAME_CACHE_ENTRIES) {
    metadataCache.delete(metadataCache.keys().next().value);
  }
}

function safeFilename(name) {
  return String(name)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function asciiFilename(filename) {
  return filename
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "_");
}

function attachmentDisposition(filename) {
  return formatAttachmentDisposition(filename, asciiFilename(filename));
}

/**
 * Read public Roblox asset metadata before selecting a place or downloading bytes.
 * The response bytes still determine the file extension.
 */
async function fetchAssetDetails(assetId, signal) {
  throwIfAborted(signal);
  const hit = metadataCache.get(assetId);
  const cacheTtl = hit?.metadata ? NAME_TTL_MS : 30_000;
  if (hit && Date.now() - hit.at < cacheTtl) {
    return hit.metadata;
  }

  try {
    const res = await fetch(`https://economy.roblox.com/v2/assets/${encodeURIComponent(assetId)}/details`, {
      headers: { "User-Agent": CLIENT_UA, Accept: "application/json" },
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(6000)])
        : AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      throwIfAborted(signal);
      if (data && typeof data === "object") {
        const metadata = {
          name: safeFilename(data.Name || "") || null,
          description: typeof data.Description === "string" ? data.Description : "",
          assetTypeId: Number.isInteger(data.AssetTypeId) ? data.AssetTypeId : null,
          creator: data.Creator && typeof data.Creator === "object"
            ? {
              id: data.Creator.Id == null ? null : String(data.Creator.Id),
              targetId: data.Creator.CreatorTargetId == null ? null : String(data.Creator.CreatorTargetId),
              type: typeof data.Creator.CreatorType === "string" ? data.Creator.CreatorType : null,
              name: typeof data.Creator.Name === "string" ? data.Creator.Name : null,
            }
            : null,
        };
        cacheAssetMetadata(assetId, metadata);
        return metadata;
      }
    }
  } catch {
    throwIfAborted(signal);
    /* Metadata is optional; the authorized download attempt can still proceed. */
  }
  cacheAssetMetadata(assetId, null);
  return null;
}

/* ------------------------------- routes ------------------------------- */

/** Cek apakah sebuah place bisa accessed, TANPA download isi file. */
async function probeAsset({ assetId, cookie, placeId, signal }) {
  try {
    const res = await fetch(`${UPSTREAM}?id=${encodeURIComponent(assetId)}`, {
      headers: { "User-Agent": CLIENT_UA, Cookie: `.ROBLOSECURITY=${cookie}`, ...(placeId ? { "Roblox-Place-Id": placeId } : {}) },
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
        : AbortSignal.timeout(TIMEOUT_MS),
    });
    res.body?.cancel().catch(() => {});
    return { status: res.status, ok: res.ok };
  } catch (err) {
    throwIfAborted(signal);
    return { status: err?.name === "AbortError" || err?.name === "TimeoutError" ? 504 : 502, ok: false };
  }
}

async function attemptDownload({ assetId, cookie, placeId, signal, byteBudget }) {
  throwIfAborted(signal);
  try {
    return await fetchAsset({ assetId, cookie, placeId, signal, ...byteBudget });
  } catch (err) {
    throwIfAborted(signal);
    return {
      ok: false,
      status: err?.name === "AbortError" || err?.name === "TimeoutError" ? 504 : 502,
      message: err?.name === "AbortError" || err?.name === "TimeoutError"
        ? `Roblox tidak merespons dalam ${TIMEOUT_MS / 1000}s`
        : "Gagal menghubungi Roblox",
      code: err?.name === "AbortError" || err?.name === "TimeoutError" ? "TIMEOUT" : "UPSTREAM_UNREACHABLE",
    };
  }
}

/**
 * Probe kandidat secara paralel, lalu verifikasi yang lolos dengan unduhan
 * penuh. Bila unduhan penuh ditolak, lanjutkan ke kandidat berikutnya.
 */
async function downloadFromPlaces(assetId, cookie, places, batchSize = 10, signal, byteBudget) {
  let lastAttempt = null;

  for (let i = 0; i < places.length; i += batchSize) {
    throwIfAborted(signal);
    const batch = places.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((place) => probeAsset({ assetId, cookie, placeId: place.id, signal }))
    );

    for (let j = 0; j < batch.length; j++) {
      if (!results[j].ok) continue;
      const result = await attemptDownload({ assetId, cookie, placeId: batch[j].id, signal, byteBudget });
      lastAttempt = { placeId: batch[j].id, result };
      lastAttempt.place = batch[j];
      if (result.ok || result.status === 429 || result.status === 413) return lastAttempt;
    }

    // 429 = kena rate limit Roblox, lanjutkan cuma memperburuk
    if (results.some((r) => r.status === 429)) return lastAttempt;
  }

  if (lastAttempt) return lastAttempt;
  if (!places.length) return null;

  const last = places[places.length - 1];
  return {
    placeId: last.id,
    result: await attemptDownload({ assetId, cookie, placeId: last.id, signal, byteBudget }),
    place: last,
  };
}

async function handleDownload(req, res, cachedAssetDetails = null, signal, byteBudget) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.status || 400, { error: err.message });
  }

  const assetId = sanitizeAssetId(body.assetId);
  if (!assetId) return sendJson(res, 400, { error: "Asset ID tidak valid" });
  throwIfAborted(signal);

  const cookieRaw = body.cookie ?? "";
  const cookie = normalizeCookie(cookieRaw).value;
  const explicitPlace = sanitizeAssetId(body.placeId) || "";
  const rawPlaceIdHints = body.placeIdHints ?? [];
  if (!Array.isArray(rawPlaceIdHints) || rawPlaceIdHints.length > 50
    || rawPlaceIdHints.some((id) => typeof id !== "string" || !/^\d{1,20}$/.test(id))) {
    return sendJson(res, 400, { error: "Daftar Place ID hint tidak valid", code: "INVALID_PLACE_ID_HINTS" });
  }
  const placeIdHints = [...new Set(rawPlaceIdHints)];
  if (!cookie) {
    return sendJson(res, 400, { error: "Cookie .ROBLOSECURITY kosong - wajib untuk asset privat" });
  }

  const started = Date.now();
  const assetDetails = cachedAssetDetails || await fetchAssetDetails(assetId, signal);
  throwIfAborted(signal);
  let result;
  let usedPlace = explicitPlace;
  let auto = null;

  if (explicitPlace) {
    result = await attemptDownload({ assetId, cookie, placeId: explicitPlace, signal, byteBudget });
  }

  // This reader only tries hints supplied by the server; it owns no cross-asset cache.
  if (!result?.ok && result?.status !== 413) {
    if (!explicitPlace && !result?.ok) {
      result = await attemptDownload({ assetId, cookie, placeId: "", signal, byteBudget });
    }
    if (!result?.ok) {
      const hintedPlaces = [...new Set(placeIdHints)]
        .filter((placeId) => placeId !== explicitPlace)
        .map((id) => ({ id }));
      const hintedDownload = await downloadFromPlaces(assetId, cookie, hintedPlaces, 10, signal, byteBudget);
      if (hintedDownload) {
        result = hintedDownload.result;
        result.place = hintedDownload.place;
        usedPlace = hintedDownload.placeId;
      }
    }
  }

  // Search every account/group experience visible to the authenticated session,
  // including every place inside each discovered universe.
  if (!result?.ok && result?.status !== 413) {
    let resolved = await gatherCandidates(assetId, cookie, assetDetails, signal);
    resolved = await expandUniverseCandidates(resolved, cookie, signal);
    let downloaded = await downloadFromPlaces(assetId, cookie, resolved.places, 10, signal, byteBudget);
    auto = {
      asset: resolved.assetMeta?.name || null,
      assetTypeId: resolved.assetMeta?.assetTypeId ?? null,
      user: resolved.user?.identified ? resolved.user.username : "(tidak teridentifikasi)",
      candidates: resolved.places.length,
      groups: resolved.sources
        .filter((source) => source.type === "Group")
        .map((source) => ({
          name: source.label,
          experiences: resolved.universes.filter((universe) => universe.source === source.label).length,
        })),
      experiences: resolved.universes.length,
    };
    if (downloaded) {
      result = downloaded.result;
      result.place = downloaded.place;
      usedPlace = downloaded.placeId;
    }
    if (!result?.ok) {
      const fallbackPlaces = await gatherPublicFallbackPlaces(resolved, cookie, signal);
      auto.publicFallbackCandidates = fallbackPlaces.length;
      downloaded = await downloadFromPlaces(assetId, cookie, fallbackPlaces, 10, signal, byteBudget);
      auto.candidates = resolved.places.length;
      auto.experiences = resolved.universes.length;
      auto.groups = resolved.sources
        .filter((source) => source.type === "Group")
        .map((source) => ({
          name: source.label,
          experiences: resolved.universes.filter((universe) => universe.source === source.label).length,
        }));
      if (downloaded) {
        result = downloaded.result;
        result.place = downloaded.place;
        usedPlace = downloaded.placeId;
      }
    }
  }

  console.log(
    JSON.stringify({
      ip: "vercel", assetId,
      metadataAvailable: Boolean(assetDetails),
      assetTypeId: assetDetails?.assetTypeId ?? null,
      creatorType: assetDetails?.creator?.type ?? null,
      creatorId: assetDetails?.creator?.targetId || assetDetails?.creator?.id || null,
      placeId: usedPlace || null,
      cookieFixed: normalizeCookie(cookieRaw).note,
      auto,
      ok: Boolean(result?.ok),
      status: result?.status,
      ms: Date.now() - started,
    })
  );

  if (!result?.ok) {
    if (result?.status === 403) {
      const assetTypeId = auto?.assetTypeId ?? assetDetails?.assetTypeId;
      if (assetTypeId === 24) {
        return sendJson(res, 403, {
          error: "Roblox menolak akses ke asset ini. Periksa cookie dan Place ID, lalu pastikan asset sudah diizinkan untuk experience tersebut.",
          code: result.code,
          discovery: {
            user: auto?.user,
            experiences: auto?.experiences || 0,
            candidatePlaces: auto?.candidates || 0,
            publicFallbackPlacesChecked: auto?.publicFallbackCandidates || 0,
            groupsChecked: auto?.groups?.length || 0,
          },
        });
      }
      return sendJson(res, 403, {
        error: "Roblox menolak akses ke asset ini. Periksa cookie dan Place ID, lalu pastikan asset sudah diizinkan untuk experience tersebut.",
        code: result.code,
        ...(auto ? {
          discovery: {
            candidatePlaces: auto.candidates,
            experiencesChecked: auto.experiences,
            publicFallbackPlacesChecked: auto.publicFallbackCandidates || 0,
            suppliedPlaceHints: placeIdHints.length,
            accountAndGroupExperiencesChecked: true,
            globalCollaboratorPermissionLookupAvailable: false,
          },
        } : {}),
      });
    }
    if (!explicitPlace && !usedPlace) {
      return sendJson(res, result?.status || 404, {
        error: "Gagal auto-detect Place ID. Creator's game belum ketemu — isi Place ID manual.",
        code: result?.code || "NO_PLACE",
      });
    }
    return sendJson(res, result?.status || 502, {
      error: result?.message || "Unduhan gagal tanpa respons dari Roblox.",
      code: result?.code || "DOWNLOAD_FAILED",
    });
  }

  const assetInfo = assetDetails || { name: null, assetTypeId: null };
  const assetCreatorType = assetInfo.creator?.type;
  const assetCreatorId = assetCreatorType === "Group"
    ? assetInfo.creator.targetId || assetInfo.creator.id
    : assetInfo.creator?.id;
  const extension = resolveAssetExtension(result.buffer, assetInfo.assetTypeId);
  const filename = `${assetInfo.name || assetId}.${extension}`;
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/octet-stream",
    "Content-Disposition": attachmentDisposition(filename),
    "Content-Length": result.buffer.length,
    "X-Asset-Filename": asciiFilename(filename),
    "X-Asset-Name": asciiFilename(assetInfo.name || assetId),
    "X-Place-Id": usedPlace || "",
    ...(assetCreatorType ? { "X-Asset-Creator-Type": assetCreatorType } : {}),
    ...(assetCreatorId ? { "X-Asset-Creator-Id": assetCreatorId } : {}),
    ...(result.place?.sourceType ? { "X-Place-Source-Type": result.place.sourceType } : {}),
    ...(result.place?.sourceId ? { "X-Place-Source-Id": result.place.sourceId } : {}),
    ...(assetInfo.assetTypeId !== null ? { "X-Asset-Type-Id": String(assetInfo.assetTypeId) } : {}),
    "Cache-Control": "no-store",
  });
  res.end(result.buffer);
}

export async function getAssetMetadataForServerless(assetId, { signal } = {}) {
  const normalizedId = sanitizeAssetId(assetId);
  if (!normalizedId) throw new TypeError("Asset ID must contain only digits.");
  return fetchAssetDetails(normalizedId, signal);
}

export async function downloadAssetForServerless({
  assetId,
  cookie,
  placeId = "",
  placeIdHints = [],
  assetDetails = null,
  signal,
  acquireAssetBudget,
  reserveBytes,
  releaseBytes,
}) {
  const body = Buffer.from(JSON.stringify({ assetId, cookie, placeId, placeIdHints }));
  const chunks = [];
  const headers = {};
  let statusCode = 200;
  const req = Readable.from([body]);
  const res = {
    headersSent: false,
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = String(value);
    },
    writeHead(status, responseHeaders = {}) {
      statusCode = status;
      Object.assign(headers, Object.fromEntries(
        Object.entries(responseHeaders).map(([name, value]) => [name.toLowerCase(), String(value)]),
      ));
      this.headersSent = true;
      return this;
    },
    end(value) {
      if (value !== undefined) chunks.push(Buffer.isBuffer(value) ? value : Buffer.from(value));
      this.writableEnded = true;
      return this;
    },
  };

  await handleDownload(req, res, assetDetails, signal, {
    acquireAssetBudget,
    reserveBytes,
    releaseBytes,
  });
  return { statusCode, headers, body: Buffer.concat(chunks) };
}
