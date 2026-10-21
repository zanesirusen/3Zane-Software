'use strict';

const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const test = require('node:test');
const {
    createDownloadHandler,
    createLocalRateLimiter,
    isDatabaseConfigured,
    parseHints,
    parseIds,
} = require('../api/download');

function createResponse() {
    const chunks = [];
    const response = new Writable({
        write(chunk, _encoding, callback) {
            chunks.push(Buffer.from(chunk));
            callback();
        },
    });
    response.headers = {};
    response.writeHead = function writeHead(statusCode, headers = {}) {
        this.statusCode = statusCode;
        this.headersSent = true;
        Object.assign(this.headers, headers);
        return this;
    };
    response.setHeader = function setHeader(name, value) {
        this.headers[String(name).toLowerCase()] = value;
    };
    response.body = () => Buffer.concat(chunks);
    return response;
}

function createRequest(overrides = {}) {
    return {
        method: 'POST',
        headers: {
            authorization: 'Bearer secret',
            host: 'app.example',
            'x-roblox-cookie': 'my-session-cookie',
            'x-forwarded-for': '203.0.113.12',
        },
        body: { assetIds: ['12345'], turnstileToken: 'verified-once-token' },
        ...overrides,
        headers: {
            host: 'app.example',
            'x-roblox-cookie': 'my-session-cookie',
            'x-forwarded-for': '203.0.113.12',
            ...(overrides.headers || {}),
        },
        body: {
            assetIds: ['12345'],
            turnstileToken: 'verified-once-token',
            ...(overrides.body || {}),
        },
    };
}

function createHandler(options = {}) {
    return createDownloadHandler({
        serverApiKey: 'secret',
        turnstileSecret: 'turnstile-secret',
        verifyAccess: () => true,
        verifyTurnstile: async () => ({
            success: true,
            action: 'asset_download',
            hostname: 'app.example',
        }),
        ...options,
    });
}

function parseIndividualAssetStream(buffer) {
    const lines = [];
    const files = [];
    let offset = 0;
    const magicEnd = buffer.indexOf('\n');
    assert.equal(buffer.subarray(0, magicEnd).toString(), '3ZANE-ASSETS/2');
    offset = magicEnd + 1;
    while (offset < buffer.length) {
        const lineEnd = buffer.indexOf('\n', offset);
        assert.notEqual(lineEnd, -1);
        const frame = JSON.parse(buffer.subarray(offset, lineEnd).toString());
        offset = lineEnd + 1;
        if (frame.type === 'file') {
            files.push({
                ...frame,
                body: buffer.subarray(offset, offset + frame.size).toString(),
            });
            offset += frame.size;
        } else {
            lines.push(frame);
        }
    }
    return { files, lines };
}

test('validates serverless asset IDs and Place ID hints', () => {
    assert.deepEqual(parseIds(['123', '123'], 5), ['123']);
    assert.equal(parseIds(['12x'], 5), null);
    assert.equal(parseIds(['123456789012345678901'], 5), null);
    assert.equal(parseIds(['1', '2'], 1), null);
    const maxIds = Array.from({ length: 1000 }, (_, index) => String(index + 1));
    assert.equal(parseIds(maxIds, 1000).length, 1000);
    assert.equal(parseIds([...maxIds, '1001'], 1000), null);
    assert.deepEqual(parseHints(['99', '99']), ['99']);
    assert.equal(parseHints([99]), null);
});

test('limits requests to 200 per IP and per function instance within a minute', () => {
    const consumeRateLimit = createLocalRateLimiter();
    const now = 10_000;
    for (let index = 0; index < 200; index += 1) {
        assert.equal(consumeRateLimit(`client-${index}`, now).allowed, true);
    }
    const overInstanceLimit = consumeRateLimit('another-client', now);
    assert.equal(overInstanceLimit.allowed, false);
    assert.equal(overInstanceLimit.retryAfterSeconds, 60);
    assert.equal(consumeRateLimit('client-0', now + 60_000).allowed, true);

    const perIpLimiter = createLocalRateLimiter();
    for (let index = 0; index < 200; index += 1) {
        assert.equal(perIpLimiter('same-client', now).allowed, true);
    }
    assert.equal(perIpLimiter('same-client', now).allowed, false);
});

test('requires a Neon DATABASE_URL for persistent Place ID cache', () => {
    assert.equal(isDatabaseConfigured({ DATABASE_URL: 'postgresql://user:pass@host/db' }), true);
    assert.equal(isDatabaseConfigured({}), false);
});

