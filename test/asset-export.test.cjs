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
