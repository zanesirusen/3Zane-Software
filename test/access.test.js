'use strict';

const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const test = require('node:test');
const { createAccessHandler } = require('../api/access');
const { verifyAccessToken } = require('../pipeline/access-token');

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

const TOKEN_SECRET = 'a-long-test-token-secret-that-exceeds-thirty-two-bytes';

function createHandler(options = {}) {
    return createAccessHandler({
        accessKey: () => '3Zane-test-key',
        tokenSecret: () => TOKEN_SECRET,
        consumeRateLimit: async () => ({ allowed: true }),
        now: () => 1_800_000_000_000,
        logger: { error() {} },
        ...options,
    });
}

test('issues a time-limited signed session for the correct key', async () => {
    const handler = createHandler();
    const response = createResponse();

    await handler({
        method: 'POST',
        headers: { host: 'app.example', origin: 'https://app.example' },
        body: { key: '3Zane-test-key' },
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(
        verifyAccessToken(response.body().accessToken, TOKEN_SECRET, 1_800_000_000_000),
        true,
    );
    assert.equal(response.headers['cache-control'], 'no-store');
});

test('rejects an incorrect key and cross-origin access attempts', async () => {
    const handler = createHandler();
    const incorrectKey = createResponse();
    await handler({
        method: 'POST',
        headers: { host: 'app.example' },
        body: { key: 'wrong-key' },
    }, incorrectKey);
    assert.equal(incorrectKey.statusCode, 401);

    const crossOrigin = createResponse();
    await handler({
        method: 'POST',
        headers: { host: 'app.example', origin: 'https://attacker.example' },
        body: { key: '3Zane-test-key' },
    }, crossOrigin);
    assert.equal(crossOrigin.statusCode, 403);
});

test('validates signed sessions and rejects missing server configuration', async () => {
    const handler = createHandler();
    const sessionResponse = createResponse();
    await handler({
        method: 'POST',
        headers: { host: 'app.example' },
        body: { key: '3Zane-test-key' },
    }, sessionResponse);
    const token = sessionResponse.body().accessToken;

    const valid = createResponse();
    await handler({
        method: 'GET',
        headers: { host: 'app.example', authorization: `Bearer ${token}` },
    }, valid);
    assert.equal(valid.statusCode, 200);
    assert.deepEqual(valid.body(), { valid: true });

    const invalid = createResponse();
    await handler({
        method: 'GET',
        headers: { host: 'app.example', authorization: 'Bearer invalid' },
    }, invalid);
    assert.equal(invalid.statusCode, 401);
    assert.equal(invalid.headers['www-authenticate'], 'Bearer');

    const unconfigured = createAccessHandler({
        accessKey: () => '',
        tokenSecret: () => '',
    });
    const missingConfig = createResponse();
    await unconfigured({
        method: 'POST',
        headers: { host: 'app.example' },
        body: { key: '3Zane-test-key' },
    }, missingConfig);
    assert.equal(missingConfig.statusCode, 503);

    const weakSecret = createAccessHandler({
        accessKey: () => '3Zane-test-key',
        tokenSecret: () => 'too-short',
    });
    const weakConfig = createResponse();
    await weakSecret({
        method: 'POST',
        headers: { host: 'app.example' },
        body: { key: '3Zane-test-key' },
    }, weakConfig);
    assert.equal(weakConfig.statusCode, 503);
});

test('rate-limits access key attempts', async () => {
    const handler = createHandler({
        consumeRateLimit: async () => ({ allowed: false, retryAfterSeconds: 900 }),
    });
    const response = createResponse();

    await handler({
        method: 'POST',
        headers: { host: 'app.example' },
        body: { key: '3Zane-test-key' },
    }, response);

    assert.equal(response.statusCode, 429);
    assert.equal(response.headers['retry-after'], '900');
});
