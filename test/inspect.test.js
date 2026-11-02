'use strict';

const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const test = require('node:test');
const { createInspectHandler, inspectIds, validIds, MAX_INSPECT_ASSETS } = require('../api/inspect');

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
        Object.assign(this.headers, headers);
        return this;
    };
    response.setHeader = function setHeader(name, value) {
        this.headers[String(name).toLowerCase()] = value;
    };
    response.body = () => JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return response;
}

test('validates at most 25 distinct numeric asset IDs per inspection request', () => {
    assert.deepEqual(validIds(['123', '123', '456']), ['123', '456']);
    assert.equal(validIds([]), null);
    assert.equal(validIds(['123x']), null);
    assert.equal(validIds(['123456789012345678901']), null);
    const maxIds = Array.from({ length: MAX_INSPECT_ASSETS }, (_, index) => String(index + 1));
    assert.equal(validIds(maxIds).length, MAX_INSPECT_ASSETS);
    assert.equal(validIds([...maxIds, '26']), null);
});

test('inspects large ID lists with bounded concurrency and stable order', async () => {
    let active = 0;
    let maxActive = 0;
    const ids = Array.from({ length: 100 }, (_, index) => String(index + 1));
    const assets = await inspectIds(ids, async (assetId) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 1));
        active -= 1;
        return { name: assetId };
    });

    assert.ok(maxActive <= 12);
    assert.equal(maxActive, 12);
    assert.deepEqual(assets.map((asset) => asset.assetId), ids);
});

test('returns actual Roblox metadata without accepting or requiring a cookie', async () => {
    const seenIds = [];
    const handler = createInspectHandler({
        getAssetMetadata: async (assetId) => {
            seenIds.push(assetId);
            return {
                name: 'Real Audio',
                description: 'Original asset description',
                assetTypeId: 3,
                creator: { id: '42', targetId: '42', type: 'User', name: 'Creator' },
            };
        },
        verifyAccess: () => true,
        consumeRateLimit: async () => ({ allowed: true }),
        logger: { error() {} },
    });
    const response = createResponse();

    await handler({
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.5' },
        body: { assetIds: ['12345'] },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(seenIds, ['12345']);
    assert.deepEqual(response.body(), {
        assets: [{
            assetId: '12345',
            metadata: {
                name: 'Real Audio',
                description: 'Original asset description',
                assetTypeId: 3,
                creator: { id: '42', targetId: '42', type: 'User', name: 'Creator' },
            },
        }],
    });
});

test('rejects invalid IDs before requesting Roblox metadata', async () => {
    let called = false;
    const handler = createInspectHandler({
        getAssetMetadata: async () => { called = true; },
        verifyAccess: () => true,
        consumeRateLimit: async () => ({ allowed: true }),
        logger: { error() {} },
    });
    const response = createResponse();

    await handler({
        method: 'POST',
        headers: {},
        body: { assetIds: ['not-an-id'] },
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(called, false);
});

test('rejects non-POST and cross-origin requests', async () => {
    let rateLimitCalled = false;
    const handler = createInspectHandler({
        getAssetMetadata: async () => null,
        verifyAccess: () => true,
        consumeRateLimit: async () => { rateLimitCalled = true; return { allowed: true }; },
        logger: { error() {} },
    });
    const methodResponse = createResponse();
    await handler({ method: 'GET', headers: {} }, methodResponse);
    assert.equal(methodResponse.statusCode, 405);

    const originResponse = createResponse();
    await handler({
        method: 'POST',
        headers: { origin: 'https://attacker.example', host: 'app.example' },
        body: { assetIds: ['12345'] },
    }, originResponse);
    assert.equal(originResponse.statusCode, 403);
    assert.equal(rateLimitCalled, false);
});

test('returns an explicit response when metadata requests are rate limited', async () => {
    const handler = createInspectHandler({
        getAssetMetadata: async () => null,
        verifyAccess: () => true,
        consumeRateLimit: async () => ({ allowed: false }),
        logger: { error() {} },
    });
    const response = createResponse();

    await handler({ method: 'POST', headers: {}, body: { assetIds: ['12345'] } }, response);

    assert.equal(response.statusCode, 429);
});

test('reports metadata upstream failures rather than fabricating inspection results', async () => {
    const handler = createInspectHandler({
        getAssetMetadata: async () => { throw new Error('upstream unavailable'); },
        verifyAccess: () => true,
        consumeRateLimit: async () => ({ allowed: true }),
        logger: { error() {} },
    });
    const response = createResponse();

    await handler({
        method: 'POST',
        headers: {},
        body: { assetIds: ['12345'] },
    }, response);

    assert.equal(response.statusCode, 502);
    assert.match(response.body().error, /metadata could not be read/);
});

test('rejects metadata inspection without a valid dashboard access session', async () => {
    let metadataCalled = false;
    const handler = createInspectHandler({
        getAssetMetadata: async () => { metadataCalled = true; return null; },
        consumeRateLimit: async () => ({ allowed: true }),
        logger: { error() {} },
    });
    const response = createResponse();

    await handler({
        method: 'POST',
        headers: {},
        body: { assetIds: ['12345'] },
    }, response);

    assert.equal(response.statusCode, 401);
    assert.equal(response.headers['www-authenticate'], 'Bearer');
    assert.equal(metadataCalled, false);
});

test('cancels metadata inspection when the client disconnects', async () => {
    let operationSignal;
    let startedResolve;
    const started = new Promise((resolve) => { startedResolve = resolve; });
    const handler = createInspectHandler({
        getAssetMetadata: (_assetId, { signal }) => new Promise((_resolve, reject) => {
            operationSignal = signal;
            startedResolve();
            signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
        verifyAccess: () => true,
        consumeRateLimit: async () => ({ allowed: true }),
        logger: { error() {}, info() {} },
    });
    const response = createResponse();
    const pending = handler({
        method: 'POST',
        headers: {},
        body: { assetIds: ['12345'] },
    }, response);

    await started;
    response.destroy();
    await pending;

    assert.equal(operationSignal.aborted, true);
});
