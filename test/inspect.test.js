'use strict';

const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const test = require('node:test');
const { createInspectHandler, validIds } = require('../api/inspect');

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

test('validates one to five distinct numeric asset IDs', () => {
    assert.deepEqual(validIds(['123', '123', '456']), ['123', '456']);
    assert.equal(validIds([]), null);
    assert.equal(validIds(['123x']), null);
    assert.equal(validIds(Array.from({ length: 6 }, (_, index) => String(index))), null);
});

test('returns actual Roblox metadata without accepting or requiring a cookie', async () => {
    const seenIds = [];
    const handler = createInspectHandler({
        getAssetMetadata: async (assetId) => {
            seenIds.push(assetId);
            return {
                name: 'Real Audio',
                assetTypeId: 3,
                creator: { id: '42', targetId: '42', type: 'User', name: 'Creator' },
            };
        },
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
