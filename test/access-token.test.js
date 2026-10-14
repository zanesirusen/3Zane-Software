'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
    ACCESS_TOKEN_TTL_SECONDS,
    getBearerToken,
    signAccessToken,
    verifyAccessToken,
} = require('../pipeline/access-token');

const TOKEN_SECRET = 'test-secret-long-enough-for-signing';

test('keeps saved dashboard sessions valid for the lifetime of an installation', () => {
    assert.equal(ACCESS_TOKEN_TTL_SECONDS, 100 * 365 * 24 * 60 * 60);
});

test('signs access sessions and validates their expiry', () => {
    const issuedAt = 1_800_000_000_000;
    const token = signAccessToken(TOKEN_SECRET, issuedAt);

    assert.equal(verifyAccessToken(token, TOKEN_SECRET, issuedAt), true);
    assert.equal(
        verifyAccessToken(token, TOKEN_SECRET, issuedAt + ACCESS_TOKEN_TTL_SECONDS * 1000),
        false,
    );
    assert.equal(verifyAccessToken(token, 'different-secret', issuedAt), false);
    assert.equal(verifyAccessToken(`${token}tampered`, TOKEN_SECRET, issuedAt), false);
});

test('accepts only a bounded Bearer authorization header', () => {
    assert.equal(getBearerToken('Bearer abc.def'), 'abc.def');
    assert.equal(getBearerToken('bearer abc.def'), '');
    assert.equal(getBearerToken('Basic abc.def'), '');
    assert.equal(getBearerToken(`Bearer ${'a'.repeat(2049)}`), '');
    assert.equal(getBearerToken(undefined), '');
});
