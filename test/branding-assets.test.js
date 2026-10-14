'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');

test('web and desktop startup logos resolve to the packaged brand asset', () => {
    const logoPath = path.join(root, 'public', '3Zane.png');
    const profilePath = path.join(root, 'public', 'Profile.png');
    const webHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const startupHtml = fs.readFileSync(path.join(root, 'electron', 'startup.html'), 'utf8');
    const webLogoSources = [...webHtml.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)]
        .map(([, src]) => src)
        .filter((src) => src.endsWith('3Zane.png'));
    const startupLogoSource = /<img\b[^>]*\bsrc="([^"]+)"[^>]*alt="Logo 3Zane"/.exec(startupHtml)?.[1];

    assert.ok(fs.existsSync(logoPath), 'brand logo asset must exist');
    assert.ok(fs.existsSync(profilePath), 'sidebar profile image must exist');
    assert.deepEqual(webLogoSources, Array(5).fill('3Zane.png'));
    assert.equal(path.resolve(root, 'public', webLogoSources[0]), logoPath);
    assert.equal(path.resolve(root, 'electron', startupLogoSource), logoPath);
});

test('desktop app loads the same hosted dashboard and global live-status UI', () => {
    const appHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const appScript = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
    const electronMain = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');

    assert.match(appHtml, /0 \/ 1,000 IDs/);
    assert.doesNotMatch(appHtml, /Paste IDs, Roblox URLs, or text files with supported asset fields/);
    assert.doesNotMatch(appHtml, /Bisa untuk banyak asset; pisahkan beberapa Place ID dengan koma/);
    assert.doesNotMatch(appHtml, /Files will be saved to your browser's configured Downloads folder/);
    assert.match(appHtml, /placeholder="Paste asset IDs, links, or Lua\/Luau text here"/);
    assert.match(appHtml, /\.actions \{ display: flex; flex-wrap: wrap/);
    assert.match(appHtml, /\.action-hint \{ flex: 1 1 100%; min-width: 0; white-space: normal; overflow-wrap: anywhere; \}/);
    assert.match(appHtml, /Complete security check to continue\./);
    assert.doesNotMatch(appHtml, /Global anonymous totals from completed asset requests\./);
    assert.match(appHtml, /class="sidebar-credit"[\s\S]*Profile\.png[\s\S]*Made by 3Zane/);
    assert.match(appHtml, /href="https:\/\/discord\.gg\/XjnXXj3JDf"[^>]*target="_blank" rel="noopener noreferrer"/);
    assert.match(appHtml, /class="discord-link"[\s\S]*<svg viewBox="0 0 24 24"/);
    assert.match(appHtml, /#asset-ids:focus \{[^}]*radial-gradient/);
    assert.match(appHtml, /\.results\[data-processing="true"\] \.log summary::after[^}]*content: "Processing"/);
    assert.match(appHtml, /@keyframes process-pulse/);
    assert.match(appScript, /toLocaleString\(\)} \/ \$\{MAX_ASSET_IDS\.toLocaleString\(\)\} IDs/);
    assert.match(appScript, /results\.dataset\.processing = String\(isLoading\)/);
    assert.match(electronMain, /const APP_URL = 'https:\/\/3zane\.vercel\.app\/'/);
    assert.match(electronMain, /backgroundThrottling:\s*false/);
    assert.match(appHtml, /id="api-status"[^>]*data-state="checking"/);
    assert.match(appHtml, /id="api-status-text">Checking API…/);
    assert.match(appHtml, /id="live-status-view"/);
    assert.match(appHtml, /\.live-activity \{[^}]*linear-gradient\(145deg, rgba\(10,21,36/);
    assert.match(appHtml, /\.activity-row \{[^}]*rgba\(16,32,52/);
    assert.match(appHtml, /\.activity-row:hover \{[^}]*rgba\(24,47,74/);
    assert.match(appHtml, /--accent:\s*#2868b8/i);
    assert.match(appHtml, /\.startup-complete\.access-granted main\s*\{\s*animation:\s*dashboard-arrive/);
    assert.match(appHtml, /transition:\s*opacity \.32s ease, visibility 0s linear \.32s/);
    assert.match(appHtml, /body:not\(\.access-granted\) main \{ opacity: 0; visibility: hidden; pointer-events: none; transition: opacity \.32s ease, visibility 0s linear \.32s; \}/);
    assert.match(appHtml, /body\.access-granted main \{ opacity: 1; visibility: visible; transition: opacity \.32s ease, visibility 0s; \}/);
    assert.match(appHtml, /background:\s*linear-gradient\(100deg, #cbd5e2 4%, #9aafc9 46%, #789bc2 70%, #b9c6d6 100%\)/);
    assert.match(appHtml, /linear-gradient\(145deg, #04070d, #080e18 55%, #05080e\)/);
    assert.match(appHtml, /cursor:\s*move;\s*pointer-events:\s*auto;\s*-webkit-app-region:\s*drag/);
    assert.match(appHtml, /\.desktop-app main \{[^}]*padding: 42px 0 20px;/);
    assert.match(appHtml, /Global activity across all users of the website and desktop app\./);
    assert.match(appHtml, /Total Assets Processed/);
    assert.match(appHtml, /Latest activity from all users\./);
    assert.match(appHtml, /refresh automatically every 3 seconds/);
    assert.match(appScript, /const LIVE_STATUS_REFRESH_MS = 3_000;/);
    assert.match(appScript, /Your dashboard session is no longer valid\. Access settings may have changed\. Enter the current access key to continue\./);
    assert.match(appScript, /setApiStatus\(true\)/);
    assert.match(appScript, /setApiStatus\(false\)/);
    assert.match(appScript, /document\.addEventListener\('visibilitychange'/);
    assert.match(appScript, /classList\.add\('app-ready', 'startup-complete'\)/);
    assert.match(electronMain, /document\.body\.classList\.add\("startup-complete"\)/);
    assert.match(electronMain, /backgroundColor:\s*'#050910'/);
    assert.match(electronMain, /color:\s*'#050910'/);
    assert.match(electronMain, /createUpdateManager/);
    assert.match(electronMain, /downloadFolderPath \|\|= app\.getPath\('downloads'\)/);
    assert.match(electronMain, /return \{ path: downloadFolderPath \}/);

    const updateManager = fs.readFileSync(path.join(root, 'electron', 'update-manager.cjs'), 'utf8');
    assert.match(updateManager, /UPDATE_CHECK_INTERVAL_MS = 30 \* 60 \* 1000/);
    assert.match(updateManager, /buttons: \['Restart now', 'Later'\]/);
    assert.match(updateManager, /quitAndInstall\(false, true\)/);
    assert.match(updateManager, /PORTABLE_EXECUTABLE_DIR/);
    assert.match(appScript, /Browser default location \(path hidden\)/);
});
