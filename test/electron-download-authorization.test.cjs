'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createDownloadAuthorization } = require('../electron/download-authorization.cjs');

test('requires a recent trusted download submission and consumes its authorization once', () => {
    let now = 100;
    const authorization = createDownloadAuthorization({ ttlMs: 15, now: () => now });

    assert.equal(authorization.consume(1), false);
    authorization.authorize(1);
    assert.equal(authorization.consume(2), false);
    assert.equal(authorization.consume(1), true);
    assert.equal(authorization.consume(1), false);

    authorization.authorize(1);
    now = 116;
    assert.equal(authorization.consume(1), false);
});
