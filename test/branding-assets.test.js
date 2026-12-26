'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');

test('web and desktop startup logos resolve to the packaged brand asset', () => {
    const logoPath = path.join(root, 'public', '3Zane.png');
    const profilePath = path.join(root, 'public', 'Profile.png');
    const webHtml = fs.readFileSync(path.join(root, 'public', 'app.html'), 'utf8');
    const landingHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
    const landingScript = fs.readFileSync(path.join(root, 'public', 'landing.js'), 'utf8');
    const startupHtml = fs.readFileSync(path.join(root, 'electron', 'startup.html'), 'utf8');
    const webLogoSources = [...webHtml.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)]
        .map(([, src]) => src)
        .filter((src) => src.endsWith('3Zane.png'));
    const startupLogoSource = /<img\b[^>]*\bsrc="([^"]+)"[^>]*alt="Logo 3Zane"/.exec(startupHtml)?.[1];

    assert.ok(fs.existsSync(logoPath), 'brand logo asset must exist');
    assert.ok(fs.existsSync(profilePath), 'sidebar profile image must exist');
    assert.deepEqual(webLogoSources, Array(9).fill('3Zane.png'));
    assert.match(landingHtml, /3Zane Asset Downloader/);
    assert.match(landingHtml, /Download Roblox assets\.<br><em>Publish sebagai asset baru\.<\/em>/);
    assert.equal(
        [...landingHtml.matchAll(/href="([^"]+)" download/g)].filter(([, href]) =>
            href === 'https://github.com/zanesirusen/3Zane-Asset-Downloader-Release/releases/latest/download/3Zane-Asset-Downloader-Setup.exe',
        ).length,
        3,
    );
    assert.match(landingHtml, /Open Cloud API key/);
    assert.match(landingHtml, /cookie Roblox/);
    assert.match(landingHtml, /tidak dikirim ke server 3Zane/);
    assert.match(landingHtml, /prefers-reduced-motion: reduce/);
    assert.match(landingHtml, /@keyframes preview-enter/);
    assert.deepEqual([...landingHtml.matchAll(/<script\b[^>]*>/g)].map(([tag]) => tag), ['<script src="landing.js" defer>']);
    assert.match(landingScript, /pointermove/);
    assert.match(landingScript, /pointerleave/);
    assert.match(landingScript, /pointerdown/);
    assert.match(landingScript, /hoverRegion\.addEventListener\('pointermove'/);
    assert.match(landingScript, /event\.pointerType !== 'mouse'/);
    assert.match(landingScript, /event\.pointerType !== 'touch'/);
    assert.match(landingScript, /prefers-reduced-motion/);
    assert.match(landingScript, /requestAnimationFrame\(animateTilt\)/);
    assert.match(landingScript, /maxRotateY = supportsHover\.matches \? 44 : 16/);
    assert.match(landingScript, /setInterval\(advanceQueue, 1400\)/);
    assert.match(landingScript, /Memeriksa metadata/);
    assert.match(landingScript, /IMAGE ASSETS/);
    assert.match(landingScript, /3D MODEL ASSETS/);
    assert.match(landingScript, /IntersectionObserver/);
    assert.match(landingHtml, /id="preview-kind"/);
    assert.match(landingHtml, /id="preview-total"/);
    assert.match(landingScript, /#preview-speed/);
    assert.match(landingScript, /#preview-elapsed/);
    assert.match(landingHtml, /class="preview-stage"/);
    assert.match(landingHtml, /role="progressbar"[^>]*aria-valuenow="68"/);
    assert.match(landingHtml, /id="preview-status"/);
    assert.match(landingHtml, /id="preview-speed"/);
    assert.match(landingHtml, /id="preview-elapsed"/);
    assert.match(landingHtml, /id="preview-badge-text"/);
    assert.match(landingHtml, /\.preview-number > span \{[^}]*font-size: 1\.15rem;[^}]*font-weight: 700;/);
    assert.match(landingHtml, /@keyframes preview-enter \{ from \{ opacity: 0; translate:/);
    assert.match(landingHtml, /\.preview-badge\s*\{[^}]*right: 12px;[^}]*bottom: 12px;[^}]*z-index: 2;/);
    assert.doesNotMatch(landingHtml, /href="https:\/\/github\.com\/zanesirusen\/3Zane-Asset-Downloader-Release\/releases\/latest"/);
    assert.doesNotMatch(landingHtml, /id="access-key"|id="asset-ids"/);
    assert.equal(path.resolve(root, 'public', webLogoSources[0]), logoPath);
    assert.equal(path.resolve(root, 'electron', startupLogoSource), logoPath);
});

