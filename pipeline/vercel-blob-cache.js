'use strict';

const MAX_CACHED_PLACE_HINTS = 10;
const MAX_SHARED_PLACE_HINTS = 500;
const MAX_CREATOR_PLACE_HINTS = 100;
const CACHE_PATH_PREFIX = 'place-hints';
const SHARED_HINTS_PATH = `${CACHE_PATH_PREFIX}/recent.json`;
const CREATOR_CACHE_PREFIX = 'creator-hints';

function validateId(value, label) {
    const id = String(value ?? '');
    if (!/^\d{1,30}$/.test(id)) throw new TypeError(`${label} must contain only digits.`);
    return id;
}

function createVercelBlobPlaceCache({
    loadBlobSdk = () => import('@vercel/blob'),
    readWriteToken = () => process.env.BLOB_READ_WRITE_TOKEN || '',
    now = Date.now,
} = {}) {
    function withBlobCredentials(options) {
        const token = readWriteToken();
        return token ? { ...options, token } : options;
    }

    async function readHints(pathname, limit = MAX_CACHED_PLACE_HINTS) {
        const { get } = await loadBlobSdk();
        const result = await get(pathname, withBlobCredentials({ access: 'private', useCache: false }));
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
            .slice(0, limit);
    }

    async function writeHints(pathname, hints) {
        const { put } = await loadBlobSdk();
        await put(pathname, JSON.stringify({ version: 1, hints }), {
            ...withBlobCredentials({}),
            access: 'private',
            addRandomSuffix: false,
            allowOverwrite: true,
            contentType: 'application/json; charset=utf-8',
        });
    }

    function addHint(hints, placeId, seenAt) {
        return [
            { placeId, seenAt },
            ...hints.filter((entry) => entry.placeId !== placeId),
        ].slice(0, MAX_CACHED_PLACE_HINTS);
    }

    function pathnameFor(assetId) {
        return `${CACHE_PATH_PREFIX}/${validateId(assetId, 'Asset ID')}.json`;
    }

    function creatorPathnameFor(creatorType, creatorId) {
        if (creatorType !== 'User' && creatorType !== 'Group') {
            throw new TypeError('Creator type must be User or Group.');
        }
        return `${CREATOR_CACHE_PREFIX}/${creatorType}/${validateId(creatorId, 'Creator ID')}.json`;
    }

    return {
        async getPlaceHints(assetId) {
            const hints = await readHints(pathnameFor(assetId));
            return hints.map((entry) => entry.placeId);
        },

        async getCreatorPlaceHints(creatorType, creatorId) {
            const hints = await readHints(creatorPathnameFor(creatorType, creatorId), MAX_CREATOR_PLACE_HINTS);
            return hints.map((entry) => entry.placeId);
        },

        async getRecentPlaceHints() {
            const hints = await readHints(SHARED_HINTS_PATH, MAX_SHARED_PLACE_HINTS);
            return hints.map((entry) => entry.placeId);
        },

        async rememberPlace(assetId, placeId, creators = []) {
            const pathname = pathnameFor(assetId);
            const normalizedPlaceId = validateId(placeId, 'Place ID');
            const seenAt = now();
            const existing = await readHints(pathname);
            await writeHints(pathname, addHint(existing, normalizedPlaceId, seenAt));

            const recent = await readHints(SHARED_HINTS_PATH, MAX_SHARED_PLACE_HINTS);
            const updatedRecent = [
                { placeId: normalizedPlaceId, seenAt },
                ...recent.filter((entry) => entry.placeId !== normalizedPlaceId),
            ].slice(0, MAX_SHARED_PLACE_HINTS);
            await writeHints(SHARED_HINTS_PATH, updatedRecent);

            for (const creator of creators) {
                if (!creator || (creator.type !== 'User' && creator.type !== 'Group')) continue;
                const creatorPathname = creatorPathnameFor(creator.type, creator.id);
                const creatorHints = await readHints(creatorPathname, MAX_CREATOR_PLACE_HINTS);
                const updatedCreatorHints = [
                    { placeId: normalizedPlaceId, seenAt },
                    ...creatorHints.filter((entry) => entry.placeId !== normalizedPlaceId),
                ].slice(0, MAX_CREATOR_PLACE_HINTS);
                await writeHints(creatorPathname, updatedCreatorHints);
            }
        },
    };
}

module.exports = {
    createVercelBlobPlaceCache,
    MAX_CACHED_PLACE_HINTS,
    MAX_SHARED_PLACE_HINTS,
    MAX_CREATOR_PLACE_HINTS,
};
