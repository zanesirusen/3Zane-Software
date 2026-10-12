'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createTurnstileConfigHandler, verifyTurnstileToken } = require('../api/turnstile');

function createResponse() {
    return {
        headers: {},
        setHeader(name, value) {
            this.headers[name] = value;
        },
        writeHead(statusCode, headers = {}) {
            this.statusCode = statusCode;
            Object.assign(this.headers, headers);
        },
        end(body) {
            this.responseBody = body;
        },
    };
}

test('verifies Turnstile tokens server-side and includes the client IP', async () => {
    let request;
    const result = await verifyTurnstileToken({
        secret: 'server-only-secret',
        token: 'one-time-token',
        remoteIp: '203.0.113.5',
        fetchImpl: async (url, options) => {
            request = { url, options };
            return {
                ok: true,
                async json() {
                    return { success: true, action: 'asset_download', hostname: 'app.example' };
                },
            };
        },
    });

    assert.equal(request.url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    assert.equal(request.options.method, 'POST');
    assert.deepEqual([...request.options.body.entries()], [
        ['secret', 'server-only-secret'],
        ['response', 'one-time-token'],
        ['remoteip', '203.0.113.5'],
    ]);
    assert.equal(result.success, true);
});

test('publishes only the public site key and disables caching', () => {
    const handler = createTurnstileConfigHandler({ siteKey: 'public-site-key' });
    const response = createResponse();
    handler({ method: 'GET' }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.deepEqual(JSON.parse(response.responseBody), { siteKey: 'public-site-key' });
});

test('reports missing Turnstile site key as a configuration error', () => {
    const handler = createTurnstileConfigHandler({ siteKey: '' });
    const response = createResponse();
    handler({ method: 'GET' }, response);

    assert.equal(response.statusCode, 503);
    assert.match(response.responseBody, /not configured/);
});