test('asset reader exports a serverless entry point without starting its local server', async () => {
    const reader = await import('../pipeline/asset-reader/service.mjs');
    assert.equal(typeof reader.downloadAssetForServerless, 'function');
    assert.equal(typeof reader.getAssetMetadataForServerless, 'function');
});

test('serverless reader completes metadata before requesting authorized asset bytes', async () => {
    const reader = await import('../pipeline/asset-reader/service.mjs');
    const originalFetch = global.fetch;
    const requests = [];
    global.fetch = async (url, options = {}) => {
        requests.push({ url: String(url), cookie: options.headers?.Cookie });
        if (String(url).includes('/v2/assets/987654321/details')) {
            return new Response(JSON.stringify({
                Name: 'test-audio',
                Description: 'Original audio description',
                AssetTypeId: 3,
                Creator: { Id: 7, CreatorTargetId: 7, CreatorType: 'User', Name: 'creator' },
            }), { headers: { 'content-type': 'application/json' } });
        }
        if (String(url).includes('assetdelivery.roblox.com/v1/asset?id=987654321')) {
            return new Response(Buffer.from(`OggS${'x'.repeat(8)}`));
        }
        throw new Error(`Unexpected upstream request: ${url}`);
    };

    try {
        const metadata = await reader.getAssetMetadataForServerless('987654321');
        assert.equal(metadata.name, 'test-audio');
        assert.equal(metadata.description, 'Original audio description');
        assert.equal(metadata.assetTypeId, 3);
        assert.deepEqual(metadata.creator, {
            id: '7',
            targetId: '7',
            type: 'User',
            name: 'creator',
        });
        const result = await reader.downloadAssetForServerless({
            assetId: '987654321',
            cookie: 'authorized-session',
        });
        assert.equal(result.statusCode, 200);
        assert.equal(result.headers['x-asset-filename'], 'test-audio.ogg');
        assert.equal(result.body.subarray(0, 4).toString(), 'OggS');
        assert.equal(requests.length, 2);
        assert.match(requests[0].url, /economy\.roblox\.com\/v2\/assets\/987654321\/details/);
        assert.match(requests[1].url, /assetdelivery\.roblox\.com\/v1\/asset\?id=987654321/);
        assert.equal(requests[1].cookie, '.ROBLOSECURITY=authorized-session');
    } finally {
        global.fetch = originalFetch;
    }
});

test('tries the My ID/Railway public discovery flow after authenticated candidates fail', async () => {
    const reader = await import('../pipeline/asset-reader/service.mjs');
    const originalFetch = global.fetch;
    const requests = [];
    global.fetch = async (url, options = {}) => {
        const requestUrl = new URL(String(url));
        const headers = options.headers || {};
        requests.push({ url: requestUrl, headers });

        if (requestUrl.hostname === 'users.roblox.com'
            || requestUrl.hostname === 'auth.roblox.com') {
            return Response.json({ id: 42, name: 'test-user' });
        }
        if (requestUrl.pathname.endsWith('/groups/roles')) {
            return Response.json({ data: [] });
        }
        if (requestUrl.pathname.endsWith('/games')) {
            const publicFlow = !requestUrl.searchParams.has('accessFilter');
            const id = publicFlow ? 22 : 11;
            const placeId = publicFlow ? 222 : 111;
            return Response.json({
                data: [{ id, name: publicFlow ? 'Public fallback' : 'Session candidate', rootPlace: { id: placeId } }],
                nextPageCursor: null,
            });
        }
        if (requestUrl.pathname.endsWith('/places')) {
            return Response.json({ data: [] });
        }
        if (requestUrl.hostname === 'assetdelivery.roblox.com') {
            if (headers['Roblox-Place-Id'] === '222') {
                return new Response(Buffer.from(`OggS${'x'.repeat(8)}`));
            }
            return new Response(JSON.stringify({
                errors: [{ message: 'User is not authorized to access Asset', customErrorCode: 0 }],
            }), {
                status: 403,
                statusText: 'Forbidden',
                headers: { 'content-type': 'application/json' },
            });
        }
        throw new Error(`Unexpected upstream request: ${url}`);
    };

    try {
        const result = await reader.downloadAssetForServerless({
            assetId: '107996315624826',
            cookie: 'authorized-session',
            assetDetails: {
                name: 'test-audio',
                assetTypeId: 3,
                creator: { id: '7', targetId: '7', type: 'User', name: 'creator' },
            },
        });

        assert.equal(result.statusCode, 200);
        assert.equal(result.body.subarray(0, 4).toString(), 'OggS');
        const publicGameRequests = requests.filter(({ url }) => (
            url.pathname.endsWith('/games') && !url.searchParams.has('accessFilter')
        ));
        assert.ok(publicGameRequests.length > 0);
        assert.ok(publicGameRequests.every(({ headers }) => !('Cookie' in headers)));
        const authorizedFallbackRequests = requests.filter(({ url, headers }) => (
            url.hostname === 'assetdelivery.roblox.com'
            && headers['Roblox-Place-Id'] === '222'
        ));
        assert.ok(authorizedFallbackRequests.length >= 2);
        assert.ok(authorizedFallbackRequests.every(({ headers }) => (
            headers.Cookie === '.ROBLOSECURITY=authorized-session'
        )));
    } finally {
        global.fetch = originalFetch;
    }
});

