'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { formatPublishedAssetPreset } = require('../public/asset-export.js');

const assets = [
    { name: 'Don Toliver - Donny Darko', assetId: '128455369309040', playbackSpeed: 0.4 },
    { name: 'Allow Sleep Vibe', assetId: '124503154363488' },
];

test('exports Dances preset with named numeric IDs in a Studio-ready return table', () => {
    assert.equal(formatPublishedAssetPreset(assets, 'dances'), `return {
    Dances = {
        { "Don Toliver - Donny Darko", 128455369309040 },
        { "Allow Sleep Vibe", 124503154363488 },
    },
}
`);
});

test('exports Sounds preset with optional PlaybackSpeed values', () => {
    assert.equal(formatPublishedAssetPreset(assets, 'sounds'), `return {
    Sounds = {
        { Name = "Don Toliver - Donny Darko", SoundId = "rbxassetid://128455369309040", PlaybackSpeed = 0.4 },
        { Name = "Allow Sleep Vibe", SoundId = "rbxassetid://124503154363488" },
    },
}
`);
});

test('escapes names and rejects invalid assets and presets', () => {
    assert.match(formatPublishedAssetPreset([{ name: 'Dances "A"', assetId: '123456' }], 'keyed'), /\["Dances \\"A\\""\] = 123456/);
    assert.throws(() => formatPublishedAssetPreset([{ name: 'Bad', assetId: 'not-an-id' }], 'dances'), /invalid export data/i);
    assert.throws(() => formatPublishedAssetPreset(assets, 'unknown'), /supported Roblox Studio export preset/i);
});

test('exports a full Collections module with playlist metadata and multipart sound IDs', () => {
    const output = formatPublishedAssetPreset([
        {
            name: 'Epic 20 Minute Mix',
            assetId: '7001',
            originalAssetId: '222222222222',
            playbackSpeed: 0.47,
            collectionName: 'Playlist 1',
            collectionImageId: '105553763321064',
            collectionTrackImageId: '105553763321064',
            collectionTrackName: 'Epic 20 Minute Mix',
            collectionTrackKey: '1:1',
            collectionPartIndex: 2,
            collectionPartCount: 2,
        },
        {
            name: 'Epic 20 Minute Mix',
            assetId: '7000',
            originalAssetId: '111111111111',
            playbackSpeed: 0.47,
            collectionName: 'Playlist 1',
            collectionImageId: '105553763321064',
            collectionTrackImageId: '105553763321064',
            collectionTrackName: 'Epic 20 Minute Mix',
            collectionTrackKey: '1:1',
            collectionPartIndex: 1,
            collectionPartCount: 2,
        },
        {
            name: 'FUNK PRISCURO',
            assetId: '7002',
            originalAssetId: '86226885334711',
            playbackSpeed: 1,
            collectionName: 'Playlist 3',
            collectionImageId: '105553763321064',
            collectionTrackImageId: '105553763321064',
            collectionTrackName: 'FUNK PRISCURO',
            collectionTrackKey: '2:1',
            collectionPartIndex: 1,
            collectionPartCount: 1,
        },
        { name: 'Unrelated asset', assetId: '7003' },
    ], 'collections');

    assert.match(output, /local M = \{\}\s+M\.Collections = \{/);
    assert.match(output, /name = "Playlist 1",\s+image = "rbxassetid:\/\/105553763321064"/);
    assert.match(output, /SongName = "Epic 20 Minute Mix",\s+SoundIds = \{\s+"rbxassetid:\/\/7000",\s+"rbxassetid:\/\/7001"/);
    assert.match(output, /PlaybackSpeed = 0\.47/);
    assert.match(output, /ImageId = "rbxassetid:\/\/105553763321064"/);
    assert.match(output, /name = "Playlist 3"/);
    assert.match(output, /SoundId = "rbxassetid:\/\/7002"/);
    assert.match(output, /PlaybackSpeed = 1\.0/);
    assert.doesNotMatch(output, /Unrelated asset|7003/);
    assert.doesNotMatch(output, /111111111111|222222222222|86226885334711/);
    assert.match(output, /SoundIds = \{\s+"rbxassetid:\/\/7000",\s+"rbxassetid:\/\/7001"/);
    assert.match(output, /M\.Catalog = M\.flat\(nil\)\s+return M/);
});

test('requires collection or PlaybackSpeed metadata for a full Collections export', () => {
    assert.throws(
        () => formatPublishedAssetPreset([{ name: 'Ordinary asset', assetId: '123456' }], 'collections'),
        /imported with Collections or PlaybackSpeed metadata/i,
    );
});
