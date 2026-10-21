'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
    MAX_ASSET_BYTES,
    discoverCreators,
    normalizeRobloxCookie,
    publishAsset,
    validatePublishRequest,
} = require('../electron/open-cloud-assets.cjs');

function validRequest(overrides = {}) {
    return {
        assetType: 'Model',
        creatorType: 'group',
        creatorId: '12345',
        displayName: 'Example asset',
        description: 'Authorized test asset',
        filename: 'example.fbx',
        contentType: 'model/fbx',
        bytes: new Uint8Array([1, 2, 3]).buffer,
        ...overrides,
    };
}

test('publishes a new asset through official Open Cloud and polls its operation', async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
        calls.push({ url, options });
        if (calls.length === 1) {
            return new Response(JSON.stringify({ path: 'operations/op_123' }), { status: 200 });
        }
        return new Response(JSON.stringify({
            done: true,
            response: { path: 'assets/987654', moderationState: 'MODERATION_STATE_APPROVED' },
        }), { status: 200 });
    };

    const result = await publishAsset({
        apiKey: 'test-api-key',
        request: validRequest(),
        fetchImpl,
        pollIntervalMs: 0,
    });

    assert.deepEqual(result, {
        assetId: '987654',
        operationId: 'op_123',
        moderationState: 'MODERATION_STATE_APPROVED',
    });
    assert.equal(calls[0].url, 'https://apis.roblox.com/assets/v1/assets');
    assert.equal(calls[0].options.method, 'POST');
    assert.equal(calls[0].options.headers['x-api-key'], 'test-api-key');
    const metadata = JSON.parse(await calls[0].options.body.get('request').text());
    assert.equal(metadata.assetType, 'Model');
    assert.deepEqual(metadata.creationContext.creator, { groupId: '12345' });
    assert.equal(calls[0].options.body.get('fileContent').name, 'example.fbx');
    assert.equal(calls[1].url, 'https://apis.roblox.com/assets/v1/operations/op_123');
    assert.equal(calls[1].options.headers['x-api-key'], 'test-api-key');
});

test('returns the operation ID when Roblox is still processing the upload', async () => {
    const fetchImpl = async (url) => new Response(JSON.stringify(
        url.endsWith('/assets')
            ? { path: 'operations/pending_123' }
            : { done: false, path: 'operations/pending_123' },
    ), { status: 200 });

    const result = await publishAsset({
        apiKey: 'test-api-key',
        request: validRequest(),
        fetchImpl,
        pollIntervalMs: 0,
        maxPolls: 1,
    });
    assert.deepEqual(result, { assetId: '', operationId: 'pending_123', pending: true });
});

test('rejects invalid creator, filename, and oversized uploads before making a request', async () => {
    assert.throws(() => validatePublishRequest(validRequest({ creatorId: '0' })), /valid Roblox user or group ID/i);
    assert.throws(() => validatePublishRequest(validRequest({ filename: '..\\outside.fbx' })), /valid local filename/i);
    assert.throws(() => validatePublishRequest(validRequest({
        bytes: new ArrayBuffer(MAX_ASSET_BYTES + 1),
    })), /no larger than 20 MB/i);
});