test('uses shared Place hints but rechecks each asset with the caller cookie', async () => {
    const calls = [];
    const placeCache = {
        async getPlaceHints(assetId) {
            assert.equal(assetId, '12345');
            return ['67890'];
        },
        async getRecentPlaceHints() {
            return [];
        },
        async rememberPlace(assetId, placeId) {
            calls.push(['remember', assetId, placeId]);
        },
    };
    const processAsset = async (input) => {
        calls.push(['download', input]);
        return {
            statusCode: 200,
            headers: {
                'content-type': 'application/octet-stream',
                'content-disposition': 'attachment; filename="asset.rbxm"',
                'x-asset-filename': 'asset.rbxm',
                'x-place-id': '67890',
            },
            body: Buffer.from('authorized asset bytes'),
        };
    };
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache,
        consumeRateLimit: async (ip) => {
            assert.equal(ip, '203.0.113.12');
            return { allowed: true };
        },
        processAsset,
    });
    const response = createResponse();

    await handler(createRequest({
        body: { assetIds: ['12345'], placeIdHints: ['54321'] },
    }), response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body().toString(), 'authorized asset bytes');
    assert.equal(response.headers['x-place-cache'], 'saved');
    const { signal, ...downloadInput } = calls[0][1];
    assert.equal(calls[0][0], 'download');
    assert.ok(signal instanceof AbortSignal);
    assert.deepEqual(downloadInput, {
        assetId: '12345',
        cookie: 'my-session-cookie',
        placeId: '',
        placeIdHints: ['54321', '67890'],
    });
    assert.deepEqual(calls[1], ['remember', '12345', '67890']);
});

test('applies manual Place ID hints to every asset in a multi-asset request', async () => {
    const attempts = [];
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() { return []; },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async (input) => {
            attempts.push(input);
            return {
                statusCode: 200,
                headers: { 'x-asset-filename': `${input.assetId}.bin` },
                body: Buffer.from(`asset-${input.assetId}`),
            };
        },
    });
    const response = createResponse();

    await handler(createRequest({
        body: {
            assetIds: ['12345', '67890'],
            placeId: '11111',
            placeIdHints: ['22222', '33333'],
            responseFormat: 'individual',
        },
    }), response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(attempts.map(({ assetId }) => assetId), ['12345', '67890']);
    for (const { placeId, placeIdHints } of attempts) {
        assert.equal(placeId, '');
        assert.deepEqual(placeIdHints.slice(0, 3), ['11111', '22222', '33333']);
    }
});

test('records aggregate outcomes for multi-asset downloads without asset details', async () => {
    const recorded = [];
    const events = [];
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() { return []; },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        recordActivity: async (success, failed) => {
            recorded.push({ success, failed });
            events.push('activity-recorded');
        },
        processAsset: async ({ assetId }) => assetId === '2'
            ? {
                statusCode: 403,
                headers: {},
                body: Buffer.from('Roblox denied access'),
            }
            : {
                statusCode: 200,
                headers: { 'x-asset-filename': `${assetId}.bin` },
                body: Buffer.from(`asset-${assetId}`),
            },
    });
    const response = createResponse();
    response.once('finish', () => events.push('response-finished'));

    await handler(createRequest({
        body: {
            assetIds: ['1', '2', '3'],
            responseFormat: 'individual',
        },
    }), response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(recorded, [{ success: 2, failed: 1 }]);
    assert.deepEqual(events, ['activity-recorded', 'response-finished']);
});

