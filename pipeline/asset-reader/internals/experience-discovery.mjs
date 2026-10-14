const CLIENT_UA = "Roblox/WinInet";
const LOOKUP_TIMEOUT = 8000;
const ACCESS_FILTERS = ["1", "2", "3"];

async function fetchJson(fetchImpl, url, cookie, signal) {
  const headers = {
    "User-Agent": CLIENT_UA,
    Accept: "application/json",
    ...(cookie ? { Cookie: `.ROBLOSECURITY=${cookie}` } : {}),
  };
  const response = await fetchImpl(url, {
    headers,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(LOOKUP_TIMEOUT)])
      : AbortSignal.timeout(LOOKUP_TIMEOUT),
  });
  if (!response.ok) return null;
  return response.json().catch(() => null);
}

export async function creatorGames(
  creatorType,
  creatorId,
  cookie,
  fetchImpl = fetch,
  { accessFilters = ACCESS_FILTERS, includeCookie = true, maxPages = Infinity, signal } = {},
) {
  const kind = creatorType === "Group" ? "groups" : "users";
  const out = [];
  const seenGames = new Set();

  for (const accessFilter of accessFilters) {
    let cursor = "";
    const seenCursors = new Set();
    let pagesRead = 0;

    while (pagesRead < maxPages) {
      const url = new URL(`https://games.roblox.com/v2/${kind}/${creatorId}/games`);
      if (accessFilter !== null) url.searchParams.set("accessFilter", accessFilter);
      url.searchParams.set("limit", "50");
      url.searchParams.set("sortOrder", "Asc");
      if (cursor) url.searchParams.set("cursor", cursor);

      let data;
      try {
        data = await fetchJson(fetchImpl, url, includeCookie ? cookie : "", signal);
      } catch {
        if (signal?.aborted) throw signal.reason;
        break;
      }
      if (!data) break;
      pagesRead += 1;

      for (const game of data.data || []) {
        const universeId = game.id;
        if (!universeId || seenGames.has(String(universeId))) continue;
        seenGames.add(String(universeId));
        const rootId = typeof game.rootPlace === "object" ? game.rootPlace.id : game.rootPlace;
        out.push({ universeId, name: game.name || "", rootPlaceId: rootId || null });
      }

      cursor = data.nextPageCursor;
      if (!cursor) break;
      if (seenCursors.has(cursor)) {
        console.error(`[ROBLOX DOWNLOAD] Repeated game pagination cursor for ${kind}/${creatorId} (accessFilter=${accessFilter}); stopping this filter.`);
        break;
      }
      seenCursors.add(cursor);
    }
  }
  return out;
}

export async function universePlaces(universeId, cookie, fetchImpl = fetch, signal) {
  try {
    const data = await fetchJson(
      fetchImpl,
      `https://develop.roblox.com/v1/universes/${universeId}/places`,
      cookie,
      signal,
    );
    return (data?.data || []).map((place) => ({ id: String(place.id), name: place.name || "" }));
  } catch {
    if (signal?.aborted) throw signal.reason;
    return [];
  }
}