test('desktop installer, loading screens, access gate, and dashboard use the black-and-gold theme', () => {
    const appHtml = fs.readFileSync(path.join(root, 'public', 'app.html'), 'utf8');
    const startupHtml = fs.readFileSync(path.join(root, 'electron', 'startup.html'), 'utf8');
    const updateHtml = fs.readFileSync(path.join(root, 'electron', 'update-notification.html'), 'utf8');
    const installerScript = fs.readFileSync(path.join(root, 'build', 'installer.nsh'), 'utf8');
    const directIdView = appHtml.slice(
        appHtml.indexOf('<section id="direct-id-view"'),
        appHtml.indexOf('<section id="published-assets-view"'),
    );

    assert.match(installerScript, /MUI_BGCOLOR "090704"/);
    assert.match(installerScript, /MUI_TEXTCOLOR "F4E7C3"/);
    assert.match(startupHtml, /linear-gradient\(90deg, #9b620d, #f8d16c, #fff0ba\)/);
    assert.match(updateHtml, /linear-gradient\(120deg, #fff0ba, #eab443 44%, #a96608 100%\)/);
    assert.match(appHtml, /--accent-bright: #ffd269/);
    assert.match(appHtml, /#dashboard-view > header/);
    assert.match(appHtml, /\.access-card \{[\s\S]*?rgba\(235,181,72,.36\)/);
    assert.doesNotMatch(directIdView, /class="notice"|Periksa metadata dan unduh file menggunakan sesi Roblox/);
    assert.match(appHtml, /\.queue-row \{[\s\S]*?background: linear-gradient\(145deg, rgba\(25,19,9/);
    assert.match(appHtml, /@media \(max-width: 420px\)/);
});

test('desktop app loads the same hosted dashboard and global live-status UI', () => {
    const appHtml = fs.readFileSync(path.join(root, 'public', 'app.html'), 'utf8');
    const appScript = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
    const assetIdImport = fs.readFileSync(path.join(root, 'public', 'asset-id-import.js'), 'utf8');
    const assetExport = fs.readFileSync(path.join(root, 'public', 'asset-export.js'), 'utf8');
    const electronMain = fs.readFileSync(path.join(root, 'electron', 'main.cjs'), 'utf8');
    const electronPreload = fs.readFileSync(path.join(root, 'electron', 'preload.cjs'), 'utf8');
    const startupHtml = fs.readFileSync(path.join(root, 'electron', 'startup.html'), 'utf8');
    const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

    assert.match(appHtml, /0 \/ 1\.000 ID/);
    assert.doesNotMatch(appHtml, /Paste IDs, Roblox URLs, or text files with supported asset fields/);
    assert.doesNotMatch(appHtml, /Bisa untuk banyak asset; pisahkan beberapa Place ID dengan koma/);
    assert.doesNotMatch(appHtml, /Files will be saved to your browser's configured Downloads folder/);
    assert.match(appHtml, /placeholder="Tempel ID asset, tautan, atau teks Lua\/Luau"/);
    assert.match(appHtml, /Playlist Luau M\.Collections hanya membaca SoundId\/SoundIds/);
    assert.match(assetIdImport, /extractRobloxAssetEntries/);
    assert.match(assetIdImport, /splitPlaybackSpeedFromName/);
    assert.match(appScript, /filenameForAsset/);
    assert.match(appScript, /publishName: requested\?\.publishName/);
    assert.match(appScript, /asset\.playbackSpeed/);
    assert.match(appHtml, /playbackSpeed berupa angka atau nil/);
    assert.doesNotMatch(appHtml, /asset-preview|Review imported assets|Check metadata &amp; continue/);
    assert.doesNotMatch(appHtml, /Recent batches|batch-history/);
    assert.match(appHtml, /data-view="logs"><span class="nav-icon" aria-hidden="true">≡<\/span>Riwayat/);
    assert.match(appHtml, /<section id="results" class="panel results ready" aria-labelledby="results-heading" aria-live="polite">[\s\S]*?<section id="published-assets-view"/);
    assert.match(appHtml, /id="log-history-list" class="queue-list"/);
    assert.match(appHtml, /\.desktop-app \.workspace \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(appHtml, /Riwayat proses<\/span><\/h1>[\s\S]*Antrean asset tersimpan/);
    assert.match(appScript, /'Original asset ID'/);
    assert.match(appScript, /'Published asset ID'/);
    assert.match(appHtml, /id="clear-log-history"/);
    assert.match(appScript, /const LOG_HISTORY_KEY = '3zane-asset-log-history-v1'/);
    assert.match(appScript, /function startLogQueue\(assetIds, namesById\)/);
    assert.match(appScript, /localStorage\.removeItem\('3zane-asset-batch-history-v1'\)/);
    assert.match(appScript, /function updateLogQueuePublishResult\(result\)/);
    assert.match(appScript, /desktopBridge\.onPublishAssetProgress\(updateLogQueuePublishResult\)/);
    assert.match(appScript, /status: 'publishing'/);
    assert.match(appScript, /publishedAssetId,/);
    assert.match(electronPreload, /onPublishAssetProgress: \(callback\)/);
    assert.match(electronMain, /onResult: \(result\) => \{[\s\S]*send\('publish-asset-progress', result\)/);
    assert.match(appHtml, /id="library-export-preset-button"/);
    assert.match(appHtml, /option value="collections">Modul Collections lengkap/);
    assert.match(appHtml, /Format playlist asli akan dibuat ulang dengan SoundId baru/);
    assert.match(appHtml, /File tidak disimpan otomatis/);
    assert.doesNotMatch(appScript, /BATCH_HISTORY_KEY|function retryFailedBatch|saveBatchHistory/);
    assert.match(appScript, /async function inspectAssetMetadata\(assetIds, signal\)/);
    assert.match(appScript, /inspectedAssets = await inspectAssetMetadata\(assetIds, operationController\.signal\)/);
    assert.match(appScript, /form\.addEventListener\('submit', async \(event\) =>/);
    assert.match(appScript, /selectView\('direct-id'\);\s+if \(preparedJob\) startLogQueue\(assetIds, namesById\)/);
    assert.match(appScript, /const DOWNLOAD_BATCH_SIZE = 50/);
    assert.match(appScript, /const MAX_REQUEST_DOWNLOAD_BYTES = 128 \* 1024 \* 1024/);
    assert.match(appScript, /for \(let start = 0; start < assetIds\.length; start \+= DOWNLOAD_BATCH_SIZE\)/);
    assert.match(appScript, /errorCode === 'REQUEST_BYTE_LIMIT'/);
    assert.match(appScript, /let pendingRequestAssets = \[\.\.\.requestByteLimitAssetIds\]/);
    assert.match(appScript, /maxTotalBytes: MAX_REQUEST_DOWNLOAD_BYTES/);
    assert.match(appScript, /Continuing automatically with the remaining IDs/);
    assert.doesNotMatch(appScript, /Starting batch|Preparing asset batch|Downloading asset batch|Could not resume batch/);
    assert.match(appHtml, /setiap permintaan server dibatasi 128 MiB dan setiap asset 64 MiB/);
    assert.doesNotMatch(appHtml, /mix batches|budget across chunks/);
    assert.doesNotMatch(appScript, /MAX_JOB_DOWNLOAD_BYTES|downloadedJobBytes/);
    assert.match(appScript, /const METADATA_BATCH_SIZE = 25/);
    assert.match(appScript, /const METADATA_REQUEST_CONCURRENCY = 3/);
    assert.match(appScript, /function getResumableAssetIds\(\)/);
    assert.match(appHtml, /id="download-preflight"/);
    assert.match(appHtml, /src="\/asset-moderation\.js" defer/);
    assert.match(appScript, /assetModeration\.hasRobloxModerationRemovalNotice/);
    assert.match(appScript, /checkbox\.disabled = moderationBlocked/);
    assert.match(appHtml, /id="queue-search"/);
    assert.match(appScript, /metadata endpoint returned mismatched asset IDs/i);
    assert.match(assetExport, /formatPublishedAssetPreset/);
    assert.match(appHtml, /id="library-export-named-txt"/);
    assert.match(appScript, /function exportPublishedNamedTxt/);
    assert.match(appHtml, /\.actions \{ display: flex; flex-wrap: wrap/);
    assert.match(appHtml, /\.action-hint \{ flex: 1 1 100%; min-width: 0; white-space: normal; overflow-wrap: anywhere; \}/);
    assert.match(appHtml, /Selesaikan pemeriksaan keamanan untuk melanjutkan\./);
    assert.doesNotMatch(appHtml, /Global anonymous totals from completed asset requests\./);
    assert.match(appHtml, /class="sidebar-credit"[\s\S]*Profile\.png[\s\S]*Made by 3Zane/);
    assert.match(appHtml, /class="desktop-titlebar-drag"[\s\S]*class="desktop-titlebar-name">3Zane Asset Downloader/);
    assert.match(appHtml, /\.desktop-app \.desktop-titlebar-drag \{[^}]*display: flex; align-items: center;[^}]*-webkit-app-region: no-drag/);
    assert.match(appHtml, /\.desktop-app \.desktop-titlebar-drag \{[^}]*cursor: move;[^}]*-webkit-app-region: no-drag/);
    assert.match(appHtml, /html:has\(body\.desktop-app\) \{[^}]*border-radius: 20px; background: transparent;/);
    assert.match(appHtml, /body\.desktop-app \{[^}]*border-radius: 20px;[^}]*background: transparent;/);
    assert.match(appHtml, /\.desktop-app \.desktop-window-control \{ min-height: 28px; \}/);
    assert.match(appHtml, /\.desktop-window-control::before \{ width: 8px; height: 8px; border-radius: 50%;/);
    assert.match(appHtml, /\.desktop-app main \{[^}]*inset: 42px 0 0;[^}]*width: min\(100% - 44px, 1360px\);[^}]*padding: 14px 0 16px;[^}]*overflow: hidden;/);
    assert.match(appHtml, /\.desktop-app \.app-main \{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain/);
    assert.match(appHtml, /\.desktop-app \.app-sidebar \{ position: relative; top: auto; height: calc\(100vh - 72px\); min-height: 0; overflow: hidden;/);
    assert.match(appHtml, /id="publish-user-account" class="creator-account-summary" hidden/);
    assert.match(appHtml, /appearance: none;[^}]*background-position: right 13px center/);
    assert.match(appHtml, /\.desktop-app \.desktop-titlebar-drag \{[^}]*inset: 0 0 auto 0/);
    assert.match(appHtml, /\.desktop-app\.custom-window-controls-ready \.desktop-titlebar-drag \{ right: 0; \}/);
    assert.match(appHtml, /\.desktop-app:not\(\.custom-window-controls-ready\) \.desktop-window-controls \{ display: none; \}/);
    assert.match(appHtml, /\.desktop-window-controls \{[^}]*-webkit-app-region: no-drag/);
    assert.match(appHtml, /data-window-control="minimize"/);
    assert.match(appHtml, /data-window-control="toggle-maximize"/);
    assert.match(appHtml, /data-window-control="close"/);
    assert.match(appHtml, /background: #d66f6a/);
    assert.match(appHtml, /background: #d4ae63/);
    assert.match(appHtml, /background: #68b58b/);
    assert.match(appHtml, /\.desktop-app \.panel, \.desktop-app \.dashboard-card[^}]*border-radius: 20px/);
    assert.match(appScript, /desktopBridge\.windowControl\(action\)/);
    assert.match(electronPreload, /windowControl: \(action\) => ipcRenderer\.invoke\('window-control', action\)/);
    assert.match(appScript, /desktopTitlebar\.addEventListener\('pointerdown'/);
    assert.match(appScript, /desktopBridge\.beginWindowDrag\(event\.screenX, event\.screenY\)/);
    assert.match(appScript, /desktopBridge\.moveWindowDrag\(pendingWindowDragPoint\.x, pendingWindowDragPoint\.y\)/);
    assert.match(electronPreload, /beginWindowDrag: \(screenX, screenY\) => ipcRenderer\.send\('window-drag-start'/);
    assert.match(electronMain, /ipcMain\.on\('window-drag-start'/);
    assert.match(electronMain, /ipcMain\.on\('window-drag-move'/);
    assert.match(electronMain, /windowDrag\.senderId !== event\.sender\.id/);
    assert.match(electronMain, /mainWindow\.setPosition\(/);
    assert.match(appHtml, /href="https:\/\/discord\.gg\/XjnXXj3JDf"[^>]*target="_blank" rel="noopener noreferrer"/);
    assert.match(appHtml, /class="discord-link"[\s\S]*<svg viewBox="0 0 24 24"/);
    assert.match(appHtml, /#asset-ids:focus \{[^}]*radial-gradient/);
    assert.match(appHtml, /\.results\[data-processing="true"\] \.log summary::after[^}]*content: "Memproses"/);
    assert.match(appHtml, /@keyframes process-pulse/);
    assert.match(appScript, /toLocaleString\('id-ID'\)} \/ \$\{MAX_ASSET_IDS\.toLocaleString\('id-ID'\)\} ID/);
    assert.match(appScript, /results\.dataset\.processing = String\(isLoading\)/);
    assert.match(electronMain, /const APP_URL = 'https:\/\/3zane\.vercel\.app\/app\.html'/);
    assert.match(electronMain, /senderUrl\.origin === APP_ORIGIN && senderUrl\.pathname === '\/app\.html'/);
    assert.match(electronMain, /backgroundThrottling:\s*false/);
    assert.match(appHtml, /id="api-status"[^>]*data-state="checking"/);
    assert.match(appHtml, /id="api-status-text">Memeriksa API…/);
    assert.match(appHtml, /id="live-status-view"/);
    for (const viewName of ['dashboard', 'direct-id', 'published-assets', 'logs', 'access', 'accounts', 'live-status']) {
        assert.match(appHtml, new RegExp(`data-view="${viewName}"`));
    }
    assert.match(appHtml, /id="library-export-csv"/);
    assert.match(appHtml, /id="library-export-txt"/);
    assert.match(appHtml, /id="library-export-luau"/);
    assert.match(appHtml, /id="library-export-custom"/);
    assert.match(appScript, /function escapeLuaString\(value\)/);
    assert.match(appScript, /function exportPublishedCsv\(assets\)/);
    assert.match(appScript, /Nama duplikat/);
    assert.match(electronMain, /recordPublishedAssets\(getPublishedAssetLibraryPath\(\)/);
    assert.match(electronPreload, /getPublishedAssets: \(\) => ipcRenderer\.invoke\('get-published-assets'\)/);
    assert.match(appHtml, /aria-label="Akun Roblox aktif"/);
    assert.match(appHtml, /id="active-account-name"/);
    assert.match(appHtml, /id="active-account-username"/);
    assert.match(appHtml, /id="active-account-avatar"/);
    assert.match(appHtml, /FREEMIUM/);
    assert.match(appHtml, /id="active-cookie-state"/);
    assert.match(appHtml, /id="active-api-key-state"/);
    assert.match(appScript, /function renderActiveAccount\(\)/);
    assert.match(appScript, /UNDUH \+ PUBLIKASI/);
    assert.match(appScript, /if \(selectedType === 'user'\) \{[\s\S]*creatorIdInput\.hidden = true;[\s\S]*publishUserAccount\.textContent = `\$\{user\.displayName\} \(@\$\{user\.name\}\) · User ID: \$\{user\.id\}`/);
    for (const profileField of [
        'roblox-profile-name',
        'roblox-profile-username',
        'roblox-profile-id',
        'roblox-profile-avatar',
        'roblox-cookie-state',
        'open-cloud-key-state',
    ]) {
        assert.match(appHtml, new RegExp(`id="${profileField}"`));
    }
    assert.match(appHtml, /id="roblox-profile-heading">Profil Roblox/);
    assert.match(appScript, /function renderRobloxProfile\(\)/);
    assert.match(appScript, /robloxCookieInput\.placeholder = credentialStatus\.hasRobloxCookie \|\| browserRobloxCookie/);
    assert.match(appScript, /openCloudKeyInput\.placeholder = credentialStatus\.hasOpenCloudApiKey/);
    assert.ok(appScript.includes("'******** (tersimpan; kosongkan untuk tetap menggunakan)'"));
    assert.match(appScript, /const MAX_PUBLISH_FILE_BYTES = 20_000_000/);
    assert.match(appScript, /file\.size > MAX_PUBLISH_FILE_BYTES/);
    assert.match(appHtml, /\.app-shell \{ display: grid; grid-template-columns: 176px minmax\(0, 1fr\);/);
    assert.match(appHtml, /\.desktop-app \.app-shell \{ height: 100%; grid-template-columns: 176px minmax\(0, 1fr\);/);
    assert.doesNotMatch(appHtml, /Publish a local asset|publish-file|publish-display-name|publish-description/);
    assert.doesNotMatch(appScript, /publish-file|publishForm|publishSubmit|publishAsset\(/);
    assert.match(appHtml, /id="detect-creators"/);
    assert.match(appHtml, /id="publish-creator-id"[^>]*disabled/);
    assert.match(appHtml, /id="publish-creator-type"/);
    assert.match(appHtml, /select \{[^}]*color-scheme:\s*dark;[^}]*background-color:\s*#0b1422;/);
    assert.match(appHtml, /select option, select optgroup \{[^}]*background-color:\s*#0b1422;[^}]*color:\s*#e5edf8;/);
    assert.match(appHtml, /<strong>Assets<\/strong> di Access Permissions/);
    assert.match(appHtml, /izin <strong>Read<\/strong> serta <strong>Write<\/strong>/);
    assert.doesNotMatch(appHtml, /The API key must have Assets Create permission and access to the selected creator/);
    assert.match(appScript, /getCredentialStatus/);
    assert.match(appScript, /discoverRobloxCreators/);
    assert.match(appScript, /desktopCredentialBridgeAvailable/);
    assert.match(appScript, /desktopAutoPublishAvailable/);
    assert.match(appScript, /Aplikasi desktop ini sudah usang/);
    assert.match(appScript, /releases\/tag\/desktop-latest/);
    assert.equal(packageJson.build.publish[0].owner, 'zanesirusen');
    assert.equal(packageJson.build.publish[0].repo, '3Zane-Asset-Downloader-Release');
    const releaseWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'desktop-release.yml'), 'utf8');
    assert.match(releaseWorkflow, /DESKTOP_RELEASE_TOKEN/);
    assert.match(releaseWorkflow, /run: npm test/);
    assert.match(releaseWorkflow, /repository: zanesirusen\/3Zane-Asset-Downloader-Release/);
    assert.match(releaseWorkflow, /permissions:\s+contents: read/);
    assert.match(releaseWorkflow, /dist-desktop\/latest\.yml/);
    assert.match(releaseWorkflow, /dist-desktop\/3Zane Asset Downloader\.exe/);
    assert.match(releaseWorkflow, /'3Zane Asset Downloader\.exe'/);
    assert.match(releaseWorkflow, /'3Zane\.Asset\.Downloader\.exe'/);
    assert.match(releaseWorkflow, /dist-desktop\/3Zane-Asset-Downloader-Setup\.exe\.blockmap/);
    assert.match(releaseWorkflow, /Remove unneeded release assets/);
    assert.doesNotMatch(releaseWorkflow, /Create shareable ZIP|Downloader\.zip|dist-desktop\/\*\.blockmap/);
    assert.doesNotMatch(appScript, /Cookie account: .*Found .*group\(s\).*Open Cloud key's permissions are separate/);
    assert.match(appScript, /publishDownloadedAssetsAfterDownload/);
    assert.match(appScript, /Auto-publish skipped for \$\{originalLabel\}/);
    assert.match(appScript, /const skipped = results\.filter\(\(result\) => result\.skipped\)\.length/);
    assert.match(appScript, /dilewati karena batas format Roblox/);
    assert.match(appScript, /Original asset \$\{result\.originalAssetId\}/);
    assert.match(appScript, /published asset ID \$\{result\.assetId\}/);
    assert.match(appScript, /metadata\.description \|\| 'none'/);
    assert.match(appHtml, /id="auto-publish-enabled" type="checkbox" checked/);
    assert.match(appHtml, /file cocok yang pernah diunduh dengan aplikasi ini/i);
    assert.match(appScript, /localStorage\.getItem\('3zane-auto-publish-enabled'\) !== 'false'/);
    assert.match(appScript, /getDownloadedAssets\(inspectedAssets\.map/);
    assert.match(appScript, /wrapper\.dataset\.field = 'description'/);
    assert.match(appHtml, /data-window-control="minimize"/);
    assert.match(electronMain, /ipcMain\.handle\('publish-downloaded-assets'/);
    assert.doesNotMatch(electronMain, /ipcMain\.handle\('publish-asset'/);
    assert.doesNotMatch(electronMain, /Confirm automatic asset publishing|Publish all/);
    assert.doesNotMatch(electronPreload, /publishAsset:|invoke\('publish-asset'/);
    assert.match(electronPreload, /publishDownloadedAssets: \(request\) => ipcRenderer\.invoke\('publish-downloaded-assets', request\)/);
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
    assert.match(appHtml, /cursor:\s*move;\s*user-select:\s*none;\s*-webkit-app-region:\s*no-drag/);
    assert.match(appHtml, /\.desktop-app main \{[^}]*padding: 10px 0 12px;/);
    assert.match(appHtml, /Aktivitas gabungan seluruh pengguna situs web dan aplikasi desktop\./);
    assert.match(appHtml, /Total asset diproses/);
    assert.match(appHtml, /Aktivitas terbaru seluruh pengguna\./);
    assert.match(appHtml, /diperbarui otomatis setiap 3 detik/);
    assert.match(appScript, /const LIVE_STATUS_REFRESH_MS = 3_000;/);
    assert.match(appScript, /Sesi dashboard tidak lagi valid\. Pengaturan akses mungkin berubah\. Masukkan kunci akses saat ini untuk melanjutkan\./);
    assert.match(appScript, /setApiStatus\(true\)/);
    assert.match(appScript, /setApiStatus\(false\)/);
    assert.match(appScript, /document\.addEventListener\('visibilitychange'/);
    assert.match(appScript, /classList\.add\('app-ready', 'startup-complete'\)/);
    assert.match(electronMain, /document\.body\.classList\.add\("startup-complete"\)/);
    const desktopWindow = electronMain.slice(
        electronMain.indexOf('function createWindow()'),
        electronMain.indexOf('async function openDashboard()'),
    );
    const splashWindow = electronMain.slice(
        electronMain.indexOf('async function createSplashWindow()'),
        electronMain.indexOf("app.whenReady()"),
    );
    assert.match(desktopWindow, /transparent:\s*true,[\s\S]*backgroundColor:\s*'#00000000'/);
    assert.match(splashWindow, /transparent:\s*true,[\s\S]*backgroundColor:\s*'#00000000'/);
    assert.match(startupHtml, /body\s*\{[^}]*background:\s*transparent;/);
    assert.match(electronMain, /ipcMain\.handle\('window-control'/);
    assert.match(electronMain, /frame:\s*false/);
    assert.match(electronMain, /createUpdateManager/);
    assert.match(electronMain, /downloadFolderPath \|\|= app\.getPath\('downloads'\)/);
    assert.match(electronMain, /return \{ path: downloadFolderPath \}/);

    const updateManager = fs.readFileSync(path.join(root, 'electron', 'update-manager.cjs'), 'utf8');
    assert.match(updateManager, /UPDATE_CHECK_INTERVAL_MS = 2 \* 60 \* 1000/);
    assert.match(updateManager, /app\.on\('browser-window-focus', checkForUpdates\)/);
    assert.match(updateManager, /new BrowserWindow\(\{/);
    assert.match(updateManager, /preload: path\.join\(directory, 'update-notification-preload\.cjs'\)/);
    assert.match(updateManager, /quitAndInstall\(false, true\)/);
    assert.match(updateManager, /PORTABLE_EXECUTABLE_DIR/);
    const updateNotification = fs.readFileSync(path.join(root, 'electron', 'update-notification.html'), 'utf8');
    const updatePreload = fs.readFileSync(path.join(root, 'electron', 'update-notification-preload.cjs'), 'utf8');
    assert.match(updateNotification, /Versi baru siap dipasang/);
    assert.match(updateNotification, /Nanti saja/);
    assert.match(updateNotification, /Mulai ulang sekarang/);
    assert.match(updateNotification, /border-radius: 22px/);
    assert.match(updatePreload, /ipcRenderer\.send\('update-notification-action', action\)/);
    const installer = fs.readFileSync(path.join(root, 'build', 'installer.nsh'), 'utf8');
    assert.match(installer, /MUI_BGCOLOR "090704"/);
    assert.match(installer, /MUI_TEXTCOLOR "F4E7C3"/);
    assert.match(installer, /Selamat datang di 3Zane Asset Downloader/);
    assert.match(installer, /Wizard ini akan memasang 3Zane Asset Downloader/);
    assert.match(appScript, /Lokasi unduhan default browser \(jalur disembunyikan\)/);
});