test('reuses a successful Place ID from another asset on later requests', async () => {
    const hints = new Map();
    const placeCache = {
        async getPlaceHints(assetId) {
            return hints.get(assetId) || [];
        },
        async getRecentPlaceHints() {
            return hints.get('recent') || [];
        },
        async rememberPlace(assetId, placeId) {
            hints.set(assetId, [placeId]);
            hints.set('recent', [placeId, ...(hints.get('recent') || []).filter((id) => id !== placeId)]);
        },
    };
    const attempts = [];
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache,
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async ({ assetId, placeId, placeIdHints }) => {
            attempts.push({ assetId, placeId, placeIdHints });
            return {
                statusCode: 200,
                headers: {
                    'x-asset-filename': `${assetId}.bin`,
                    'x-place-id': placeId || placeIdHints[0] || '',
                },
                body: Buffer.from(`asset-${assetId}`),
            };
        },
    });

    await handler(createRequest({
        body: { assetIds: ['12345'], placeId: '67890' },
    }), createResponse());
    await handler(createRequest({
        body: { assetIds: ['98765'] },
    }), createResponse());

    assert.equal(attempts[0].placeId, '67890');
    assert.deepEqual(attempts[1].placeIdHints, ['67890']);
});

test('tries the cached creator hints and remembers the working community', async () => {
    let remembered;
    let receivedHints;
    const handler = createHandler({
        serverApiKey: 'secret',
        getAssetMetadata: async () => ({
            creator: { type: 'Group', id: '123', targetId: '456' },
        }),
        placeCache: {
            async getPlaceHints() { return []; },
            async getCreatorPlaceHints(type, id) {
                assert.equal(type, 'Group');
                assert.equal(id, '456');
                return ['777'];
            },
            async getRecentPlaceHints() { return []; },
            async rememberPlace(assetId, placeId, creators) {
                remembered = { assetId, placeId, creators };
            },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async (input) => {
            receivedHints = input.placeIdHints;
            return {
                statusCode: 200,
                headers: {
                    'x-asset-filename': 'asset.bin',
                    'x-place-id': '777',
                    'x-place-source-type': 'Group',
                    'x-place-source-id': '999',
                },
                body: Buffer.from('authorized asset bytes'),
            };
        },
    });

    await handler(createRequest(), createResponse());

    assert.deepEqual(receivedHints, ['777']);
    assert.deepEqual(remembered, {
        assetId: '12345',
        placeId: '777',
        creators: [
            { type: 'Group', id: '456' },
            { type: 'Group', id: '999' },
        ],
    });
});

test('does not reject requests because the client API key is absent or incorrect', async () => {
    let cacheCalled = false;
    let downloadCalled = false;
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache: {
            async getPlaceHints() { cacheCalled = true; return []; },
            async getRecentPlaceHints() { return []; },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async () => {
            downloadCalled = true;
            return {
                statusCode: 200,
                headers: { 'x-asset-filename': 'asset.bin' },
                body: Buffer.from('authorized asset bytes'),
            };
        },
    });
    const response = createResponse();

    await handler(createRequest({ headers: { authorization: 'Bearer wrong' } }), response);

    assert.equal(response.statusCode, 200);
    assert.equal(cacheCalled, true);
    assert.equal(downloadCalled, true);
});

test('accepts a browser request with no Authorization header', async () => {
    const handler = createHandler({
        serverApiKey: 'server-only-secret',
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() { return []; },
            async rememberPlace() {},
        },
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async () => ({
            statusCode: 200,
            headers: { 'x-asset-filename': 'asset.bin' },
            body: Buffer.from('authorized asset bytes'),
        }),
    });
    const request = createRequest();
    delete request.headers.authorization;
    const response = createResponse();

    await handler(request, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body().toString(), 'authorized asset bytes');
});

test('blocks the download unless the one-time Turnstile token is valid for this host and action', async () => {
    let downloadCalled = false;
    const handler = createHandler({
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() { return []; },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        verifyTurnstile: async ({ secret, token, remoteIp }) => {
            assert.equal(secret, 'turnstile-secret');
            assert.equal(token, 'verified-once-token');
            assert.equal(remoteIp, '203.0.113.12');
            return { success: true, action: 'wrong_action', hostname: 'app.example' };
        },
        processAsset: async () => {
            downloadCalled = true;
            return { statusCode: 200, headers: {}, body: Buffer.from('should not run') };
        },
    });
    const response = createResponse();

    await handler(createRequest(), response);

    assert.equal(response.statusCode, 403);
    assert.equal(downloadCalled, false);
});

