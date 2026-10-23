'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
    MAX_ASSET_BYTES,
    assetTypeForDownloadedFile,
    assetTypeForRobloxId,
    displayNameForDownloadedAsset,
    discoverCreators,
    inferContentType,
    normalizeRobloxCookie,
    publishAsset,
    publishAssetBatch,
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
    let uploadedBytes;
    const fetchImpl = async (url, options) => {
        const firstRequest = calls.length === 0;
        calls.push({ url, options });
        if (firstRequest) {
            const wireRequest = new Request(url, options);
            const multipart = await wireRequest.formData();
            const requestPart = multipart.get('request');
            const filePart = multipart.get('fileContent');
            Object.assign(calls[0], {
                requestPart,
                filePart,
                contentType: wireRequest.headers.get('content-type'),
            });
            assert.equal(typeof requestPart, 'string');
            uploadedBytes = new Uint8Array(await filePart.arrayBuffer());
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
    const metadata = JSON.parse(calls[0].requestPart);
    assert.equal(metadata.assetType, 'Model');
    assert.deepEqual(metadata.creationContext.creator, { groupId: '12345' });
    assert.equal(calls[0].filePart.name, 'example.fbx');
    assert.equal(calls[0].filePart.type, 'model/fbx');
    assert.equal(calls[0].filePart.size, 3);
    assert.deepEqual([...uploadedBytes], [1, 2, 3]);
    assert.match(calls[0].contentType, /^multipart\/form-data;/i);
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

    test('maps original Roblox asset types to supported Open Cloud asset types', () => {
        assert.equal(assetTypeForRobloxId(3), 'Audio');
        assert.equal(assetTypeForRobloxId(10), 'Model');
        assert.equal(assetTypeForRobloxId(13), 'Decal');
        assert.equal(assetTypeForRobloxId(999), '');
    });

    test('chooses publish type from downloaded file format and metadata where formats overlap', () => {
        assert.equal(assetTypeForDownloadedFile('voice.ogg', 10), 'Audio');
        assert.equal(assetTypeForDownloadedFile('voice.mp3', 3), 'Audio');
        assert.equal(assetTypeForDownloadedFile('icon.png', 1), 'Image');
        assert.equal(assetTypeForDownloadedFile('decal.jpg', 13), 'Decal');
        assert.equal(assetTypeForDownloadedFile('character.rbxm', 10), 'Model');
        assert.equal(assetTypeForDownloadedFile('character.rbxmx', 10), 'Model');
        assert.equal(assetTypeForDownloadedFile('character.rbxm', 24), 'Animation');
        assert.equal(assetTypeForDownloadedFile('animation.rbxm', 24), 'Animation');
        assert.equal(assetTypeForDownloadedFile('take.fbx', 24), 'Animation');
        assert.equal(assetTypeForDownloadedFile('mesh.fbx', 4), 'Mesh');
    });

    test('uses a clean filename as the publish name and truncates long names at word boundaries', () => {
        assert.equal(displayNameForDownloadedAsset('JOYCE - CUSTOM MIX (Hardstyle).ogg', '12345'), 'JOYCE - CUSTOM MIX (Hardstyle)');
        assert.equal(displayNameForDownloadedAsset('FUNK PRISCURO [PlaybackSpeed 1.0].ogg', '12345'), 'FUNK PRISCURO');
        assert.equal(displayNameForDownloadedAsset('Gunz - Lawan Arus Speed 040.ogg', '12345'), 'Gunz - Lawan Arus');
        assert.equal(displayNameForDownloadedAsset('Track [PlaybackSpeed 0.47] Part 2.ogg', '12345'), 'Track');
        assert.equal(displayNameForDownloadedAsset('12345.ogg', '12345'), '12345');
        assert.equal(displayNameForDownloadedAsset(`${'word '.repeat(12)}tail.mp3`, '12345'), 'word word word word word word word word word…');
        assert.equal(displayNameForDownloadedAsset(`${'a'.repeat(55)}.ogg`, '12345'), `${'a'.repeat(49)}…`);
        assert.equal(Array.from(displayNameForDownloadedAsset(`${'🎵'.repeat(60)}.ogg`, '12345')).length, 50);
    });

    test('infers useful audio MIME types when Roblox downloads use a generic content type', () => {
        assert.equal(inferContentType('track.ogg', 'application/octet-stream'), 'audio/ogg');
        assert.equal(inferContentType('track.mp3', ''), 'audio/mpeg');
        assert.equal(inferContentType('image.png', 'image/png'), 'image/png');
        assert.equal(inferContentType('image.jpg', 'application/octet-stream'), 'image/jpeg');
        assert.equal(inferContentType('model.fbx', 'application/octet-stream'), 'model/fbx');
        assert.equal(inferContentType('animation.rbxm', 'application/octet-stream'), 'application/x-roblox-model');
        assert.equal(inferContentType('animation.rbxmx', 'application/octet-stream'), 'application/x-roblox-model');
    });

    test('publishes downloaded assets sequentially and returns original IDs with new IDs', async () => {
        const reads = [];
        const uploads = [];
        const progressResults = [];
        let operationNumber = 0;
        const fetchImpl = async (url, options) => {
            if (url.endsWith('/assets')) {
                operationNumber += 1;
                const wireRequest = new Request(url, options);
                const multipart = await wireRequest.formData();
                uploads.push({
                    file: multipart.get('fileContent'),
                    request: JSON.parse(multipart.get('request')),
                });
                return new Response(JSON.stringify({ path: `operations/op_${operationNumber}` }), { status: 200 });
            }
            const id = url.endsWith('op_1') ? '7001' : '7002';
            return new Response(JSON.stringify({
                done: true,
                response: { path: `assets/${id}`, moderationState: 'MODERATION_STATE_REVIEWING' },
            }), { status: 200 });
        };

        const results = await publishAssetBatch({
            apiKey: 'test-api-key',
            creatorType: 'group',
            creatorId: '12345',
            assets: [
                {
                    originalAssetId: '101',
                    originalName: 'First upload',
                    publishName: 'Gunz - Lawan Arus',
                    playbackSpeed: 0.4,
                    description: 'First original description',
                    assetTypeId: 3,
                    filename: 'first.ogg',
                    contentType: 'application/octet-stream',
                },
                {
                    originalAssetId: '202',
                    originalName: 'Second upload',
                    description: 'Second original description',
                    assetTypeId: 13,
                    filename: 'second.png',
                    contentType: 'image/png',
                },
            ],
            readAsset: async (filename) => {
                reads.push(filename);
                return new Uint8Array([1, 2, 3]).buffer;
            },
            fetchImpl,
            pollIntervalMs: 0,
            onResult: (result) => progressResults.push(result),
        });

        assert.deepEqual(reads, ['first.ogg', 'second.png']);
        assert.deepEqual(progressResults, results);
        assert.equal(uploads[0].file.size, 3);
        assert.equal(uploads[0].file.type, 'audio/ogg');
        assert.equal(uploads[0].request.assetType, 'Audio');
        assert.equal(uploads[0].request.displayName, 'Gunz - Lawan Arus');
        assert.equal(uploads[0].request.description, 'Reuploaded by 3Zane');
        assert.equal(uploads[1].file.size, 3);
        assert.equal(uploads[1].request.assetType, 'Decal');
        assert.equal(uploads[1].request.displayName, 'second');
        assert.equal(uploads[1].request.description, 'Reuploaded by 3Zane');
        assert.deepEqual(results, [
            {
                originalAssetId: '101',
                originalName: 'First upload',
                description: 'Reuploaded by 3Zane',
                assetId: '7001',
                pending: false,
                operationId: 'op_1',
                error: '',
                publishedName: 'Gunz - Lawan Arus',
                assetType: 'Audio',
                playbackSpeed: 0.4,
                moderationState: 'MODERATION_STATE_REVIEWING',
            },
            {
                originalAssetId: '202',
                originalName: 'Second upload',
                description: 'Reuploaded by 3Zane',
                assetId: '7002',
                pending: false,
                operationId: 'op_2',
                error: '',
                publishedName: 'second',
                assetType: 'Decal',
                moderationState: 'MODERATION_STATE_REVIEWING',
            },
        ]);
    });

    test('submits RBXM animation files to Roblox Open Cloud as Animation assets', async () => {
        const reads = [];
        let upload;
        const result = await publishAssetBatch({
            apiKey: 'test-api-key',
            creatorType: 'user',
            creatorId: '1234',
            assets: [{
                originalAssetId: '303',
                originalName: 'Animation',
                description: 'Ignored downloaded description',
                assetTypeId: 24,
                filename: 'animation.rbxm',
                contentType: 'application/octet-stream',
            }],
            readAsset: async (filename) => {
                reads.push(filename);
                return new Uint8Array([1, 2, 3]).buffer;
            },
            fetchImpl: async (url, options) => {
                if (url.endsWith('/assets')) {
                    const form = await new Request(url, options).formData();
                    upload = {
                        file: form.get('fileContent'),
                        request: JSON.parse(form.get('request')),
                    };
                    return new Response(JSON.stringify({ path: 'operations/animation_303' }), { status: 200 });
                }
                return new Response(JSON.stringify({
                    done: true,
                    response: { path: 'assets/7303', moderationState: 'MODERATION_STATE_REVIEWING' },
                }), { status: 200 });
            },
            pollIntervalMs: 0,
        });

        assert.deepEqual(reads, ['animation.rbxm']);
        assert.equal(upload.request.assetType, 'Animation');
        assert.equal(upload.file.name, 'animation.rbxm');
        assert.equal(upload.file.type, 'model/x-rbxm');
        assert.deepEqual(result[0], {
            originalAssetId: '303',
            originalName: 'Animation',
            description: 'Reuploaded by 3Zane',
            assetId: '7303',
            pending: false,
            operationId: 'animation_303',
            error: '',
            publishedName: 'animation',
            assetType: 'Animation',
            moderationState: 'MODERATION_STATE_REVIEWING',
        });
    });

    test('continues an automatic publish batch and reports unsupported types and Roblox denials', async () => {
        const readFilenames = [];
        const result = await publishAssetBatch({
            apiKey: 'test-api-key',
            creatorType: 'user',
            creatorId: '1234',
            assets: [
                {
                    originalAssetId: '111',
                    originalName: 'Unsupported type',
                    description: 'Original description',
                    assetTypeId: 999,
                    filename: 'unsupported.bin',
                },
                {
                    originalAssetId: '222',
                    originalName: 'Denied upload',
                    description: 'Original description',
                    assetTypeId: 3,
                    filename: 'denied.ogg',
                },
            ],
            readAsset: async (filename) => {
                readFilenames.push(filename);
                return new Uint8Array([1]).buffer;
            },
            fetchImpl: async () => new Response(JSON.stringify({
                message: 'Permission denied for this creator.',
            }), { status: 403 }),
        });

        assert.deepEqual(readFilenames, ['denied.ogg']);
        assert.match(result[0].error, /asset type 999 is not supported/i);
        assert.match(result[1].error, /Permission denied for this creator/);
        assert.equal(result[0].originalAssetId, '111');
        assert.equal(result[1].originalAssetId, '222');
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
