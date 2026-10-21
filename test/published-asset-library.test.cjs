'use strict';

const assert = require('node:assert/strict');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
    clearPublishedAssets,
    listPublishedAssets,
    recordPublishedAssets,
    removePublishedAssets,
    suggestPublishedOrganization,
    updatePublishedAsset,
} = require('../electron/published-asset-library.cjs');

async function createLibrary(t) {
    const folder = await mkdtemp(path.join(os.tmpdir(), '3zane-published-library-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    return path.join(folder, 'state', 'published-assets.json');
}

function publishedAsset(assetId, overrides = {}) {
    return {
        assetId,
        name: `Asset ${assetId}`,
        assetType: 'Animation',
        creatorType: 'group',
        creatorId: '7788',
        creatorName: 'Example Group',
        originalAssetId: '12345',
        originalName: 'Source animation',
        createdAt: '2026-10-21T12:00:00.000Z',
        operationId: `operation_${assetId}`,
        moderationState: 'MODERATION_STATE_REVIEWING',
        ...overrides,
    };
}

test('records confirmed publishes, preserves organization, and sorts newest first', async (t) => {
    const filePath = await createLibrary(t);
    await recordPublishedAssets(filePath, [publishedAsset('701', { playbackSpeed: 0.4 })]);
    await updatePublishedAsset(filePath, '701', { folder: 'Animations', tags: ['drink', 'coffee'] });
    await recordPublishedAssets(filePath, [
        publishedAsset('702', { createdAt: '2026-10-22T12:00:00.000Z' }),
        publishedAsset('701', { name: 'Renamed by Roblox' }),
    ]);

    const assets = await listPublishedAssets(filePath);
    assert.deepEqual(assets.map((asset) => asset.assetId), ['702', '701']);
    assert.equal(assets[1].name, 'Renamed by Roblox');
    assert.equal(assets[1].playbackSpeed, 0.4);
    assert.equal(assets[1].folder, 'Animations');
    assert.deepEqual(assets[1].tags, ['drink', 'coffee']);
});

test('preserves playlist collection metadata for the Collections export preset', async (t) => {
    const filePath = await createLibrary(t);
    await recordPublishedAssets(filePath, [publishedAsset('7501', {
        assetType: 'Audio',
        playbackSpeed: 0.47,
        collectionName: 'Playlist 1',
        collectionImageId: '105553763321064',
        collectionTrackImageId: '105553763321064',
        collectionTrackName: 'Epic 20 Minute Mix',
        collectionTrackKey: '1:1',
        collectionPartIndex: 2,
        collectionPartCount: 5,
    })]);

    const [asset] = await listPublishedAssets(filePath);
    assert.equal(asset.collectionName, 'Playlist 1');
    assert.equal(asset.collectionImageId, '105553763321064');
    assert.equal(asset.collectionTrackImageId, '105553763321064');
    assert.equal(asset.collectionTrackName, 'Epic 20 Minute Mix');
    assert.equal(asset.collectionTrackKey, '1:1');
    assert.equal(asset.collectionPartIndex, 2);
    assert.equal(asset.collectionPartCount, 5);
    assert.equal(asset.playbackSpeed, 0.47);
});

test('serializes concurrent writes and removes only selected local records', async (t) => {
    const filePath = await createLibrary(t);
    await Promise.all([
        recordPublishedAssets(filePath, [publishedAsset('801')]),
        recordPublishedAssets(filePath, [publishedAsset('802')]),
        recordPublishedAssets(filePath, [publishedAsset('803')]),
    ]);
    const remaining = await removePublishedAssets(filePath, ['802']);
    assert.deepEqual(remaining.map((asset) => asset.assetId).sort(), ['801', '803']);
    assert.equal(JSON.parse(await readFile(filePath, 'utf8')).assets.length, 2);
});

test('clears all local published records for a new download batch', async (t) => {
    const filePath = await createLibrary(t);
    await recordPublishedAssets(filePath, [
        publishedAsset('811'),
        publishedAsset('812'),
        publishedAsset('813'),
    ]);

    assert.equal(await clearPublishedAssets(filePath), 3);
    assert.deepEqual(await listPublishedAssets(filePath), []);
    assert.deepEqual(JSON.parse(await readFile(filePath, 'utf8')).assets, []);
    assert.equal(await clearPublishedAssets(filePath), 0);
});

test('rejects invalid records and library organization updates', async (t) => {
    const filePath = await createLibrary(t);
    await assert.rejects(recordPublishedAssets(filePath, [publishedAsset('bad')]), /asset ID is invalid/i);
    await assert.rejects(recordPublishedAssets(filePath, [publishedAsset('902', { playbackSpeed: '0.4' })]), /playback speed is invalid/i);
    await assert.rejects(recordPublishedAssets(filePath, [publishedAsset('903', { collectionImageId: 'invalid' })]), /collection image ID is invalid/i);
    await assert.rejects(recordPublishedAssets(filePath, [publishedAsset('904', { collectionPartIndex: 3, collectionPartCount: 2 })]), /collection part information is invalid/i);
    await recordPublishedAssets(filePath, [publishedAsset('901')]);
    await assert.rejects(updatePublishedAsset(filePath, '901', { folder: 'x'.repeat(81), tags: [] }), /folder is invalid/i);
    await assert.rejects(updatePublishedAsset(filePath, '901', { folder: '', tags: ['x'.repeat(41)] }), /tag is invalid/i);
    await assert.rejects(updatePublishedAsset(filePath, '999', { folder: '', tags: [] }), /not found/i);
});

test('suggests asset type, category, and playback speed organization', () => {
    assert.deepEqual(suggestPublishedOrganization('Audio', 'Don Toliver - Donny Darko', 0.4), {
        folder: 'Audio',
        tags: ['audio', 'speed-040'],
    });
    assert.deepEqual(suggestPublishedOrganization('Animation', 'Party dance emote', undefined), {
        folder: 'Animation',
        tags: ['animation', 'dance'],
    });
    assert.throws(() => suggestPublishedOrganization('unknown', 'Item', undefined), /asset type is invalid/i);
});

test('does not overwrite a malformed library file', async (t) => {
    const filePath = await createLibrary(t);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, '{broken');
    await assert.rejects(recordPublishedAssets(filePath, [publishedAsset('1001')]), /library is invalid/i);
    assert.equal(await readFile(filePath, 'utf8'), '{broken');
});