test('requires a Turnstile token before processing a download', async () => {
    const handler = createHandler({
        placeCache: {},
        consumeRateLimit: async () => ({ allowed: true }),
    });
    const response = createResponse();

    await handler(createRequest({ body: { turnstileToken: '' } }), response);

    assert.equal(response.statusCode, 400);
    assert.match(response.body().toString(), /security check/);
});

test('rejects download requests without a valid dashboard access session', async () => {
    let downloadCalled = false;
    const handler = createHandler({
        verifyAccess: () => false,
        processAsset: async () => {
            downloadCalled = true;
            return { statusCode: 200, headers: {}, body: Buffer.from('asset') };
        },
    });
    const response = createResponse();

    await handler(createRequest(), response);

    assert.equal(response.statusCode, 401);
    assert.equal(response.headers['www-authenticate'], 'Bearer');
    assert.equal(downloadCalled, false);
});

test('cancels asset processing when the client disconnects', async () => {
    let operationSignal;
    let startedResolve;
    const started = new Promise((resolve) => { startedResolve = resolve; });
    const handler = createHandler({
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() { return []; },
        },
        logger: { error() {}, info() {} },
        processAsset: ({ signal }) => new Promise((_resolve, reject) => {
            operationSignal = signal;
            startedResolve();
            signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
    });
    const response = createResponse();
    const pending = handler(createRequest(), response);

    await started;
    response.destroy();
    await pending;

    assert.equal(operationSignal.aborted, true);
});

test('requires the Turnstile secret to be configured on the server', async () => {
    const handler = createHandler({ turnstileSecret: '' });
    const response = createResponse();

    await handler(createRequest(), response);

    assert.equal(response.statusCode, 503);
    assert.match(response.body().toString(), /TURNSTILE_SECRET_KEY/);
});

test('requires Neon rather than silently disabling persistent cache', async () => {
    const handler = createHandler();
    const response = createResponse();

    await handler(createRequest(), response);

    assert.equal(response.statusCode, 503);
    assert.match(response.body().toString(), /DATABASE_URL/);
});

test('requires the API key to remain configured on the server', async () => {
    const handler = createHandler({ serverApiKey: '' });
    const response = createResponse();

    await handler(createRequest(), response);

    assert.equal(response.statusCode, 503);
    assert.match(response.body().toString(), /SPOOFER_API_KEY/);
});

test('streams multi-asset archives without writing a result file', async () => {
    const placeCache = {
        async getPlaceHints() { return []; },
        async getRecentPlaceHints() { return []; },
        async rememberPlace() {},
    };
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache,
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async ({ assetId }) => ({
            statusCode: 200,
            headers: { 'x-asset-filename': `${assetId}.bin`, 'x-place-id': '' },
            body: Buffer.from(`asset-${assetId}`),
        }),
    });
    const response = createResponse();

    await handler(createRequest({
        body: { assetIds: ['12345', '67890'] },
    }), response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['content-type'], 'application/zip');
    assert.equal(response.body().readUInt32LE(0), 0x04034b50);
});

test('streams requested multi-asset files separately without creating a ZIP', async () => {
    const placeCache = {
        async getPlaceHints() { return []; },
        async getRecentPlaceHints() { return []; },
        async rememberPlace() {},
    };
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache,
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async ({ assetId }) => ({
            statusCode: 200,
            headers: {
                'content-type': 'audio/mpeg',
                'x-asset-filename': `track-${assetId}.mp3`,
                'x-place-id': '',
            },
            body: Buffer.from(`asset-${assetId}`),
        }),
    });

    const response = createResponse();

    await handler(createRequest({
        body: { assetIds: ['12345', '67890'], responseFormat: 'individual' },
    }), response);

    const chunks = response.body();
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['content-type'].split(';')[0], 'application/x-3zane-assets');
    const { files, lines } = parseIndividualAssetStream(chunks);
    assert.deepEqual(files.map(({ assetId, filename, contentType, body }) => ({
        assetId, filename, contentType, body,
    })), [
        { assetId: '12345', filename: 'track-12345.mp3', contentType: 'audio/mpeg', body: 'asset-12345' },
        { assetId: '67890', filename: 'track-67890.mp3', contentType: 'audio/mpeg', body: 'asset-67890' },
    ]);
    assert.deepEqual(lines, [{ type: 'done', count: 2, cacheStatus: 'not-applicable' }]);
});

