'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
    createVercelBlobPlaceCache,
    MAX_CACHED_PLACE_HINTS,
    MAX_CREATOR_PLACE_HINTS,
    MAX_SHARED_PLACE_HINTS,
} = require('../pipeline/vercel-blob-cache');

function createMockBlobSdk() {
    const objects = new Map();
    const calls = [];
    return {
        objects,
        calls,
        async get(pathname, options) {
            calls.push(['get', pathname, options]);
            const value = objects.get(pathname);
            if (!value) return null;
            return {
                statusCode: 200,
                stream: new Response(value).body,
                blob: { etag: 'mock-etag' },
            };
        },
        async put(pathname, body, options) {
            calls.push(['put', pathname, options]);
            objects.set(pathname, body);
            return { pathname };
        },
    };
}

test('persists only a private, bounded list of Place ID hints in Vercel Blob', async () => {
    const sdk = createMockBlobSdk();
    let clock = 10;
    const cache = createVercelBlobPlaceCache({
        loadBlobSdk: async () => sdk,
        readWriteToken: () => 'rotated-read-write-token',
        now: () => clock++,
    });

    await cache.rememberPlace('12345', '67890');
    await cache.rememberPlace('12345', '112233');
    await cache.rememberPlace('12345', '67890');

    assert.deepEqual(await cache.getPlaceHints('12345'), ['67890', '112233']);
    const stored = JSON.parse(sdk.objects.get('place-hints/12345.json'));
    assert.deepEqual(stored, {
        version: 1,
        hints: [
            { placeId: '67890', seenAt: 12 },
            { placeId: '112233', seenAt: 11 },
        ],
    });
    const putOptions = sdk.calls.filter(([name]) => name === 'put').map(([, , options]) => options);
    assert.ok(putOptions.every((options) => options.access === 'private'
        && options.addRandomSuffix === false && options.allowOverwrite === true
        && options.token === 'rotated-read-write-token'));
    const getOptions = sdk.calls.filter(([name]) => name === 'get').map(([, , options]) => options);
    assert.ok(getOptions.every((options) => options.access === 'private'
        && options.useCache === false && options.token === 'rotated-read-write-token'));
});

test('uses Vercel OIDC when no read-write token is configured', async () => {
    const sdk = createMockBlobSdk();
    const cache = createVercelBlobPlaceCache({
        loadBlobSdk: async () => sdk,
        readWriteToken: () => '',
    });

    await cache.getPlaceHints('12345');
    assert.deepEqual(sdk.calls[0], [
        'get',
        'place-hints/12345.json',
        { access: 'private', useCache: false },
    ]);
});

test('keeps only the ten most recently successful Place IDs', async () => {
    const sdk = createMockBlobSdk();
    let clock = 1;
    const cache = createVercelBlobPlaceCache({
        loadBlobSdk: async () => sdk,
        now: () => clock++,
    });

    for (let placeId = 1; placeId <= MAX_CACHED_PLACE_HINTS + 2; placeId += 1) {
        await cache.rememberPlace('12345', String(placeId));
    }

    assert.deepEqual(await cache.getPlaceHints('12345'), [
        '12', '11', '10', '9', '8', '7', '6', '5', '4', '3',
    ]);
});

test('shares the five hundred most recent Place IDs across assets and cache instances', async () => {
    const sdk = createMockBlobSdk();
    let clock = 1;
    const firstCache = createVercelBlobPlaceCache({
        loadBlobSdk: async () => sdk,
        now: () => clock++,
    });

    for (let placeId = 1; placeId <= MAX_SHARED_PLACE_HINTS + 2; placeId += 1) {
        await firstCache.rememberPlace(String(placeId + 1000), String(placeId));
    }

    const secondCache = createVercelBlobPlaceCache({ loadBlobSdk: async () => sdk });
    assert.deepEqual(await secondCache.getRecentPlaceHints(), Array.from(
        { length: MAX_SHARED_PLACE_HINTS },
        (_, index) => String(MAX_SHARED_PLACE_HINTS + 2 - index),
    ));
});

test('indexes successful Place IDs by verified user and group creator IDs', async () => {
    const sdk = createMockBlobSdk();
    let clock = 10;
    const cache = createVercelBlobPlaceCache({
        loadBlobSdk: async () => sdk,
        now: () => clock++,
    });

    await cache.rememberPlace('12345', '67890', [
        { type: 'User', id: '42' },
        { type: 'Group', id: '99' },
    ]);

    assert.deepEqual(await cache.getCreatorPlaceHints('User', '42'), ['67890']);
    assert.deepEqual(await cache.getCreatorPlaceHints('Group', '99'), ['67890']);
    assert.equal(sdk.objects.has('creator-hints/User/42.json'), true);
    assert.equal(sdk.objects.has('creator-hints/Group/99.json'), true);
    await assert.rejects(() => cache.getCreatorPlaceHints('Other', '99'), /Creator type/);
});

test('bounds creator Place ID hints to one hundred', async () => {
    const sdk = createMockBlobSdk();
    let clock = 1;
    const cache = createVercelBlobPlaceCache({
        loadBlobSdk: async () => sdk,
        now: () => clock++,
    });

    for (let placeId = 1; placeId <= MAX_CREATOR_PLACE_HINTS + 2; placeId += 1) {
        await cache.rememberPlace(String(placeId + 1000), String(placeId), [
            { type: 'Group', id: '99' },
        ]);
    }

    assert.deepEqual(await cache.getCreatorPlaceHints('Group', '99'), Array.from(
        { length: MAX_CREATOR_PLACE_HINTS },
        (_, index) => String(MAX_CREATOR_PLACE_HINTS + 2 - index),
    ));
});

test('rejects malformed cached data and non-numeric IDs', async () => {
    const sdk = createMockBlobSdk();
    sdk.objects.set('place-hints/12345.json', JSON.stringify({ version: 2, hints: [] }));
    const cache = createVercelBlobPlaceCache({ loadBlobSdk: async () => sdk });

    await assert.rejects(() => cache.getPlaceHints('12345'), /invalid format/);
    await assert.rejects(() => cache.rememberPlace('../bad', '1'), /digits/);
    await assert.rejects(() => cache.rememberPlace('12345', '1/2'), /digits/);
});