test('surfaces Roblox errors without retrying or hiding the response', async () => {
    await assert.rejects(publishAsset({
        apiKey: 'test-api-key',
        request: validRequest(),
        fetchImpl: async () => new Response(JSON.stringify({ message: 'Permission denied for this creator.' }), {
            status: 403,
        }),
    }), /Permission denied for this creator/);
});

    test('detects the signed-in user and group memberships using only the saved Roblox cookie', async () => {
        const calls = [];
        const fetchImpl = async (url, options) => {
            calls.push({ url, options });
            if (url === 'https://users.roblox.com/v1/users/authenticated') {
                return new Response(JSON.stringify({
                    id: 1234,
                    name: 'asset-owner',
                    displayName: 'Asset Owner',
                }), { status: 200 });
            }
            if (url.startsWith('https://groups.roblox.com/')) {
                return new Response(JSON.stringify({
                    data: [
                        { group: { id: 20, name: 'Zeta Group' }, role: { name: 'Member', rank: 1 } },
                        { group: { id: 10, name: 'Alpha Group' }, role: { name: 'Creator', rank: 255 } },
                        { group: { id: 0, name: 'Invalid group' }, role: { name: 'Member', rank: 1 } },
                    ],
                }), { status: 200 });
            }
            return new Response(JSON.stringify({
                data: [{ imageUrl: 'https://tr.rbxcdn.com/avatar-test/150/150/AvatarHeadshot/Png/isCircular' }],
            }), { status: 200 });
        };

        const result = await discoverCreators({
            cookie: 'session-id=other; .ROBLOSECURITY=private-session',
            fetchImpl,
        });

        assert.deepEqual(result, {
            user: {
                id: '1234',
                name: 'asset-owner',
                displayName: 'Asset Owner',
                avatarUrl: 'https://tr.rbxcdn.com/avatar-test/150/150/AvatarHeadshot/Png/isCircular',
                avatarError: '',
            },
            groups: [
                { id: '10', name: 'Alpha Group', role: 'Creator', rank: 255 },
                { id: '20', name: 'Zeta Group', role: 'Member', rank: 1 },
            ],
        });
        assert.equal(calls.length, 3);
        assert.match(calls[0].url, /users\.roblox\.com\/v1\/users\/authenticated$/);
        assert.match(calls[1].url, /groups\.roblox\.com\/v2\/users\/1234\/groups\/roles$/);
        assert.match(calls[2].url, /thumbnails\.roblox\.com\/v1\/users\/avatar-headshot\?userIds=1234/);
        assert.ok(calls.slice(0, 2).every(({ options }) => options.headers.Cookie === '.ROBLOSECURITY=private-session'));
        assert.equal(calls[2].options.headers.Cookie, undefined);
        assert.doesNotMatch(JSON.stringify(result), /private-session/);
    });

    test('keeps account discovery available when Roblox avatar lookup fails', async () => {
        const fetchImpl = async (url) => {
            if (url === 'https://users.roblox.com/v1/users/authenticated') {
                return new Response(JSON.stringify({ id: 1234, name: 'asset-owner', displayName: 'Asset Owner' }), { status: 200 });
            }
            if (url.startsWith('https://groups.roblox.com/')) {
                return new Response(JSON.stringify({ data: [] }), { status: 200 });
            }
            return new Response('{}', { status: 503 });
        };

        const result = await discoverCreators({ cookie: 'private-session', fetchImpl });

        assert.equal(result.user.name, 'asset-owner');
        assert.equal(result.user.avatarUrl, '');
        assert.match(result.user.avatarError, /HTTP 503/);
    });

    test('normalizes Roblox cookie values and rejects cookies without the session value', () => {
        assert.equal(normalizeRobloxCookie('private-session'), 'private-session');
        assert.equal(normalizeRobloxCookie('.ROBLOSECURITY=private-session'), 'private-session');
        assert.equal(
            normalizeRobloxCookie('session-id=other; .ROBLOSECURITY=private-session'),
            'private-session',
        );
        assert.throws(() => normalizeRobloxCookie('session-id=other; path=/'), /does not contain .ROBLOSECURITY/i);
        assert.throws(() => normalizeRobloxCookie('private-session\r\nCookie: injected'), /valid Roblox session cookie/i);
    });

    test('surfaces an invalid Roblox cookie instead of returning an empty creator list', async () => {
        await assert.rejects(discoverCreators({
            cookie: 'expired-session',
            fetchImpl: async () => new Response(JSON.stringify({ errors: [] }), { status: 401 }),
        }), /Roblox rejected the saved cookie/i);
    });