test('streams an individual-format request containing one asset', async () => {
    const handler = createHandler({
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() { return []; },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async ({ assetId }) => ({
            statusCode: 200,
            headers: { 'x-asset-filename': `${assetId}.bin` },
            body: Buffer.from('asset-bytes'),
        }),
    });
    const response = createResponse();

    await handler(createRequest({
        body: { assetIds: ['12345'], responseFormat: 'individual' },
    }), response);

    const { files, lines } = parseIndividualAssetStream(response.body());
    assert.equal(response.headers['content-type'].split(';')[0], 'application/x-3zane-assets');
    assert.deepEqual(files.map(({ assetId, body }) => ({ assetId, body })), [
        { assetId: '12345', body: 'asset-bytes' },
    ]);
    assert.deepEqual(lines, [{ type: 'done', count: 1, cacheStatus: 'not-applicable' }]);
});

test('streams completed assets immediately while limiting concurrent downloads', async () => {
    let activeDownloads = 0;
    let peakDownloads = 0;
    let recentHintsCalls = 0;
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() {
                recentHintsCalls += 1;
                return [];
            },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async ({ assetId }) => {
            activeDownloads += 1;
            peakDownloads = Math.max(peakDownloads, activeDownloads);
            await new Promise((resolve) => setTimeout(resolve, (6 - Number(assetId)) * 5));
            activeDownloads -= 1;
            return {
                statusCode: 200,
                headers: {
                    'content-type': 'application/octet-stream',
                    'x-asset-filename': `${assetId}.bin`,
                },
                body: Buffer.from(`asset-${assetId}`),
            };
        },
    });
    const response = createResponse();

    await handler(createRequest({
        body: {
            assetIds: ['1', '2', '3', '4', '5', '6'],
            responseFormat: 'individual',
        },
    }), response);

    const { files, lines } = parseIndividualAssetStream(response.body());
    assert.equal(response.statusCode, 200);
    assert.equal(peakDownloads, 3);
    assert.equal(recentHintsCalls, 1);
    assert.notEqual(files[0].assetId, '1');
    assert.deepEqual(files.map((file) => file.assetId).sort(), ['1', '2', '3', '4', '5', '6']);
    assert.deepEqual(lines, [{ type: 'done', count: 6, cacheStatus: 'not-applicable' }]);
});

test('retries a failed asset twice and continues streaming later assets', async () => {
    const attempts = new Map();
    const recorded = [];
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() { return []; },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        logger: { error() {} },
        recordActivity: async (success, failed) => recorded.push({ success, failed }),
        processAsset: async ({ assetId }) => {
            const assetAttempts = (attempts.get(assetId) || 0) + 1;
            attempts.set(assetId, assetAttempts);
            return {
                statusCode: assetId === '2' && assetAttempts < 2 || assetId === '3' ? 403 : 200,
                headers: { 'x-asset-filename': `${assetId}.bin` },
                body: Buffer.from(assetId === '2' && assetAttempts < 2 || assetId === '3'
                    ? 'Roblox denied access'
                    : `asset-${assetId}`),
            };
        },
    });
    const response = createResponse();

    await handler(createRequest({
        body: { assetIds: ['1', '2', '3', '4'], responseFormat: 'individual' },
    }), response);

    const { files, lines } = parseIndividualAssetStream(response.body());
    assert.deepEqual(files.map((file) => file.assetId), ['1', '2', '4']);
    assert.deepEqual(lines, [
        {
            type: 'error',
            assetId: '3',
            attempts: 3,
            error: 'Roblox rejected an asset in this batch (HTTP 403).',
        },
        { type: 'done', count: 4, cacheStatus: 'not-applicable' },
    ]);
    assert.deepEqual(Object.fromEntries(attempts), { 1: 1, 2: 2, 3: 3, 4: 1 });
    assert.deepEqual(recorded, [{ success: 3, failed: 1 }]);
});

test('returns the earliest upstream asset error when concurrent requests fail', async () => {
    const handler = createHandler({
        serverApiKey: 'secret',
        placeCache: {
            async getPlaceHints() { return []; },
            async getRecentPlaceHints() { return []; },
        },
        consumeRateLimit: async () => ({ allowed: true }),
        processAsset: async ({ assetId }) => {
            await new Promise((resolve) => setTimeout(resolve, assetId === '1' ? 20 : 5));
            return {
                statusCode: assetId === '1' ? 401 : 403,
                headers: { 'content-type': 'application/json; charset=utf-8' },
                body: Buffer.from(`error-${assetId}`),
            };
        },
    });
    const response = createResponse();

    await handler(createRequest({
        body: { assetIds: ['1', '2'] },
    }), response);

    assert.equal(response.statusCode, 401);
    assert.equal(response.body().toString(), 'error-1');
});
