'use strict';

const MAX_CACHED_PLACE_HINTS = 10;
const CACHE_PATH_PREFIX = 'place-hints';

function validateId(value, label) {
    const id = String(value ?? '');
    if (!/^\d{1,30}$/.test(id)) throw new TypeError(`${label} must contain only digits.`);
    return id;
}

function createVercelBlobPlaceCache({ loadBlobSdk = () => import('@vercel/blob'), now = Date.now } = {}) {
    async function readHints(pathname) {
        const { get } = await loadBlobSdk();
        const result = await get(pathname, { access: 'private', useCache: false });
        if (!result) return [];
        if (result.statusCode !== 200 || !result.stream || !result.blob?.etag) {
            throw new Error(`Vercel Blob returned an unexpected response while reading ${pathname}.`);
        }
        const payload = await new Response(result.stream).json();
        if (!payload || payload.version !== 1 || !Array.isArray(payload.hints)
            || payload.hints.some((entry) => !entry || typeof entry.placeId !== 'string'
                || !/^\d{1,30}$/.test(entry.placeId) || !Number.isSafeInteger(entry.seenAt))) {
            throw new Error(`Vercel Blob cache entry ${pathname} has an invalid format.`);
        }
        return payload.hints
            .sort((left, right) => right.seenAt - left.seenAt)
            .slice(0, MAX_CACHED_PLACE_HINTS);
    }

    function pathnameFor(assetId) {
        return `${CACHE_PATH_PREFIX}/${validateId(assetId, 'Asset ID')}.json`;
    }

    return {
        async getPlaceHints(assetId) {
            const hints = await readHints(pathnameFor(assetId));
            return hints.map((entry) => entry.placeId);
        },

        async rememberPlace(assetId, placeId) {
            const pathname = pathnameFor(assetId);
            const normalizedPlaceId = validateId(placeId, 'Place ID');
            const existing = await readHints(pathname);
            const updated = [
                { placeId: normalizedPlaceId, seenAt: now() },
                ...existing.filter((entry) => entry.placeId !== normalizedPlaceId),
            ].slice(0, MAX_CACHED_PLACE_HINTS);
            const { put } = await loadBlobSdk();
            await put(pathname, JSON.stringify({ version: 1, hints: updated }), {
                access: 'private',
                addRandomSuffix: false,
                allowOverwrite: true,
                contentType: 'application/json; charset=utf-8',
            });
        },
    };
}

module.exports = { createVercelBlobPlaceCache, MAX_CACHED_PLACE_HINTS };
