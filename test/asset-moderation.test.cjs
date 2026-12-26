'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
    filterEligibleAssetIds,
    hasRobloxModerationRemovalNotice,
} = require('../public/asset-moderation.js');

test('detects Roblox moderation removal notices in asset descriptions', () => {
    assert.equal(
        hasRobloxModerationRemovalNotice('(Removed for violations of Roblox Terms of Use) Details'),
        true,
    );
    assert.equal(
        hasRobloxModerationRemovalNotice('Removed for violations of ROBLOX Terms of Use) (Removed for violations of Roblox Terms of Use)'),
        true,
    );
    assert.equal(hasRobloxModerationRemovalNotice('Original soundtrack description'), false);
    assert.equal(hasRobloxModerationRemovalNotice(null), false);
});

test('excludes moderation-removed assets from the IDs selected for download', () => {
    assert.deepEqual(
        filterEligibleAssetIds(
            ['moderated', 'safe', 'unconfirmed'],
            new Set(['moderated', 'safe', 'unconfirmed']),
            [
                { assetId: 'moderated', metadata: { description: '(Removed for violations of Roblox Terms of Use)'.repeat(8) } },
                { assetId: 'safe', metadata: { description: 'Original description' } },
            ],
        ),
        ['safe', 'unconfirmed'],
    );
});
