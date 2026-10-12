'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { extractRobloxAssetIds } = require('../public/asset-id-import.js');

test('reads asset IDs from plain text and asset URLs', () => {
    assert.deepEqual(extractRobloxAssetIds('123456\nrbxassetid://789012'), ['123456', '789012']);
});

test('reads named ID pairs and removes unrelated text', () => {
    assert.deepEqual(extractRobloxAssetIds('"Track name", 123456\nnot an asset'), ['123456']);
});

test('uses SoundId and ignores sibling ImageId and PlaybackSpeed fields', () => {
    const source = `
        {
            SongName = "Track",
            SoundId = "rbxassetid://116728184345202",
            ImageId = "rbxassetid://124311699001255",
            PlaybackSpeed = 0.43,
        }
    `;

    assert.deepEqual(extractRobloxAssetIds(source), ['116728184345202']);
});

test('keeps plain IDs entered before an imported Lua table', () => {
    assert.deepEqual(extractRobloxAssetIds(`
        111111
        return {
            SoundId = "rbxassetid://116728184345202",
            ImageId = "124311699001255",
        }
    `), ['111111', '116728184345202']);
});

test('supports Luau AssetId fields and plain ID arrays', () => {
    assert.deepEqual(extractRobloxAssetIds('return { { AssetId = 345678 }, { AssetId = "rbxassetid://456789" } }'), [
        '345678',
        '456789',
    ]);
    assert.deepEqual(extractRobloxAssetIds('return { 567890, 678901 }'), ['567890', '678901']);
});

test('supports JSON entries and keeps long numeric IDs as strings', () => {
    assert.deepEqual(extractRobloxAssetIds('[{"assetId":"116728184345202"},{"id":"987654"}]'), [
        '116728184345202',
        '987654',
    ]);
});

test('does not interpret ordinary Lua numbers as asset IDs', () => {
    assert.deepEqual(extractRobloxAssetIds('local delay = 5\nprint(delay)\nreturn game:GetService("Workspace")'), []);
});
