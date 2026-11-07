'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');

test('limits Electron credential access to trusted download-form submissions', () => {
    const main = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
    const preload = fs.readFileSync(path.join(root, 'electron', 'preload.cjs'), 'utf8');
    const renderer = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');

    assert.match(preload, /event\.isTrusted && event\.target\?\.id === 'download-form'/);
    assert.match(preload, /authorize-download-cookie/);
    assert.match(preload, /getRobloxCookieForDownload/);
    assert.match(main, /senderUrl\.origin === APP_ORIGIN && senderUrl\.pathname === '\/app\.html'/);
    assert.match(main, /downloadAuthorization\.consume\(event\.sender\.id\)/);
    assert.match(main, /setPermissionRequestHandler\([\s\S]*callback\(permission === 'clipboard-sanitized-write'\)/);
    assert.match(main, /setPermissionCheckHandler\([\s\S]*permission === 'clipboard-sanitized-write'/);
    assert.match(renderer, /getRobloxCookieForDownload\(\)/);
    assert.doesNotMatch(preload, /getRobloxCookie:\s/);
});

test('serves the dashboard with a restrictive CSP and browser capability policy', () => {
    const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
    const headers = config.headers.find((entry) => entry.source === '/(.*)').headers;
    const values = Object.fromEntries(headers.map(({ key, value }) => [key.toLowerCase(), value]));

    assert.match(values['content-security-policy'], /default-src 'self'/);
    assert.match(values['content-security-policy'], /object-src 'none'/);
    assert.match(values['content-security-policy'], /script-src 'self' https:\/\/challenges\.cloudflare\.com/);
    assert.match(values['content-security-policy'], /frame-src https:\/\/challenges\.cloudflare\.com/);
    assert.match(values['content-security-policy'], /worker-src 'self'/);
    assert.doesNotMatch(values['content-security-policy'], /worker-src[^;]*\bblob:/);
    assert.match(values['permissions-policy'], /camera=\(\), microphone=\(\), geolocation=\(\)/);
    assert.equal(values['x-frame-options'], 'DENY');
});

test('keeps the BrowserWindow readiness promise across dashboard retries', () => {
    const main = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
    const openDashboard = main.slice(
        main.indexOf('async function openDashboard()'),
        main.indexOf('async function createSplashWindow()'),
    );

    assert.match(openDashboard, /dashboardReady/);
    assert.doesNotMatch(openDashboard, /dashboardReady\s*=/);
});
