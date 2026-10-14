'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
    createNeonPlaceCache,
    MAX_CACHED_PLACE_HINTS,
    MAX_CREATOR_PLACE_HINTS,
    MAX_SHARED_PLACE_HINTS,
} = require('../pipeline/neon-place-cache');

function createMockNeon() {
    const rows = [];
    const calls = [];
    let sequence = 0;
    const client = {
        async query(query, params = [], options) {
            calls.push({ query, params, options });
            if (query.includes('CREATE SEQUENCE') || query.includes('CREATE TABLE')
                || query.includes('CREATE INDEX')) return [];
            if (query.includes('SELECT place_id FROM place_id_hints')) {
                const [scopeType, scopeId, limit] = params;
                return rows
                    .filter((row) => row.scopeType === scopeType && row.scopeId === scopeId)
                    .sort((left, right) => right.seenAt - left.seenAt
                        || right.placeId.localeCompare(left.placeId))
                    .slice(0, limit)
                    .map((row) => ({ place_id: row.placeId }));
            }
            if (query.includes('INSERT INTO place_id_hints')) {
                const [scopeType, scopeId, placeId] = params;
                sequence += 1;
                const existing = rows.find((row) => row.scopeType === scopeType
                    && row.scopeId === scopeId && row.placeId === placeId);
                if (existing) existing.seenAt = sequence;
                else rows.push({ scopeType, scopeId, placeId, seenAt: sequence });
                return [];
            }
            if (query.includes('DELETE FROM place_id_hints')) {
                const [scopeType, scopeId, limit] = params;
                const keep = rows
                    .filter((row) => row.scopeType === scopeType && row.scopeId === scopeId)
                    .sort((left, right) => right.seenAt - left.seenAt
                        || right.placeId.localeCompare(left.placeId))
                    .slice(0, limit);
                const keepIds = new Set(keep.map((row) => row.placeId));
                for (let index = rows.length - 1; index >= 0; index -= 1) {
                    const row = rows[index];
                    if (row.scopeType === scopeType && row.scopeId === scopeId
                        && !keepIds.has(row.placeId)) rows.splice(index, 1);
                }
                return [];
            }
            throw new Error(`Unexpected Neon query: ${query}`);
        },
    };
    return { client, calls, rows };
}

test('stores bounded Place ID hints in Neon for assets, creators, and shared lookup', async () => {
    const mock = createMockNeon();
    let clientCreations = 0;
    const cache = createNeonPlaceCache({
        connectionString: () => 'postgresql://test',
        createClient: () => {
            clientCreations += 1;
            return mock.client;
        },
    });

    await cache.rememberPlace('12345', '67890', [
        { type: 'User', id: '42' },
        { type: 'Group', id: '99' },
    ]);
    await cache.rememberPlace('12345', '112233');

    assert.deepEqual(await cache.getPlaceHints('12345'), ['112233', '67890']);
    assert.deepEqual(await cache.getCreatorPlaceHints('User', '42'), ['67890']);
    assert.deepEqual(await cache.getCreatorPlaceHints('Group', '99'), ['67890']);
    assert.deepEqual(await cache.getRecentPlaceHints(), ['112233', '67890']);
    assert.equal(clientCreations, 1);
    assert.ok(mock.calls.every(({ options }) => options?.fetchOptions?.signal instanceof AbortSignal));
    assert.equal(mock.calls.filter(({ query }) => query.includes('CREATE SEQUENCE')).length, 1);
    assert.equal(mock.calls.filter(({ query }) => query.includes('CREATE TABLE')).length, 1);
    assert.equal(mock.calls.filter(({ query }) => query.includes('CREATE INDEX')).length, 1);
});

test('caps each asset, creator, and shared hint list', async () => {
    const mock = createMockNeon();
    const cache = createNeonPlaceCache({
        connectionString: () => 'postgresql://test',
        createClient: () => mock.client,
    });

    for (let placeId = 1; placeId <= MAX_CACHED_PLACE_HINTS + 2; placeId += 1) {
        await cache.rememberPlace('12345', String(placeId), [{ type: 'Group', id: '99' }]);
    }
    assert.deepEqual(await cache.getPlaceHints('12345'), [
        '12', '11', '10', '9', '8', '7', '6', '5', '4', '3',
    ]);

    for (let placeId = 1; placeId <= MAX_CREATOR_PLACE_HINTS + 2; placeId += 1) {
        await cache.rememberPlace(String(placeId + 1000), String(placeId), [
            { type: 'Group', id: '99' },
        ]);
    }
    assert.equal((await cache.getCreatorPlaceHints('Group', '99')).length, MAX_CREATOR_PLACE_HINTS);

    for (let placeId = 1; placeId <= MAX_SHARED_PLACE_HINTS + 2; placeId += 1) {
        const uniqueId = String(placeId + 20_000);
        await cache.rememberPlace(uniqueId, uniqueId);
    }
    assert.equal((await cache.getRecentPlaceHints()).length, MAX_SHARED_PLACE_HINTS);
    assert.deepEqual((await cache.getRecentPlaceHints()).slice(0, 2), ['20502', '20501']);
});

test('requires DATABASE_URL and rejects malformed IDs and creator types', async () => {
    const missingDatabase = createNeonPlaceCache({ connectionString: () => '' });
    await assert.rejects(() => missingDatabase.getRecentPlaceHints(), /DATABASE_URL/);

    const cache = createNeonPlaceCache({
        connectionString: () => 'postgresql://test',
        createClient: () => createMockNeon().client,
    });
    await assert.rejects(() => cache.rememberPlace('../bad', '1'), /Asset ID/);
    await assert.rejects(() => cache.rememberPlace('12345', '1/2'), /Place ID/);
    await assert.rejects(() => cache.getCreatorPlaceHints('Other', '99'), /Creator type/);
});
