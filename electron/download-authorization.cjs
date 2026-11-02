'use strict';

const DOWNLOAD_AUTHORIZATION_TTL_MS = 15_000;

function createDownloadAuthorization({ ttlMs = DOWNLOAD_AUTHORIZATION_TTL_MS, now = Date.now } = {}) {
    let authorization = null;

    return Object.freeze({
        authorize(senderId) {
            authorization = { senderId, expiresAt: now() + ttlMs };
        },
        consume(senderId) {
            const current = authorization;
            if (!current) return false;
            if (current.expiresAt < now()) {
                authorization = null;
                return false;
            }
            if (current.senderId !== senderId) return false;
            authorization = null;
            return true;
        },
    });
}

module.exports = { createDownloadAuthorization };
