'use strict';

const assert = require('node:assert/strict');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createCredentialStorage } = require('../electron/credential-storage.cjs');

function createFakeSafeStorage(isAvailable = true) {
    return {
        isEncryptionAvailable: () => isAvailable,
        encryptString: (value) => Buffer.from(`encrypted:${value}`, 'utf8'),
        decryptString: (value) => {
            const decoded = value.toString('utf8');
            if (!decoded.startsWith('encrypted:')) throw new Error('Invalid ciphertext.');
            return decoded.slice('encrypted:'.length);
        },
    };
}

test('stores encrypted cookie and API key without writing their plaintext to disk', async (t) => {
    const folder = await mkdtemp(path.join(os.tmpdir(), '3zane-credentials-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const filePath = path.join(folder, 'credentials.enc.json');
    const storage = createCredentialStorage({ filePath, safeStorage: createFakeSafeStorage() });

    assert.deepEqual(await storage.getStatus(), { hasRobloxCookie: false, hasOpenCloudApiKey: false });
    await storage.saveCredential('cookie', 'own-session-cookie');
    await storage.saveCredential('apiKey', 'own-open-cloud-key');

    const contents = await readFile(filePath, 'utf8');
    assert.doesNotMatch(contents, /own-session-cookie|own-open-cloud-key/);
    assert.deepEqual(await storage.getStatus(), { hasRobloxCookie: true, hasOpenCloudApiKey: true });
    assert.equal(await storage.getCredential('cookie'), 'own-session-cookie');
    assert.equal(await storage.getCredential('apiKey'), 'own-open-cloud-key');

    await storage.saveCredential('cookie', '');
    assert.equal(await storage.getCredential('cookie'), '');
    assert.equal(await storage.getCredential('apiKey'), 'own-open-cloud-key');
});

test('reports unavailable secure storage and rejects invalid credential fields', async (t) => {
    const folder = await mkdtemp(path.join(os.tmpdir(), '3zane-credentials-'));
    t.after(() => rm(folder, { recursive: true, force: true }));
    const filePath = path.join(folder, 'credentials.enc.json');
    const unavailableStorage = createCredentialStorage({
        filePath,
        safeStorage: createFakeSafeStorage(false),
    });

    await assert.rejects(unavailableStorage.saveCredential('cookie', 'value'), /secure storage is unavailable/i);
    const storage = createCredentialStorage({ filePath, safeStorage: createFakeSafeStorage() });
    await assert.rejects(storage.saveCredential('unknown', 'value'), /unknown credential type/i);
    await assert.rejects(storage.saveCredential('apiKey', 'x'.repeat(2049)), /invalid or too long/i);
});
