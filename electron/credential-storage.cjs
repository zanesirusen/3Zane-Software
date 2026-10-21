'use strict';

const { readFile, writeFile } = require('node:fs/promises');

const CREDENTIAL_FIELDS = Object.freeze({
    cookie: 'robloxCookie',
    apiKey: 'openCloudApiKey',
});

function createCredentialStorage({ filePath, safeStorage }) {
    if (typeof filePath !== 'string' || !filePath) {
        throw new Error('A credential storage path is required.');
    }
    if (!safeStorage || typeof safeStorage.encryptString !== 'function'
        || typeof safeStorage.decryptString !== 'function'
        || typeof safeStorage.isEncryptionAvailable !== 'function') {
        throw new Error('Electron secure storage is unavailable.');
    }

    async function readEncryptedCredentials() {
        let contents;
        try {
            contents = await readFile(filePath, 'utf8');
        } catch (error) {
            if (error.code === 'ENOENT') return {};
            throw error;
        }

        let credentials;
        try {
            credentials = JSON.parse(contents);
        } catch (error) {
            throw new Error('Saved credentials are unreadable.', { cause: error });
        }
        if (!credentials || typeof credentials !== 'object' || Array.isArray(credentials)) {
            throw new Error('Saved credentials have an invalid format.');
        }
        return credentials;
    }

    function ensureEncryptionAvailable() {
        if (!safeStorage.isEncryptionAvailable()) {
            throw new Error('Windows secure storage is unavailable. Credentials were not saved.');
        }
    }

    async function getCredential(field) {
        const encryptedField = CREDENTIAL_FIELDS[field];
        if (!encryptedField) throw new Error('Unknown credential type.');
        ensureEncryptionAvailable();
        const credentials = await readEncryptedCredentials();
        const encrypted = credentials[encryptedField];
        if (encrypted === undefined) return '';
        if (typeof encrypted !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(encrypted)) {
            throw new Error('Saved credentials have an invalid encrypted value.');
        }
        return safeStorage.decryptString(Buffer.from(encrypted, 'base64'));
    }

    async function saveCredential(field, value) {
        const encryptedField = CREDENTIAL_FIELDS[field];
        if (!encryptedField) throw new Error('Unknown credential type.');
        if (typeof value !== 'string' || value.length > (field === 'cookie' ? 8192 : 2048)) {
            throw new Error('Credential value is invalid or too long.');
        }
        ensureEncryptionAvailable();
        const credentials = await readEncryptedCredentials();
        if (value) credentials[encryptedField] = safeStorage.encryptString(value).toString('base64');
        else delete credentials[encryptedField];
        await writeFile(filePath, JSON.stringify(credentials), { encoding: 'utf8', mode: 0o600 });
    }

    async function getStatus() {
        ensureEncryptionAvailable();
        const credentials = await readEncryptedCredentials();
        return {
            hasRobloxCookie: typeof credentials.robloxCookie === 'string' && credentials.robloxCookie.length > 0,
            hasOpenCloudApiKey: typeof credentials.openCloudApiKey === 'string' && credentials.openCloudApiKey.length > 0,
        };
    }

    return Object.freeze({ getCredential, saveCredential, getStatus });
}

module.exports = { createCredentialStorage };
