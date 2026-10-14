import assert from "node:assert/strict";
import test from "node:test";
import { creatorGames, universePlaces } from "../pipeline/asset-reader/internals/experience-discovery.mjs";

test("lists account-owned experience pages with the authenticated session", async () => {
  const requests = [];
  const fetchImpl = async (url, options) => {
    const parsedUrl = new URL(url);
    requests.push({ url: parsedUrl, options });
    const filter = parsedUrl.searchParams.get("accessFilter");
    const cursor = parsedUrl.searchParams.get("cursor");
    const page = filter === "1" && !cursor
      ? { data: [{ id: 10, name: "Map One", rootPlace: { id: 100 } }], nextPageCursor: "next" }
      : filter === "1"
        ? { data: [{ id: 20, name: "Map Two", rootPlace: { id: 200 } }], nextPageCursor: null }
        : filter === "2"
          ? { data: [{ id: 10, name: "Map One duplicate", rootPlace: { id: 100 } }], nextPageCursor: null }
          : { data: [{ id: 30, name: "Private Map", rootPlace: { id: 300 } }], nextPageCursor: null };
    return { ok: true, json: async () => page };
  };

  const games = await creatorGames("User", "7", "test-cookie", fetchImpl);

  assert.deepEqual(games, [
    { universeId: 10, name: "Map One", rootPlaceId: 100 },
    { universeId: 20, name: "Map Two", rootPlaceId: 200 },
    { universeId: 30, name: "Private Map", rootPlaceId: 300 },
  ]);
  assert.equal(requests.length, 4);
  for (const { url, options } of requests) {
    assert.equal(url.searchParams.get("limit"), "50");
    assert.equal(options.headers.Cookie, ".ROBLOSECURITY=test-cookie");
  }
  assert.deepEqual(
    [...new Set(requests.map(({ url }) => url.searchParams.get("accessFilter")))],
    ["1", "2", "3"],
  );
  assert.equal(requests[1].url.searchParams.get("cursor"), "next");
});

test("lists group experiences and expands every place using the same session", async () => {
  const requests = [];
  const fetchImpl = async (url, options) => {
    const parsedUrl = new URL(url);
    requests.push({ url: parsedUrl, options });
    if (parsedUrl.pathname.endsWith("/places")) {
      return {
        ok: true,
        json: async () => ({ data: [{ id: 301, name: "Sub-place" }] }),
      };
    }
    return {
      ok: true,
      json: async () => parsedUrl.searchParams.get("accessFilter") === "1"
        ? { data: [{ id: 30, name: "Group Map", rootPlace: 300 }], nextPageCursor: null }
        : { data: [], nextPageCursor: null },
    };
  };

  const games = await creatorGames("Group", "8", "test-cookie", fetchImpl);
  const places = await universePlaces("30", "test-cookie", fetchImpl);

  assert.deepEqual(games, [{ universeId: 30, name: "Group Map", rootPlaceId: 300 }]);
  assert.deepEqual(places, [{ id: "301", name: "Sub-place" }]);
  assert.match(requests[0].url.pathname, /\/v2\/groups\/8\/games$/);
  assert.equal(requests[0].url.searchParams.get("accessFilter"), "1");
  assert.match(requests.at(-1).url.pathname, /\/v1\/universes\/30\/places$/);
  assert.ok(requests.every(({ options }) => options.headers.Cookie === ".ROBLOSECURITY=test-cookie"));
});

test("supports bounded public discovery without access filters or an account cookie", async () => {
  const requests = [];
  const fetchImpl = async (url, options) => {
    const parsedUrl = new URL(url);
    requests.push({ url: parsedUrl, options });
    const page = parsedUrl.searchParams.get("cursor")
      ? { data: [{ id: 20, name: "Public Map Two", rootPlace: { id: 200 } }], nextPageCursor: null }
      : { data: [{ id: 10, name: "Public Map One", rootPlace: { id: 100 } }], nextPageCursor: "next" };
    return { ok: true, json: async () => page };
  };

  const games = await creatorGames("User", "7", "must-not-be-sent", fetchImpl, {
    accessFilters: [null],
    includeCookie: false,
    maxPages: 2,
  });

  assert.deepEqual(games, [
    { universeId: 10, name: "Public Map One", rootPlaceId: 100 },
    { universeId: 20, name: "Public Map Two", rootPlaceId: 200 },
  ]);
  assert.equal(requests.length, 2);
  assert.ok(requests.every(({ url }) => !url.searchParams.has("accessFilter")));
  assert.ok(requests.every(({ options }) => !("Cookie" in options.headers)));
  assert.equal(requests[1].url.searchParams.get("cursor"), "next");
});

test("propagates cancellation through experience discovery requests", async () => {
  const controller = new AbortController();
  const cancellation = new DOMException("Cancelled by user.", "AbortError");
  controller.abort(cancellation);
  const fetchImpl = async (_url, { signal }) => {
    assert.equal(signal.aborted, true);
    throw signal.reason;
  };

  await assert.rejects(
    creatorGames("User", "7", "cookie", fetchImpl, { signal: controller.signal }),
    (error) => error === cancellation,
  );
  await assert.rejects(
    universePlaces("10", "cookie", fetchImpl, controller.signal),
    (error) => error === cancellation,
  );
});
