'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');

test('web and desktop startup logos resolve to the packaged brand asset', () => {
    const logoPath = path.join(root, 'public', '3Zane.png');
    const webHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const startupHtml = fs.readFileSync(path.join(root, 'electron', 'startup.html'), 'utf8');
    const webLogoSources = [...webHtml.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)]
        .map(([, src]) => src)
        .filter((src) => src.endsWith('3Zane.png'));
    const startupLogoSource = /<img\b[^>]*\bsrc="([^"]+)"[^>]*alt="Logo 3Zane"/.exec(startupHtml)?.[1];

    assert.ok(fs.existsSync(logoPath), 'brand logo asset must exist');
    assert.deepEqual(webLogoSources, Array(5).fill('3Zane.png'));
    assert.equal(path.resolve(root, 'public', webLogoSources[0]), logoPath);
    assert.equal(path.resolve(root, 'electron', startupLogoSource), logoPath);
});

test('desktop app loads the same hosted dashboard and global live-status UI', () => {
    const appHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const appScript = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
    const electronMain = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');

    assert.match(electronMain, /const APP_URL = 'https:\/\/3zane\.vercel\.app\/'/);
    assert.match(appHtml, /id="api-status"[^>]*data-state="checking"/);
    assert.match(appHtml, /id="api-status-text">Checking API…/);
    assert.match(appHtml, /id="live-status-view"/);
    assert.match(appHtml, /--accent:\s*#247cff/i);
    assert.match(appHtml, /cursor:\s*move;\s*pointer-events:\s*auto;\s*-webkit-app-region:\s*drag/);
    assert.match(appHtml, /\.desktop-app main \{[^}]*padding: 42px 0 20px;/);
    assert.match(appHtml, /Global activity across all users of the website and desktop app\./);
    assert.match(appHtml, /Total Assets Processed/);
    assert.match(appHtml, /Latest activity from all users\./);
    assert.match(appHtml, /refresh automatically every 3 seconds/);
    assert.match(appScript, /const LIVE_STATUS_REFRESH_MS = 3_000;/);
    assert.match(appScript, /setApiStatus\(true\)/);
    assert.match(appScript, /setApiStatus\(false\)/);
    assert.match(appScript, /document\.addEventListener\('visibilitychange'/);
});
