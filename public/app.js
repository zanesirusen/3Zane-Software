'use strict';

const form = document.querySelector('#download-form');
const button = document.querySelector('#submit');
const cancelButton = document.querySelector('#cancel-process');
const clearAllButton = document.querySelector('#clear-all');
const results = document.querySelector('#results');
const assetList = document.querySelector('#asset-list');
const resultCount = document.querySelector('#result-count');
const status = document.querySelector('#status');
const logList = document.querySelector('#execution-log');
const logHistoryList = document.querySelector('#log-history-list');
const logHistorySummary = document.querySelector('#queue-summary');
const clearLogHistoryButton = document.querySelector('#clear-log-history');
const logHistorySearch = document.querySelector('#queue-search');
const logHistoryStatusFilter = document.querySelector('#queue-status-filter');
const logHistoryPageLabel = document.querySelector('#queue-page-label');
const logHistoryPrevious = document.querySelector('#queue-previous');
const logHistoryNext = document.querySelector('#queue-next');
const resumeQueueButton = document.querySelector('#resume-queue');
const meter = document.querySelector('#meter');
const meterFill = document.querySelector('#meter-fill');
const turnstileContainer = document.querySelector('#turnstile-container');
const folderButton = document.querySelector('#choose-folder');
const folderStatus = document.querySelector('#folder-status');
const folderPath = document.querySelector('#folder-path');
const assetInput = document.querySelector('#asset-ids');
const assetIdCount = document.querySelector('#asset-id-count');
const preflightPanel = document.querySelector('#download-preflight');
const preflightSummary = document.querySelector('#preflight-summary');
const preflightFilter = document.querySelector('#preflight-filter');
const preflightSelectionCount = document.querySelector('#preflight-selection-count');
const preflightSelectVisible = document.querySelector('#preflight-select-visible');
const preflightSelectNone = document.querySelector('#preflight-select-none');
const preflightStartButton = document.querySelector('#preflight-start');
const assetListPageLabel = document.querySelector('#asset-list-page-label');
const assetListPrevious = document.querySelector('#asset-list-previous');
const assetListNext = document.querySelector('#asset-list-next');
const assetListPagination = document.querySelector('#asset-list-pagination');
const assetFileInput = document.querySelector('#asset-file-input');
const autoPublishSetting = document.querySelector('#auto-publish-setting');
const autoPublishCheckbox = document.querySelector('#auto-publish-enabled');
const accessForm = document.querySelector('#access-form');
const accessKeyInput = document.querySelector('#access-key');
const accessSubmit = document.querySelector('#access-submit');
const accessError = document.querySelector('#access-error');
const sidebarButtons = [...document.querySelectorAll('.sidebar-nav [data-view]')];
const liveStatusView = document.querySelector('#live-status-view');
const liveStatusUpdated = document.querySelector('#live-status-updated');
const liveActivityList = document.querySelector('#live-activity-list');
const apiStatus = document.querySelector('#api-status');
const accountForm = document.querySelector('#account-form');
const robloxCookieInput = document.querySelector('#roblox-cookie');
const openCloudKeyInput = document.querySelector('#open-cloud-key');
const accountStatus = document.querySelector('#account-status');
const clearCredentialsButton = document.querySelector('#clear-credentials');
const creatorTypeInput = document.querySelector('#publish-creator-type');
const creatorIdInput = document.querySelector('#publish-creator-id');
const publishUserAccount = document.querySelector('#publish-user-account');
const publishedAssetsNav = document.querySelector('#published-assets-nav');
const publishedAssetsList = document.querySelector('#published-assets-list');
const librarySearchInput = document.querySelector('#library-search');
const libraryTypeFilter = document.querySelector('#library-type-filter');
const libraryFolderFilter = document.querySelector('#library-folder-filter');
const libraryTagFilter = document.querySelector('#library-tag-filter');
const libraryCount = document.querySelector('#library-count');
const librarySelectionCount = document.querySelector('#library-selection-count');
const libraryStatus = document.querySelector('#library-status');
const libraryTemplate = document.querySelector('#library-template');
const libraryExportPreset = document.querySelector('#library-export-preset');
const detectCreatorsButton = document.querySelector('#detect-creators');
const creatorDetectionStatus = document.querySelector('#creator-detection-status');
const robloxProfileName = document.querySelector('#roblox-profile-name');
const robloxProfileUsername = document.querySelector('#roblox-profile-username');
const robloxProfileId = document.querySelector('#roblox-profile-id');
const robloxProfileAvatar = document.querySelector('#roblox-profile-avatar');
const robloxProfileInitial = document.querySelector('#roblox-profile-initial');
const robloxCookieState = document.querySelector('#roblox-cookie-state');
const openCloudKeyState = document.querySelector('#open-cloud-key-state');
const dashboardAccessStatus = document.querySelector('#dashboard-access-status');
const activeAccountName = document.querySelector('#active-account-name');
const activeAccountUsername = document.querySelector('#active-account-username');
const activeAccountAvatar = document.querySelector('#active-account-avatar');
const activeAccountInitial = document.querySelector('#active-account-initial');
const activeAccountCookieState = document.querySelector('#active-cookie-state');
const activeAccountApiKeyState = document.querySelector('#active-api-key-state');
const activeAccountModeState = document.querySelector('#active-mode-state');
const activeAccountStatus = document.querySelector('#active-account-status');
const desktopBridge = window.zaneDesktop;
const windowControlButtons = [...document.querySelectorAll('[data-window-control]')];
const desktopCredentialMethods = [
    'getCredentialStatus',
    'getRobloxCookieForDownload',
    'discoverRobloxCreators',
    'saveCredential',
    'clearCredential',
];
const desktopCredentialBridgeAvailable = Boolean(desktopBridge
    && desktopCredentialMethods.every((method) => typeof desktopBridge[method] === 'function'));
const desktopAutoPublishAvailable = typeof desktopBridge?.publishDownloadedAssets === 'function'
    && typeof desktopBridge?.getDownloadedAssets === 'function';
const desktopPublishedLibraryAvailable = ['clearPublishedAssets', 'getPublishedAssets', 'updatePublishedAsset', 'removePublishedAssets']
    .every((method) => typeof desktopBridge?.[method] === 'function');
const desktopUpdateUrl = 'https://github.com/zanesirusen/3Zane-Asset-Downloader-Release/releases/tag/desktop-latest';
const assetIdParser = window.zaneAssetIdImport;
const assetModeration = window.zaneAssetModeration;
const assetExport = window.zaneAssetExport;
const appViews = {
    dashboard: document.querySelector('#dashboard-view'),
    'direct-id': document.querySelector('#direct-id-view'),
    'published-assets': document.querySelector('#published-assets-view'),
    logs: document.querySelector('#logs-view'),
    access: document.querySelector('#access-view'),
    accounts: document.querySelector('#accounts-view'),
    'live-status': liveStatusView,
};
const MAX_ASSET_IDS = 1000;
const MAX_IMPORT_BYTES = 1024 * 1024;
const MAX_REQUEST_DOWNLOAD_BYTES = 128 * 1024 * 1024;
const DOWNLOAD_REQUEST_TIMEOUT_MS = 270_000;
const DOWNLOAD_BATCH_SIZE = 50;
const METADATA_BATCH_SIZE = 25;
const METADATA_REQUEST_CONCURRENCY = 3;
const LOG_HISTORY_PAGE_SIZE = 50;
const ASSET_LIST_PAGE_SIZE = 50;
const DOWNLOAD_RESUME_ATTEMPTS = 3;
const ASSET_RETRY_ROUNDS = 2;
const LIVE_STATUS_REFRESH_MS = 3_000;
const LIVE_STATUS_TIMEOUT_MS = 5_000;
const MAX_PUBLISH_FILE_BYTES = 20_000_000;
let downloadDirectory = null;
let downloadFolderPath = null;
const importedAssetNames = new Map();
const LOG_HISTORY_KEY = '3zane-asset-log-history-v1';
const MAX_LOG_HISTORY = 1000;
try {
    localStorage.removeItem('3zane-asset-batch-history-v1');
} catch (error) {
    console.error('Could not remove obsolete asset batch history:', error);
}
let logHistory = readLogHistory();
let activeLogBatchId = '';
let pendingDownloadPreflight = null;
let logHistoryPage = 0;
let inspectedAssetRecords = [];
let assetListPage = 0;
let preflightSelectedAssetIds = new Set();
const assetProcessingStates = new Map();
let logHistoryStorageError = '';
let logHistoryRenderTimer = null;
let logHistorySaveTimer = null;
let turnstileScriptPromise;
let activeOperationController = null;
let clearAfterCancel = false;
let liveStatusTimer = null;
let liveStatusLoading = false;
let renderedActivity = null;
let browserRobloxCookie = '';
let discoveredCreators = null;
let creatorDiscoveryLoaded = false;
let creatorDiscoveryError = '';
let credentialStatus = { hasRobloxCookie: false, hasOpenCloudApiKey: false };
let publishedAssets = [];
const selectedPublishedAssetIds = new Set();
let accessToken = localStorage.getItem('3zane-access-token') || '';
if (!accessToken) {
    accessToken = sessionStorage.getItem('3zane-access-token') || '';
    if (accessToken) {
        localStorage.setItem('3zane-access-token', accessToken);
        sessionStorage.removeItem('3zane-access-token');
    }
}

if (desktopBridge) document.body.classList.add('desktop-app', 'app-ready');
publishedAssetsNav.hidden = !desktopPublishedLibraryAvailable;
autoPublishSetting.hidden = !desktopBridge;
autoPublishCheckbox.checked = localStorage.getItem('3zane-auto-publish-enabled') !== 'false';
autoPublishCheckbox.addEventListener('change', () => {
    localStorage.setItem('3zane-auto-publish-enabled', String(autoPublishCheckbox.checked));
});
if (typeof desktopBridge?.windowControl === 'function') {
    document.body.classList.add('custom-window-controls-ready');
}
const desktopTitlebar = document.querySelector('.desktop-titlebar-drag');
let windowDragActive = false;
let windowDragFrame = 0;
let pendingWindowDragPoint = null;
if (desktopTitlebar
    && typeof desktopBridge?.beginWindowDrag === 'function'
    && typeof desktopBridge?.moveWindowDrag === 'function'
    && typeof desktopBridge?.endWindowDrag === 'function') {
    const finishWindowDrag = () => {
        if (!windowDragActive) return;
        if (windowDragFrame) cancelAnimationFrame(windowDragFrame);
        windowDragFrame = 0;
        if (pendingWindowDragPoint) {
            desktopBridge.moveWindowDrag(pendingWindowDragPoint.x, pendingWindowDragPoint.y);
            pendingWindowDragPoint = null;
        }
        windowDragActive = false;
        desktopBridge.endWindowDrag();
    };
    desktopTitlebar.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !event.isPrimary || event.target.closest('button')) return;
        windowDragActive = true;
        desktopBridge.beginWindowDrag(event.screenX, event.screenY);
        desktopTitlebar.setPointerCapture(event.pointerId);
        event.preventDefault();
    });
    desktopTitlebar.addEventListener('pointermove', (event) => {
        if (!windowDragActive) return;
        pendingWindowDragPoint = { x: event.screenX, y: event.screenY };
        if (windowDragFrame) return;
        windowDragFrame = requestAnimationFrame(() => {
            windowDragFrame = 0;
            if (!windowDragActive || !pendingWindowDragPoint) return;
            desktopBridge.moveWindowDrag(pendingWindowDragPoint.x, pendingWindowDragPoint.y);
            pendingWindowDragPoint = null;
        });
    });
    desktopTitlebar.addEventListener('pointerup', finishWindowDrag);
    desktopTitlebar.addEventListener('pointercancel', finishWindowDrag);
    desktopTitlebar.addEventListener('lostpointercapture', finishWindowDrag);
    window.addEventListener('blur', finishWindowDrag);
}
if (accessToken) document.body.classList.add('access-granted');
for (const control of windowControlButtons) {
    control.addEventListener('click', async () => {
        if (typeof desktopBridge?.windowControl !== 'function') return;
        try {
            const action = control.dataset.windowControl;
            const isMaximized = await desktopBridge.windowControl(action);
            if (action === 'toggle-maximize') {
                control.setAttribute('aria-label', isMaximized ? 'Pulihkan jendela' : 'Maksimalkan jendela');
                control.title = isMaximized ? 'Pulihkan' : 'Maksimalkan';
            }
        } catch (error) {
            logEvent(`Window control failed: ${error.message || 'unknown error'}.`, 'error');
        }
    });
}
document.querySelector('#desktop-credential-note').hidden = Boolean(desktopBridge);
if (!desktopBridge) {
    openCloudKeyInput.disabled = true;
    detectCreatorsButton.disabled = true;
    detectCreatorsButton.title = 'Deteksi akun dan grup hanya tersedia di aplikasi desktop.';
} else if (!desktopCredentialBridgeAvailable) {
    const updateMessage = `Aplikasi desktop ini sudah usang dan tidak dapat mengelola kredensial. Pasang versi terbaru dari ${desktopUpdateUrl}.`;
    document.querySelector('#save-credentials').disabled = true;
    clearCredentialsButton.disabled = true;
    detectCreatorsButton.disabled = true;
    robloxCookieInput.disabled = true;
    openCloudKeyInput.disabled = true;
    accountStatus.textContent = updateMessage;
    accountStatus.dataset.state = 'error';
    creatorDetectionStatus.textContent = updateMessage;
    creatorDetectionStatus.dataset.state = 'error';
}
dashboardAccessStatus.textContent = accessToken ? 'Sesi dashboard terbuka.' : 'Sesi dashboard terkunci.';

function grantDashboardAccess(token) {
    accessToken = token;
    localStorage.setItem('3zane-access-token', token);
    document.body.classList.add('access-granted');
    accessError.textContent = '';
    dashboardAccessStatus.textContent = 'Sesi dashboard terbuka.';
    startLiveStatusPolling();
}

function lockDashboard(message) {
    accessToken = '';
    localStorage.removeItem('3zane-access-token');
    document.body.classList.remove('access-granted');
    dashboardAccessStatus.textContent = 'Sesi dashboard terkunci.';
    accessError.textContent = message;
    accessKeyInput.value = '';
    accessKeyInput.focus();
}

async function apiFetch(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);
    const response = await fetch(url, { ...options, headers });
    if (response.status === 401 && response.headers.get('www-authenticate') === 'Bearer') {
        lockDashboard('Sesi dashboard tidak lagi valid. Pengaturan akses mungkin berubah. Masukkan kunci akses saat ini untuk melanjutkan.');
        activeOperationController?.abort(new DOMException('Dashboard access expired.', 'AbortError'));
    }
    return response;
}

async function restoreAccessSession() {
    if (!accessToken) return;
    try {
        const response = await fetch('/api/access', {
            headers: { authorization: `Bearer ${accessToken}` },
            cache: 'no-store',
        });
        if (response.status === 401) {
            lockDashboard('Sesi dashboard tidak lagi valid. Pengaturan akses mungkin berubah. Masukkan kunci akses saat ini untuk melanjutkan.');
        }
        else if (response.ok) startLiveStatusPolling();
    } catch (error) {
        console.warn('[3Zane] Could not verify the saved access session:', error);
    }
}

accessForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    accessSubmit.disabled = true;
    accessError.textContent = 'Memverifikasi kunci akses…';
    try {
        const response = await fetch('/api/access', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ key: accessKeyInput.value }),
            cache: 'no-store',
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || typeof result?.accessToken !== 'string') {
            throw new Error(result?.error || `Verifikasi akses gagal (HTTP ${response.status}).`);
        }
        accessKeyInput.value = '';
        grantDashboardAccess(result.accessToken);
    } catch (error) {
        accessError.textContent = error instanceof Error ? error.message : 'Tidak dapat memverifikasi kunci akses.';
    } finally {
        accessSubmit.disabled = false;
    }
});

void restoreAccessSession();

function renderLiveStatus(snapshot) {
    const success = BigInt(snapshot.success);
    const failed = BigInt(snapshot.failed);
    const total = success + failed;
    document.querySelector('#live-total').textContent = total.toLocaleString('id-ID');
    document.querySelector('#live-success').textContent = success.toLocaleString('id-ID');
    document.querySelector('#live-failed').textContent = failed.toLocaleString('id-ID');
    const tenthsPercent = total ? Number((success * 1000n) / total) : 0;
    document.querySelector('#live-rate').textContent = `${(tenthsPercent / 10).toFixed(1)}%`;

    const activitySignature = JSON.stringify(snapshot.recentActivity);
    if (renderedActivity === activitySignature) return;
    renderedActivity = activitySignature;
    liveActivityList.replaceChildren();
    if (!snapshot.recentActivity.length) {
        const empty = document.createElement('li');
        empty.className = 'activity-empty';
        empty.textContent = 'Belum ada aktivitas.';
        liveActivityList.append(empty);
        return;
    }
    for (const entry of snapshot.recentActivity) {
        const successful = BigInt(entry.success);
        const unsuccessful = BigInt(entry.failed);
        const row = document.createElement('li');
        row.className = 'activity-row';
        row.dataset.kind = successful && unsuccessful ? 'mixed' : unsuccessful ? 'failed' : 'success';
        const indicator = document.createElement('span');
        indicator.className = 'activity-indicator';
        indicator.setAttribute('aria-hidden', 'true');
        const summary = document.createElement('span');
        summary.textContent = successful && unsuccessful
            ? `${successful.toLocaleString('id-ID')} berhasil · ${unsuccessful.toLocaleString('id-ID')} gagal`
            : unsuccessful
                ? `${unsuccessful.toLocaleString('id-ID')} asset gagal diproses`
                : `${successful.toLocaleString('id-ID')} asset berhasil diproses`;
        const timestamp = document.createElement('time');
        timestamp.className = 'activity-time';
        timestamp.dateTime = new Date(entry.at).toISOString();
        timestamp.textContent = new Date(entry.at).toLocaleString('id-ID');
        row.append(indicator, summary, timestamp);
        liveActivityList.append(row);
    }
}

function setApiStatus(online) {
    const nextState = online ? 'online' : 'offline';
    if (apiStatus.dataset.state === nextState) return;
    apiStatus.dataset.state = nextState;
    apiStatus.querySelector('span:last-child').textContent = online ? 'API Aktif' : 'API Tidak Aktif';
}

async function refreshLiveStatus() {
    if (!accessToken || liveStatusLoading || document.hidden) return;
    liveStatusLoading = true;
    try {
        const response = await apiFetch('/api/status', {
            cache: 'no-store',
            signal: AbortSignal.timeout(LIVE_STATUS_TIMEOUT_MS),
        });
        const snapshot = await response.json().catch(() => null);
        if (!response.ok) throw new Error(snapshot?.error || `Live status unavailable (HTTP ${response.status}).`);
        if (!/^\d+$/.test(snapshot?.success) || !/^\d+$/.test(snapshot?.failed)
            || !Array.isArray(snapshot?.recentActivity)
            || (snapshot.updatedAt !== null && !Number.isFinite(Date.parse(snapshot.updatedAt)))
            || !snapshot.recentActivity.every((entry) => /^\d+$/.test(entry?.success)
                && /^\d+$/.test(entry?.failed)
                && Number.isFinite(Date.parse(entry?.at)))) {
            throw new Error('Live status returned an invalid response.');
        }
        setApiStatus(true);
        renderLiveStatus(snapshot);
        liveStatusUpdated.textContent = snapshot.updatedAt
            ? `Diperbarui ${new Date(snapshot.updatedAt).toLocaleTimeString('id-ID')}`
            : 'Menunggu aktivitas pertama';
    } catch {
        setApiStatus(false);
        liveStatusUpdated.textContent = 'Koneksi terputus — menghubungkan kembali…';
    } finally {
        liveStatusLoading = false;
    }
}

function startLiveStatusPolling() {
    if (liveStatusTimer) return;
    void refreshLiveStatus();
    liveStatusTimer = window.setInterval(() => void refreshLiveStatus(), LIVE_STATUS_REFRESH_MS);
}

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refreshLiveStatus();
});

function selectView(selectedView) {
    if (!appViews[selectedView]) return;
    for (const buttonElement of sidebarButtons) {
        if (buttonElement.dataset.view === selectedView) buttonElement.setAttribute('aria-current', 'page');
        else buttonElement.removeAttribute('aria-current');
    }
    for (const [viewName, view] of Object.entries(appViews)) {
        view.hidden = viewName !== selectedView;
    }
    if (selectedView === 'live-status') void refreshLiveStatus();
    if (selectedView === 'published-assets') void refreshPublishedAssets();
}

function setLibraryStatus(message, isError = false) {
    libraryStatus.textContent = message;
    libraryStatus.dataset.state = isError ? 'error' : 'ready';
}

function filteredPublishedAssets() {
    const query = librarySearchInput.value.trim().toLocaleLowerCase();
    const selectedType = libraryTypeFilter.value;
    const selectedFolder = libraryFolderFilter.value;
    const selectedTag = libraryTagFilter.value.trim().toLocaleLowerCase();
    return publishedAssets.filter((asset) => {
        if (selectedType && asset.assetType !== selectedType) return false;
        if (selectedFolder && (asset.folder || '') !== selectedFolder) return false;
        if (selectedTag && !(asset.tags || []).some((tag) => tag.toLocaleLowerCase().includes(selectedTag))) return false;
        if (!query) return true;
        const searchable = [
            asset.assetId,
            asset.name,
            asset.assetType,
            asset.creatorName,
            asset.creatorId,
            asset.originalAssetId,
            asset.originalName,
            asset.folder,
            ...(asset.tags || []),
        ].join(' ').toLocaleLowerCase();
        return searchable.includes(query);
    });
}

function refreshLibraryFolderFilter() {
    const currentValue = libraryFolderFilter.value;
    const folders = [...new Set(publishedAssets.map((asset) => asset.folder).filter(Boolean))]
        .sort((left, right) => left.localeCompare(right));
    libraryFolderFilter.replaceChildren(new Option('Semua folder', ''));
    for (const folder of folders) libraryFolderFilter.add(new Option(folder, folder));
    if (folders.includes(currentValue)) libraryFolderFilter.value = currentValue;
}

function renderPublishedAssets() {
    const visibleAssets = filteredPublishedAssets();
    const normalizedNames = new Map();
    for (const asset of publishedAssets) {
        const key = asset.name.trim().toLocaleLowerCase();
        normalizedNames.set(key, (normalizedNames.get(key) || 0) + 1);
    }
    libraryCount.textContent = `${visibleAssets.length} ditampilkan · ${publishedAssets.length} terpublikasi`;
    librarySelectionCount.textContent = `${selectedPublishedAssetIds.size} dipilih`;
    publishedAssetsList.replaceChildren();
    if (!visibleAssets.length) {
        const empty = document.createElement('p');
        empty.className = 'library-empty';
        empty.textContent = publishedAssets.length
            ? 'Tidak ada asset terpublikasi yang cocok dengan filter ini.'
            : 'Belum ada publikasi terkonfirmasi. Asset yang berhasil dipublikasikan akan tampil di sini.';
        publishedAssetsList.append(empty);
        return;
    }

    for (const asset of visibleAssets) {
        const entry = document.createElement('article');
        entry.className = 'library-entry';
        entry.dataset.assetId = asset.assetId;
        const top = document.createElement('div');
        top.className = 'library-entry-top';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.dataset.librarySelect = '';
        checkbox.checked = selectedPublishedAssetIds.has(asset.assetId);
        checkbox.setAttribute('aria-label', `Pilih ${asset.name} (${asset.assetId})`);
        const details = document.createElement('div');
        const title = document.createElement('div');
        title.className = 'library-entry-name';
        title.textContent = asset.name;
        const meta = document.createElement('div');
        meta.className = 'library-entry-meta';
        const created = Number.isFinite(Date.parse(asset.createdAt))
            ? new Date(asset.createdAt).toLocaleString('id-ID')
            : 'Tanggal tidak tersedia';
        meta.textContent = `${asset.assetType} · ID ${asset.assetId} · ${asset.creatorName || `${asset.creatorType} ${asset.creatorId}`} · ${created}`
            + (asset.originalAssetId ? ` · sumber ${asset.originalName || asset.originalAssetId} (${asset.originalAssetId})` : '');
        details.append(title, meta);
        const state = document.createElement('span');
        const duplicateCount = normalizedNames.get(asset.name.trim().toLocaleLowerCase()) || 0;
        state.className = 'library-entry-state';
        state.textContent = duplicateCount > 1 ? `Nama duplikat ×${duplicateCount}` : (asset.moderationState || 'Terpublikasi');
        if (duplicateCount > 1) state.dataset.state = 'duplicate';
        top.append(checkbox, details, state);

        const fields = document.createElement('div');
        fields.className = 'library-entry-fields';
        const folder = document.createElement('input');
        folder.type = 'text';
        folder.maxLength = 80;
        folder.dataset.libraryFolder = '';
        folder.value = asset.folder || '';
        folder.placeholder = 'Folder';
        folder.setAttribute('aria-label', `Folder untuk ${asset.name}`);
        const tags = document.createElement('input');
        tags.type = 'text';
        tags.maxLength = 820;
        tags.dataset.libraryTags = '';
        tags.value = (asset.tags || []).join(', ');
        tags.placeholder = 'Tag, pisahkan dengan koma';
        tags.setAttribute('aria-label', `Tag untuk ${asset.name}`);
        const save = document.createElement('button');
        save.type = 'button';
        save.className = 'button-secondary';
        save.dataset.librarySave = '';
        save.textContent = 'Simpan pengelompokan';
        fields.append(folder, tags, save);
        entry.append(top, fields);
        publishedAssetsList.append(entry);
    }
}

async function refreshPublishedAssets() {
    if (!desktopPublishedLibraryAvailable) {
        setLibraryStatus('Pustaka asset terpublikasi tersedia di aplikasi desktop versi terbaru.', true);
        return;
    }
    try {
        const result = await desktopBridge.getPublishedAssets();
        if (!Array.isArray(result) || result.some((asset) => !asset
            || typeof asset.assetId !== 'string' || !/^\d{1,20}$/.test(asset.assetId)
            || typeof asset.name !== 'string' || typeof asset.assetType !== 'string'
            || !Array.isArray(asset.tags))) {
            throw new Error('Pustaka asset terpublikasi mengembalikan respons yang tidak valid.');
        }
        publishedAssets = result;
        const availableIds = new Set(publishedAssets.map((asset) => asset.assetId));
        for (const assetId of selectedPublishedAssetIds) {
            if (!availableIds.has(assetId)) selectedPublishedAssetIds.delete(assetId);
        }
        refreshLibraryFolderFilter();
        renderPublishedAssets();
        setLibraryStatus(publishedAssets.length
            ? `${publishedAssets.length} asset terpublikasi yang tersimpan secara lokal berhasil dimuat.`
            : 'Asset akan dicatat di sini setelah Roblox mengonfirmasi ID asset baru.');
    } catch (error) {
        setLibraryStatus(`Tidak dapat memuat asset terpublikasi: ${error.message || 'kesalahan tidak diketahui'}.`, true);
    }
}

async function clearPublishedAssetsForNewDownload() {
    if (!desktopBridge) return null;
    if (!desktopPublishedLibraryAvailable) {
        throw new Error('Update the desktop app to automatically clear the Published library before downloading.');
    }
    const removedCount = await desktopBridge.clearPublishedAssets();
    if (!Number.isSafeInteger(removedCount) || removedCount < 0) {
        throw new Error('The Published library returned an invalid clear result.');
    }
    publishedAssets = [];
    selectedPublishedAssetIds.clear();
    refreshLibraryFolderFilter();
    renderPublishedAssets();
    setLibraryStatus('Published library cleared for the new download. Roblox assets were not deleted.');
    return removedCount;
}

function selectedOrFilteredPublishedAssets() {
    return selectedPublishedAssetIds.size
        ? publishedAssets.filter((asset) => selectedPublishedAssetIds.has(asset.assetId))
        : filteredPublishedAssets();
}

// escapeLuaString: mirrors the same function in asset-export.js for use in app-level exports.
function escapeLuaString(value) {
    const escaped = Array.from(String(value), (character) => {
        if (character === '\\') return '\\\\';
        if (character === '"') return '\\"';
        const codePoint = character.codePointAt(0);
        if (codePoint < 32 || codePoint === 127) return `\\${String(codePoint).padStart(3, '0')}`;
        return character;
    }).join('');
    return `"${escaped}"`;
}

function exportPublishedText(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function csvField(value) {
    const rawText = String(value ?? '');
    const text = /^[\t\r ]*[=+\-@]/.test(rawText) ? `'${rawText}` : rawText;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function copyPublishedValues(values) {
    if (!values.length) {
        setLibraryStatus('Tidak ada asset yang cocok dengan pilihan atau filter saat ini.', true);
        return;
    }
    try {
        await navigator.clipboard.writeText(values.join('\n'));
        setLibraryStatus(`${values.length} ID asset disalin ke papan klip.`);
    } catch (error) {
        setLibraryStatus(`Tidak dapat menyalin ke papan klip: ${error.message || 'akses papan klip ditolak'}.`, true);
    }
}

function exportPublishedCsv(assets) {
    const headers = ['assetId', 'name', 'assetType', 'playbackSpeed', 'creatorType', 'creatorId', 'creatorName', 'originalAssetId', 'originalName', 'createdAt', 'moderationState', 'folder', 'tags'];
    const rows = assets.map((asset) => [
        asset.assetId, asset.name, asset.assetType, asset.playbackSpeed ?? '', asset.creatorType, asset.creatorId, asset.creatorName,
        asset.originalAssetId, asset.originalName, asset.createdAt, asset.moderationState, asset.folder,
        (asset.tags || []).join('|'),
    ]);
    exportPublishedText('3zane-published-assets.csv', `\ufeff${[headers, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');
}

function exportPublishedLuau(assets) {
    const rows = assets.map((asset) => `    { name = ${escapeLuaString(asset.name)}, id = ${escapeLuaString(`rbxassetid://${asset.assetId}`)}, type = ${escapeLuaString(asset.assetType)}, originalId = ${escapeLuaString(asset.originalAssetId || '')}${asset.playbackSpeed === undefined ? '' : `, PlaybackSpeed = ${asset.playbackSpeed}`} },`);
    exportPublishedText('3zane-published-assets.luau', `return {\n${rows.join('\n')}\n}\n`, 'text/plain;charset=utf-8');
}

function exportPublishedNamedTxt(assets) {
    const rows = assets.map((asset) => `{ ${escapeLuaString(asset.name)}, ${asset.assetId} },`);
    exportPublishedText('3zane-published-assets-names.txt', `${rows.join('\n')}${rows.length ? '\n' : ''}`, 'text/plain;charset=utf-8');
}

function exportPublishedCustom(assets) {
    const template = libraryTemplate.value;
    if (!template.trim() || template.length > 500) {
        setLibraryStatus('Templat khusus harus berisi 1–500 karakter.', true);
        return;
    }
    const placeholders = [...template.matchAll(/\{([^{}]+)\}/g)].map(([, name]) => name);
    const allowed = new Set(['id', 'uri', 'name', 'type', 'originalId', 'playbackSpeed']);
    const unsupported = placeholders.find((name) => !allowed.has(name));
    if (unsupported) {
        setLibraryStatus(`Placeholder templat khusus tidak dikenal: {${unsupported}}.`, true);
        return;
    }
    const lines = assets.map((asset) => template.replace(/\{(id|uri|name|type|originalId|playbackSpeed)\}/g, (_match, placeholder) => {
        if (placeholder === 'id') return asset.assetId;
        if (placeholder === 'uri') return escapeLuaString(`rbxassetid://${asset.assetId}`);
        if (placeholder === 'name') return escapeLuaString(asset.name);
        if (placeholder === 'type') return escapeLuaString(asset.assetType);
        if (placeholder === 'playbackSpeed') return asset.playbackSpeed === undefined ? 'nil' : String(asset.playbackSpeed);
        return asset.originalAssetId || 'nil';
    }));
    exportPublishedText('3zane-published-assets-custom.txt', `${lines.join('\n')}\n`, 'text/plain;charset=utf-8');
}

function exportPublishedPreset(assets, presetName) {
    if (!assets.length) {
        setLibraryStatus('Tidak ada asset yang cocok dengan pilihan atau filter saat ini.', true);
        return;
    }
    try {
        const content = assetExport.formatPublishedAssetPreset(assets, presetName);
        exportPublishedText(`3zane-published-assets-${presetName}.luau`, content, 'text/plain;charset=utf-8');
        const exportedCount = presetName === 'collections'
            ? assets.filter((asset) => asset.collectionName || asset.playbackSpeed !== undefined).length
            : assets.length;
        const omittedCount = assets.length - exportedCount;
        setLibraryStatus(`${exportedCount} asset diekspor menggunakan preset ${libraryExportPreset.selectedOptions[0].textContent}.${omittedCount ? ` ${omittedCount} asset tanpa metadata koleksi atau PlaybackSpeed tidak disertakan.` : ''}`);
    } catch (error) {
        setLibraryStatus(`Tidak dapat memformat preset ekspor yang dipilih: ${error.message || 'data ekspor tidak valid'}.`, true);
        return;
    }
}

function readLogHistory() {
    try {
        const stored = JSON.parse(localStorage.getItem(LOG_HISTORY_KEY) || '[]');
        if (!Array.isArray(stored)) return [];
        const validStatuses = new Set(['queued', 'inspecting', 'downloading', 'downloaded', 'publishing', 'published', 'pending', 'failed', 'skipped', 'cancelled']);
        const interruptedStatuses = new Set(['queued', 'inspecting', 'downloading', 'publishing']);
        return stored.filter((entry) => entry && typeof entry.id === 'string'
            && typeof entry.batchId === 'string'
            && typeof entry.originalAssetId === 'string' && /^\d{1,20}$/.test(entry.originalAssetId)
            && typeof entry.status === 'string' && validStatuses.has(entry.status))
            .map((entry) => ({
                id: entry.id,
                batchId: entry.batchId,
                createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : '',
                updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
                name: typeof entry.name === 'string' ? entry.name.slice(0, 500) : `Asset ${entry.originalAssetId}`,
                originalAssetId: entry.originalAssetId,
                publishedAssetId: typeof entry.publishedAssetId === 'string' && /^\d{1,20}$/.test(entry.publishedAssetId)
                    ? entry.publishedAssetId
                    : '',
                status: interruptedStatuses.has(entry.status) ? 'cancelled' : entry.status,
                filename: typeof entry.filename === 'string' ? entry.filename.slice(0, 260) : '',
                message: interruptedStatuses.has(entry.status)
                    ? 'The previous session ended before this asset finished processing.'
                    : typeof entry.message === 'string' ? entry.message.slice(0, 1000) : '',
            }))
            .slice(0, MAX_LOG_HISTORY);
    } catch (error) {
        console.error('Could not load asset log history:', error);
        return [];
    }
}

function persistLogHistory(immediate = false) {
    if (!immediate) {
        if (logHistoryRenderTimer === null) {
            logHistoryRenderTimer = window.setTimeout(() => {
                logHistoryRenderTimer = null;
                renderLogHistory();
            }, 100);
        }
        if (logHistorySaveTimer !== null) window.clearTimeout(logHistorySaveTimer);
        logHistorySaveTimer = window.setTimeout(() => {
            logHistorySaveTimer = null;
            persistLogHistory(true);
        }, 250);
        return;
    }
    if (logHistoryRenderTimer !== null) window.clearTimeout(logHistoryRenderTimer);
    if (logHistorySaveTimer !== null) window.clearTimeout(logHistorySaveTimer);
    logHistoryRenderTimer = null;
    logHistorySaveTimer = null;
    try {
        localStorage.setItem(LOG_HISTORY_KEY, JSON.stringify(logHistory.slice(0, MAX_LOG_HISTORY)));
        logHistoryStorageError = '';
    } catch (error) {
        logHistoryStorageError = error.message || 'browser storage is unavailable';
        console.error('Could not save asset log history:', error);
    }
    renderLogHistory();
}

function getResumableAssetIds() {
    const latestByAssetId = new Map();
    for (const entry of logHistory) {
        if (!latestByAssetId.has(entry.originalAssetId)) {
            latestByAssetId.set(entry.originalAssetId, entry);
        }
    }
    return [...latestByAssetId.values()]
        .filter((entry) => ['failed', 'cancelled'].includes(entry.status))
        .map((entry) => entry.originalAssetId)
        .slice(0, MAX_ASSET_IDS);
}

function renderLogHistory() {
    logHistoryList.replaceChildren();
    const activeCount = logHistory.filter((entry) => ['queued', 'inspecting', 'downloading', 'publishing', 'pending'].includes(entry.status)).length;
    const publishedCount = logHistory.filter((entry) => entry.status === 'published').length;
    const failedCount = logHistory.filter((entry) => ['failed', 'cancelled'].includes(entry.status)).length;
    logHistorySummary.textContent = `${logHistory.length} asset · ${activeCount} diproses · ${publishedCount} terpublikasi · ${failedCount} gagal${logHistoryStorageError ? ` · Riwayat tidak tersimpan: ${logHistoryStorageError}` : ''}`;
    const resumableIds = getResumableAssetIds();
    resumeQueueButton.disabled = resumableIds.length === 0;
    resumeQueueButton.textContent = resumableIds.length
        ? `Muat ${resumableIds.length} ID tertunda`
        : 'Tidak ada asset tertunda';

    if (!logHistory.length) {
        const empty = document.createElement('li');
        empty.className = 'queue-empty';
        empty.textContent = 'Belum ada proses. Asset yang diproses akan muncul di sini bersama ID asal dan ID hasil publish.';
        logHistoryList.append(empty);
        logHistoryPageLabel.textContent = '0 of 0';
        logHistoryPrevious.disabled = true;
        logHistoryNext.disabled = true;
        return;
    }

    const query = logHistorySearch.value.trim().toLowerCase();
    const selectedStatus = logHistoryStatusFilter.value;
    const filteredEntries = logHistory.filter((entry) => {
        if (selectedStatus && entry.status !== selectedStatus) return false;
        if (!query) return true;
        return [entry.name, entry.originalAssetId, entry.publishedAssetId, entry.status, entry.message]
            .some((value) => String(value || '').toLowerCase().includes(query));
    });
    const pageCount = Math.max(1, Math.ceil(filteredEntries.length / LOG_HISTORY_PAGE_SIZE));
    logHistoryPage = Math.min(logHistoryPage, pageCount - 1);
    const pageEntries = filteredEntries.slice(
        logHistoryPage * LOG_HISTORY_PAGE_SIZE,
        (logHistoryPage + 1) * LOG_HISTORY_PAGE_SIZE,
    );
    logHistoryPageLabel.textContent = filteredEntries.length
        ? `${logHistoryPage + 1} of ${pageCount} · ${filteredEntries.length} matching`
        : '0 of 0';
    logHistoryPrevious.disabled = logHistoryPage === 0;
    logHistoryNext.disabled = logHistoryPage >= pageCount - 1;
    if (!pageEntries.length) {
        const empty = document.createElement('li');
        empty.className = 'queue-empty';
        empty.textContent = 'No assets match the current search or status filter.';
        logHistoryList.append(empty);
        return;
    }

    for (const entry of pageEntries) {
        const row = document.createElement('li');
        row.className = 'queue-row';
        row.dataset.state = entry.status;
        const head = document.createElement('div');
        head.className = 'queue-row-head';
        const name = document.createElement('span');
        name.className = 'queue-name';
        name.textContent = entry.name || `Asset ${entry.originalAssetId}`;
        const state = document.createElement('span');
        state.className = 'queue-state';
        state.textContent = ({
            queued: 'Queued',
            inspecting: 'Inspecting',
            downloading: 'Downloading',
            downloaded: 'Downloaded',
            publishing: 'Publishing',
            published: 'Published',
            pending: 'Roblox processing',
            failed: 'Failed',
            skipped: 'Skipped',
            cancelled: 'Cancelled',
        })[entry.status];
        head.append(name, state);

        const ids = document.createElement('div');
        ids.className = 'queue-ids';
        for (const [label, value] of [
            ['Original asset ID', entry.originalAssetId],
            ['Published asset ID', entry.publishedAssetId || 'Not published yet'],
        ]) {
            const field = document.createElement('div');
            field.className = 'queue-id';
            const fieldLabel = document.createElement('span');
            fieldLabel.className = 'queue-id-label';
            fieldLabel.textContent = label;
            const fieldValue = document.createElement('span');
            fieldValue.className = 'queue-id-value';
            fieldValue.textContent = value;
            field.append(fieldLabel, fieldValue);
            ids.append(field);
        }

        const message = document.createElement('p');
        message.className = 'queue-message';
        message.textContent = entry.message || entry.filename || 'Waiting for processing.';
        const time = document.createElement('time');
        time.className = 'queue-time';
        const updatedAt = new Date(entry.updatedAt || entry.createdAt);
        time.textContent = Number.isFinite(updatedAt.getTime()) ? updatedAt.toLocaleString('id-ID') : 'Tanggal tidak tersedia';
        if (Number.isFinite(updatedAt.getTime())) time.dateTime = updatedAt.toISOString();
        row.append(head, ids, message, time);
        logHistoryList.append(row);
    }
}

function startLogQueue(assetIds, namesById) {
    activeLogBatchId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const timestamp = new Date().toISOString();
    const entries = assetIds.map((assetId) => ({
        id: `${activeLogBatchId}:${assetId}`,
        batchId: activeLogBatchId,
        createdAt: timestamp,
        updatedAt: timestamp,
        name: (namesById.get(assetId)?.name || `Asset ${assetId}`).slice(0, 500),
        originalAssetId: assetId,
        publishedAssetId: '',
        status: 'queued',
        filename: '',
        message: 'Waiting to inspect metadata.',
    }));
    logHistory = [...entries, ...logHistory].slice(0, MAX_LOG_HISTORY);
    persistLogHistory(true);
}

function updateLogQueueAsset(assetId, updates) {
    const entry = logHistory.find((item) => item.batchId === activeLogBatchId && item.originalAssetId === assetId);
    if (!entry) return;
    const safeUpdates = { ...updates };
    if (typeof safeUpdates.name === 'string') safeUpdates.name = safeUpdates.name.slice(0, 500);
    if (typeof safeUpdates.filename === 'string') safeUpdates.filename = safeUpdates.filename.slice(0, 260);
    if (typeof safeUpdates.message === 'string') safeUpdates.message = safeUpdates.message.slice(0, 1000);
    Object.assign(entry, safeUpdates, { updatedAt: new Date().toISOString() });
    persistLogHistory();
}

function updateLogQueueBatch(updates, allowedStatuses) {
    let changed = false;
    for (const entry of logHistory) {
        if (entry.batchId !== activeLogBatchId || !allowedStatuses.includes(entry.status)) continue;
        Object.assign(entry, updates, { updatedAt: new Date().toISOString() });
        changed = true;
    }
    if (changed) persistLogHistory();
}

function updateLogQueuePublishResult(result) {
    if (!result || typeof result.originalAssetId !== 'string') return;
    const entry = logHistory.find((item) => item.batchId === activeLogBatchId && item.originalAssetId === result.originalAssetId);
    if (!entry) return;
    const statusValue = result.skipped ? 'skipped'
        : result.error ? 'failed'
            : result.pending ? 'pending' : 'published';
    const message = result.skipped
        ? result.skippedReason || 'Roblox skipped this asset.'
        : result.error
            ? result.error
            : result.pending
                ? `Roblox is still processing operation ${result.operationId || ''}.`
                : result.libraryError
                    ? result.libraryError
                    : result.moderationState ? `Published · moderation: ${result.moderationState}` : 'Published successfully.';
    const publishedAssetId = typeof result.assetId === 'string' && /^\d{1,20}$/.test(result.assetId)
        ? result.assetId
        : '';
    Object.assign(entry, {
        name: (result.publishedName || result.originalName || entry.name).slice(0, 500),
        publishedAssetId,
        status: statusValue,
        message: message.slice(0, 1000),
        updatedAt: new Date().toISOString(),
    });
    persistLogHistory();
}

clearLogHistoryButton.addEventListener('click', () => {
    if (logHistory.length && !window.confirm('Clear all saved asset log history from this device?')) return;
    logHistory = [];
    persistLogHistory(true);
});
for (const filter of [logHistorySearch, logHistoryStatusFilter]) {
    filter.addEventListener(filter instanceof HTMLInputElement ? 'input' : 'change', () => {
        logHistoryPage = 0;
        renderLogHistory();
    });
}
logHistoryPrevious.addEventListener('click', () => {
    logHistoryPage = Math.max(0, logHistoryPage - 1);
    renderLogHistory();
});
logHistoryNext.addEventListener('click', () => {
    logHistoryPage += 1;
    renderLogHistory();
});
resumeQueueButton.addEventListener('click', () => {
    const assetIds = getResumableAssetIds();
    if (!assetIds.length) return;
    pendingDownloadPreflight = null;
    preflightPanel.hidden = true;
    button.hidden = false;
    preflightStartButton.hidden = true;
    assetInput.value = assetIds.join('\n');
    importedAssetNames.clear();
    updateAssetIdCount();
    selectView('direct-id');
    assetInput.focus();
    status.textContent = `Memuat ${assetIds.length} ID tertunda. Tinjau daftar, lalu pilih Periksa & tinjau untuk melanjutkan.`;
});
renderLogHistory();
window.addEventListener('pagehide', () => {
    if (logHistorySaveTimer !== null) persistLogHistory(true);
});
if (typeof desktopBridge?.onPublishAssetProgress === 'function') {
    desktopBridge.onPublishAssetProgress(updateLogQueuePublishResult);
}

async function inspectAssetMetadata(assetIds, signal) {
    const inspected = new Array(assetIds.length);
    const waveSize = METADATA_BATCH_SIZE * METADATA_REQUEST_CONCURRENCY;
    for (let waveStart = 0; waveStart < assetIds.length; waveStart += waveSize) {
        if (signal.aborted) throw signal.reason;
        const batchStarts = Array.from(
            { length: Math.min(METADATA_REQUEST_CONCURRENCY, Math.ceil((assetIds.length - waveStart) / METADATA_BATCH_SIZE)) },
            (_value, index) => waveStart + index * METADATA_BATCH_SIZE,
        );
        await Promise.all(batchStarts.map(async (start) => {
            const batch = assetIds.slice(start, start + METADATA_BATCH_SIZE);
            try {
                const response = await apiFetch('/api/inspect', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ assetIds: batch }),
                    cache: 'no-store',
                    signal,
                });
                const result = await response.json().catch(() => null);
                if (!response.ok) throw new Error(result?.error || `Metadata inspection failed (HTTP ${response.status}).`);
                if (!Array.isArray(result?.assets) || result.assets.length !== batch.length) {
                    throw new Error('Metadata endpoint returned an invalid response.');
                }
                const assetsById = new Map(result.assets.map((asset) => [asset.assetId, asset]));
                if (assetsById.size !== batch.length || batch.some((assetId) => !assetsById.has(assetId))) {
                    throw new Error('Metadata endpoint returned mismatched asset IDs.');
                }
                batch.forEach((assetId, index) => {
                    inspected[start + index] = assetsById.get(assetId);
                });
            } catch (error) {
                if (signal.aborted) throw signal.reason || error;
                batch.forEach((assetId, index) => {
                    inspected[start + index] = {
                        assetId,
                        metadata: null,
                        metadataError: error.message || 'Metadata request failed.',
                    };
                });
            }
        }));
    }
    return inspected;
}

for (const input of [librarySearchInput, libraryTypeFilter, libraryFolderFilter, libraryTagFilter]) {
    input.addEventListener(input instanceof HTMLInputElement ? 'input' : 'change', renderPublishedAssets);
}

publishedAssetsList.addEventListener('change', (event) => {
    const checkbox = event.target.closest('[data-library-select]');
    if (!checkbox) return;
    const assetId = checkbox.closest('[data-asset-id]')?.dataset.assetId;
    if (!assetId) return;
    if (checkbox.checked) selectedPublishedAssetIds.add(assetId);
    else selectedPublishedAssetIds.delete(assetId);
    librarySelectionCount.textContent = `${selectedPublishedAssetIds.size} dipilih`;
});

publishedAssetsList.addEventListener('click', async (event) => {
    const saveButton = event.target.closest('[data-library-save]');
    if (!saveButton) return;
    const entry = saveButton.closest('[data-asset-id]');
    if (!entry) return;
    const assetId = entry.dataset.assetId;
    const folder = entry.querySelector('[data-library-folder]').value.trim();
    const tags = entry.querySelector('[data-library-tags]').value.split(',').map((tag) => tag.trim()).filter(Boolean);
    saveButton.disabled = true;
    try {
        await desktopBridge.updatePublishedAsset(assetId, { folder, tags });
        const asset = publishedAssets.find((item) => item.assetId === assetId);
        if (asset) {
            asset.folder = folder;
            asset.tags = [...new Set(tags)];
        }
        refreshLibraryFolderFilter();
        renderPublishedAssets();
        setLibraryStatus(`Folder dan tag untuk ${assetId} disimpan.`);
    } catch (error) {
        setLibraryStatus(`Tidak dapat menyimpan pengelompokan asset: ${error.message || 'kesalahan tidak diketahui'}.`, true);
    }
});

document.querySelector('#library-select-visible').addEventListener('click', () => {
    for (const asset of filteredPublishedAssets()) selectedPublishedAssetIds.add(asset.assetId);
    renderPublishedAssets();
});
document.querySelector('#library-clear-selection').addEventListener('click', () => {
    selectedPublishedAssetIds.clear();
    renderPublishedAssets();
});
document.querySelector('#library-copy-ids').addEventListener('click', () => {
    void copyPublishedValues(selectedOrFilteredPublishedAssets().map((asset) => asset.assetId));
});
document.querySelector('#library-copy-uris').addEventListener('click', () => {
    void copyPublishedValues(selectedOrFilteredPublishedAssets().map((asset) => `rbxassetid://${asset.assetId}`));
});
document.querySelector('#library-export-csv').addEventListener('click', () => exportPublishedCsv(selectedOrFilteredPublishedAssets()));
document.querySelector('#library-export-txt').addEventListener('click', () => {
    const assets = selectedOrFilteredPublishedAssets();
    const ids = assets.map((asset) => asset.assetId);
    exportPublishedText('3zane-published-assets.txt', `${ids.join('\n')}${ids.length ? '\n' : ''}`, 'text/plain;charset=utf-8');
});
document.querySelector('#library-export-named-txt').addEventListener('click', () => exportPublishedNamedTxt(selectedOrFilteredPublishedAssets()));
document.querySelector('#library-export-luau').addEventListener('click', () => exportPublishedLuau(selectedOrFilteredPublishedAssets()));
document.querySelector('#library-export-custom').addEventListener('click', () => exportPublishedCustom(selectedOrFilteredPublishedAssets()));
libraryExportPreset.value = ['dances', 'sounds', 'keyed', 'collections'].includes(localStorage.getItem('3zane-export-preset'))
    ? localStorage.getItem('3zane-export-preset')
    : 'dances';
libraryExportPreset.addEventListener('change', () => {
    localStorage.setItem('3zane-export-preset', libraryExportPreset.value);
});
document.querySelector('#library-export-preset-button').addEventListener('click', () => {
    exportPublishedPreset(selectedOrFilteredPublishedAssets(), libraryExportPreset.value);
});
document.querySelector('#library-remove-records').addEventListener('click', async () => {
    const assetIds = [...selectedPublishedAssetIds];
    if (!assetIds.length) {
        setLibraryStatus('Select the library records to remove first.', true);
        return;
    }
    if (!window.confirm(`Remove ${assetIds.length} record(s) from this local library? Roblox assets will not be deleted.`)) return;
    try {
        publishedAssets = await desktopBridge.removePublishedAssets(assetIds);
        selectedPublishedAssetIds.clear();
        refreshLibraryFolderFilter();
        renderPublishedAssets();
        setLibraryStatus(`Removed ${assetIds.length} record(s) from the local library. Roblox assets were not deleted.`);
    } catch (error) {
        setLibraryStatus(`Could not remove library records: ${error.message || 'unknown error'}.`, true);
    }
});

function renderCreatorOptions() {
    const selectedType = creatorTypeInput.value;
    const previousSelection = creatorIdInput.value;
    const creators = selectedType === 'user'
        ? discoveredCreators?.user ? [discoveredCreators.user] : []
        : discoveredCreators?.groups || [];
    creatorIdInput.replaceChildren();
    if (selectedType === 'user') {
        const user = discoveredCreators?.user;
        creatorIdInput.hidden = true;
        creatorIdInput.disabled = !user;
        publishUserAccount.hidden = false;
        if (!user) {
            creatorIdInput.add(new Option('', ''));
            publishUserAccount.textContent = 'Detect your Roblox account first';
            return;
        }
        creatorIdInput.add(new Option(user.displayName || user.name, user.id));
        creatorIdInput.value = user.id;
        publishUserAccount.textContent = `${user.displayName} (@${user.name}) · User ID: ${user.id}`;
        return;
    }

    creatorIdInput.hidden = false;
    publishUserAccount.hidden = true;
    if (!creators.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = selectedType === 'user'
            ? 'Deteksi akun Roblox terlebih dahulu'
            : 'Grup tidak ditemukan — deteksi akun Anda';
        creatorIdInput.append(option);
        creatorIdInput.disabled = true;
        return;
    }

    for (const creator of creators) {
        const option = document.createElement('option');
        option.value = creator.id;
        option.textContent = selectedType === 'user'
            ? `${creator.displayName} (@${creator.name}) · ${creator.id}`
            : `${creator.name}${creator.role ? ` · ${creator.role}` : ''} · ${creator.id}`;
        creatorIdInput.append(option);
    }
    creatorIdInput.disabled = false;
    if (creators.some((creator) => creator.id === previousSelection)) {
        creatorIdInput.value = previousSelection;
    }
}

function renderRobloxProfile() {
    const user = discoveredCreators?.user;
    robloxCookieInput.placeholder = credentialStatus.hasRobloxCookie || browserRobloxCookie
        ? '******** (tersimpan; kosongkan untuk tetap menggunakan)'
        : 'Tempel cookie sesi Roblox milik Anda';
    openCloudKeyInput.placeholder = credentialStatus.hasOpenCloudApiKey
        ? '******** (tersimpan; kosongkan untuk tetap menggunakan)'
        : 'Tempel API key Open Cloud dengan izin terbatas';
    robloxProfileName.textContent = user?.displayName || 'Belum terhubung';
    robloxProfileUsername.textContent = user ? `@${user.name}` : 'Tambahkan cookie Roblox';
    robloxProfileId.textContent = user?.id || '—';
    robloxProfileInitial.textContent = user?.displayName?.trim()?.charAt(0)?.toUpperCase() || '?';
    robloxProfileInitial.hidden = false;
    robloxProfileAvatar.hidden = true;
    robloxProfileAvatar.removeAttribute('src');
    if (user?.avatarUrl) {
        try {
            const avatarUrl = new URL(user.avatarUrl);
            if (avatarUrl.protocol === 'https:' && avatarUrl.hostname.endsWith('.rbxcdn.com')) {
                robloxProfileAvatar.src = avatarUrl.href;
                robloxProfileAvatar.hidden = false;
                robloxProfileInitial.hidden = true;
            }
        } catch {
            robloxProfileAvatar.hidden = true;
        }
    }
    robloxCookieState.textContent = user ? 'Cookie Roblox terhubung' : 'Cookie belum terhubung';
    robloxCookieState.dataset.state = user ? 'ready' : 'missing';
    openCloudKeyState.textContent = credentialStatus.hasOpenCloudApiKey ? 'API key Open Cloud tersimpan' : 'API key Open Cloud belum diatur';
    openCloudKeyState.dataset.state = credentialStatus.hasOpenCloudApiKey ? 'ready' : 'missing';
}

robloxProfileAvatar.addEventListener('error', () => {
    robloxProfileAvatar.hidden = true;
    robloxProfileInitial.hidden = false;
});
renderRobloxProfile();

function renderActiveAccount() {
    const user = discoveredCreators?.user;
    activeAccountName.textContent = user?.displayName || 'Akun Roblox belum terhubung';
    activeAccountUsername.textContent = user ? `@${user.name}` : 'Atur cookie Roblox di menu Akun';
    activeAccountInitial.textContent = user?.displayName?.trim()?.charAt(0)?.toUpperCase() || '?';
    activeAccountInitial.hidden = false;
    activeAccountAvatar.hidden = true;
    activeAccountAvatar.removeAttribute('src');
    if (user?.avatarUrl) {
        try {
            const avatarUrl = new URL(user.avatarUrl);
            if (avatarUrl.protocol === 'https:' && avatarUrl.hostname.endsWith('.rbxcdn.com')) {
                activeAccountAvatar.src = avatarUrl.href;
                activeAccountAvatar.hidden = false;
                activeAccountInitial.hidden = true;
            }
        } catch {
            activeAccountAvatar.hidden = true;
        }
    }

    const cookieState = user
        ? ['TERHUBUNG', 'ready']
        : credentialStatus.hasRobloxCookie
            ? creatorDiscoveryError ? ['GAGAL DIPERIKSA', 'missing'] : ['MEMERIKSA…', 'missing']
            : ['BELUM TERHUBUNG', 'missing'];
    activeAccountCookieState.textContent = cookieState[0];
    activeAccountCookieState.dataset.state = cookieState[1];
    activeAccountApiKeyState.textContent = credentialStatus.hasOpenCloudApiKey ? 'API KEY SIAP' : 'BELUM DIATUR';
    activeAccountApiKeyState.dataset.state = credentialStatus.hasOpenCloudApiKey ? 'ready' : 'missing';
    activeAccountModeState.textContent = user
        ? credentialStatus.hasOpenCloudApiKey ? 'UNDUH + PUBLIKASI' : 'UNDUH'
        : credentialStatus.hasRobloxCookie ? 'VERIFIKASI AKUN' : credentialStatus.hasOpenCloudApiKey ? 'OPEN CLOUD' : 'PENYIAPAN';

    activeAccountStatus.hidden = Boolean(user);
    activeAccountStatus.textContent = creatorDiscoveryError
        ? `Pemeriksaan akun Roblox gagal: ${creatorDiscoveryError} Perbarui cookie di menu Akun lalu coba lagi.`
        : credentialStatus.hasRobloxCookie
            ? 'Memeriksa cookie Roblox yang tersimpan…'
            : 'Hubungkan akun Roblox di menu Akun untuk melihat profil dan detail akun.';
    renderRobloxProfile();
}

activeAccountAvatar.addEventListener('error', () => {
    activeAccountAvatar.hidden = true;
    activeAccountInitial.hidden = false;
});

async function detectRobloxCreators() {
    if (!desktopCredentialBridgeAvailable) {
        creatorDiscoveryError = desktopBridge
            ? 'Aplikasi desktop ini sudah usang. Pasang versi terbaru dari rilis GitHub 3Zane.'
            : 'Deteksi akun hanya tersedia di aplikasi desktop.';
        creatorDetectionStatus.textContent = creatorDiscoveryError;
        creatorDetectionStatus.dataset.state = 'error';
        renderActiveAccount();
        return;
    }
    detectCreatorsButton.disabled = true;
    creatorDetectionStatus.textContent = 'Memeriksa cookie tersimpan dengan Roblox dan memuat keanggotaan grup…';
    creatorDiscoveryLoaded = false;
    try {
        discoveredCreators = await desktopBridge.discoverRobloxCreators();
        renderCreatorOptions();
        creatorDiscoveryLoaded = true;
        creatorDiscoveryError = '';
        renderActiveAccount();
        creatorDetectionStatus.textContent = `Profil terverifikasi · ${discoveredCreators.groups.length} grup tersedia.`;
        creatorDetectionStatus.dataset.state = 'success';
        logEvent(`Detected Roblox cookie account ${discoveredCreators.user.name} (${discoveredCreators.user.id}) and ${discoveredCreators.groups.length} group membership(s).`);
    } catch (error) {
        discoveredCreators = null;
        renderCreatorOptions();
        creatorDiscoveryError = error.message || 'unknown error';
        renderActiveAccount();
        creatorDetectionStatus.textContent = `Tidak dapat mendeteksi akun atau grup: ${error.message || 'kesalahan tidak diketahui'}. Perbarui cookie atau coba lagi.`;
        creatorDetectionStatus.dataset.state = 'error';
    } finally {
        detectCreatorsButton.disabled = false;
    }
}

creatorTypeInput.addEventListener('change', renderCreatorOptions);
detectCreatorsButton.addEventListener('click', () => void detectRobloxCreators());

for (const navButton of sidebarButtons) {
    navButton.addEventListener('click', () => selectView(navButton.dataset.view));
}
for (const viewLink of document.querySelectorAll('[data-view-link]')) {
    viewLink.addEventListener('click', () => selectView(viewLink.dataset.viewLink));
}

document.querySelector('#lock-dashboard').addEventListener('click', () => {
    lockDashboard('Dashboard terkunci. Masukkan kunci akses saat ini untuk melanjutkan.');
});

async function refreshCredentialStatus() {
    if (!desktopBridge) {
        accountStatus.textContent = '';
        return;
    }
    if (!desktopCredentialBridgeAvailable) {
        renderActiveAccount();
        return;
    }
    try {
        const credentials = await desktopBridge.getCredentialStatus();
        credentialStatus = credentials;
        if (!credentials.hasRobloxCookie) {
            discoveredCreators = null;
            creatorDiscoveryLoaded = false;
            creatorDiscoveryError = '';
            renderCreatorOptions();
        }
        renderActiveAccount();
        accountStatus.textContent = '';
        accountStatus.dataset.state = '';
        if (credentials.hasRobloxCookie && !creatorDiscoveryLoaded) await detectRobloxCreators();
    } catch (error) {
        creatorDiscoveryError = error.message || 'Tidak dapat membaca status kredensial aman';
        renderActiveAccount();
        accountStatus.textContent = `Tidak dapat membaca status kredensial aman: ${error.message || 'kesalahan tidak diketahui'}.`;
        accountStatus.dataset.state = 'error';
    }
}

void refreshCredentialStatus();

accountForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (desktopBridge && !desktopCredentialBridgeAvailable) {
        accountStatus.textContent = `Aplikasi desktop ini sudah usang. Pasang versi terbaru dari ${desktopUpdateUrl}.`;
        accountStatus.dataset.state = 'error';
        return;
    }
    const cookie = robloxCookieInput.value.trim();
    const apiKey = openCloudKeyInput.value.trim();
    accountStatus.textContent = '';
    accountStatus.dataset.state = '';
    if (!cookie && !apiKey) {
        accountStatus.textContent = 'Masukkan cookie atau API key baru untuk disimpan. Kosongkan kolom untuk mempertahankan nilainya saat ini.';
        accountStatus.dataset.state = 'error';
        return;
    }
    try {
        if (desktopBridge) {
            if (cookie) await desktopBridge.saveCredential('cookie', cookie);
            if (apiKey) await desktopBridge.saveCredential('apiKey', apiKey);
            if (cookie) await detectRobloxCreators();
        } else {
            if (apiKey) throw new Error('API key Open Cloud hanya dapat digunakan di aplikasi desktop.');
            if (cookie) browserRobloxCookie = cookie;
        }
        robloxCookieInput.value = '';
        openCloudKeyInput.value = '';
        if (desktopBridge) await refreshCredentialStatus();
        else {
            robloxCookieState.textContent = browserRobloxCookie ? 'Cookie aktif di tab ini' : 'Cookie belum terhubung';
            robloxCookieState.dataset.state = browserRobloxCookie ? 'ready' : 'missing';
            renderRobloxProfile();
        }
    } catch (error) {
        accountStatus.textContent = `Tidak dapat menyimpan kredensial: ${error.message || 'kesalahan tidak diketahui'}.`;
        accountStatus.dataset.state = 'error';
    }
});

clearCredentialsButton.addEventListener('click', async () => {
    try {
        if (desktopBridge && !desktopCredentialBridgeAvailable) {
            throw new Error(`Aplikasi desktop ini sudah usang. Pasang versi terbaru dari ${desktopUpdateUrl}.`);
        }
        if (desktopBridge) {
            await desktopBridge.clearCredential('cookie');
            await desktopBridge.clearCredential('apiKey');
        }
        browserRobloxCookie = '';
        discoveredCreators = null;
        creatorDiscoveryLoaded = false;
        creatorDiscoveryError = '';
        credentialStatus = { hasRobloxCookie: false, hasOpenCloudApiKey: false };
        creatorTypeInput.value = 'user';
        renderActiveAccount();
        renderCreatorOptions();
        creatorDetectionStatus.textContent = 'Profil dan grup telah dihapus.';
        creatorDetectionStatus.dataset.state = '';
        robloxCookieInput.value = '';
        openCloudKeyInput.value = '';
        accountStatus.textContent = '';
        accountStatus.dataset.state = '';
        if (desktopBridge) await refreshCredentialStatus();
        else {
            robloxCookieState.textContent = 'Cookie belum terhubung';
            robloxCookieState.dataset.state = 'missing';
        }
    } catch (error) {
        accountStatus.textContent = `Tidak dapat menghapus kredensial: ${error.message || 'kesalahan tidak diketahui'}.`;
        accountStatus.dataset.state = 'error';
    }
});

if (!desktopBridge && typeof window.showDirectoryPicker !== 'function') {
    folderButton.disabled = true;
    folderButton.title = 'Pemilihan folder tidak didukung oleh browser ini.';
    folderStatus.textContent = 'Pemilihan folder tidak didukung di browser ini; unduhan akan menggunakan lokasi default.';
}

folderButton.addEventListener('click', async () => {
    try {
        if (desktopBridge) {
            const selectedFolder = await desktopBridge.selectDownloadFolder();
            if (!selectedFolder) return;
            downloadDirectory = null;
            downloadFolderPath = selectedFolder.path;
            folderPath.value = selectedFolder.path;
            folderStatus.textContent = `File akan langsung disimpan ke ${selectedFolder.path}.`;
            logEvent(`Download folder selected: ${selectedFolder.path}.`, 'success');
            return;
        }
        downloadDirectory = await window.showDirectoryPicker({ mode: 'readwrite' });
        downloadFolderPath = null;
        folderPath.value = downloadDirectory.name;
        folderStatus.textContent = `File akan langsung disimpan ke folder “${downloadDirectory.name}”. Browser menyembunyikan lokasi lengkap; pilihan berlaku selama sesi tab ini.`;
        logEvent(`Download folder selected: ${downloadDirectory.name}.`, 'success');
    } catch (error) {
        if (error.name === 'AbortError') return;
        folderStatus.textContent = `Tidak dapat memilih folder: ${error.message || 'izin ditolak'}. Unduhan akan menggunakan lokasi default browser.`;
        folderPath.value = '';
        downloadDirectory = null;
        downloadFolderPath = null;
        results.classList.add('visible');
        logEvent(`Folder selection failed: ${error.message || 'permission denied'}.`, 'error');
    }
});

async function uniqueFileHandle(directory, filename) {
    const extensionIndex = filename.lastIndexOf('.');
    const base = extensionIndex > 0 ? filename.slice(0, extensionIndex) : filename;
    const extension = extensionIndex > 0 ? filename.slice(extensionIndex) : '';
    for (let suffix = 0; suffix < 100; suffix += 1) {
        const candidate = suffix === 0 ? filename : `${base} (${suffix})${extension}`;
        try {
            await directory.getFileHandle(candidate);
        } catch (error) {
            if (error.name !== 'NotFoundError') throw error;
            return { handle: await directory.getFileHandle(candidate, { create: true }), filename: candidate };
        }
    }
    throw new Error('Tidak dapat menemukan nama file yang belum digunakan di folder pilihan.');
}

async function saveBlob(blob, filename, assetId) {
    if (desktopBridge) {
        if (!downloadFolderPath) {
            throw new Error('Pilih folder unduhan sebelum memulai.');
        }
        const savedFile = await desktopBridge.saveDownload(filename, await blob.arrayBuffer(), String(assetId));
        return { filename: savedFile.filename, location: savedFile.path };
    }

    if (!downloadDirectory) {
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 30_000);
        return { filename, location: 'lokasi unduhan browser' };
    }

    const { handle, filename: uniqueFilename } = await uniqueFileHandle(downloadDirectory, filename);
    const writable = await handle.createWritable();
    try {
        await writable.write(blob);
        await writable.close();
    } catch (error) {
        try {
            await writable.abort();
        } catch (abortError) {
            logEvent(`Could not clean up an incomplete file write: ${abortError.message || 'unknown error'}.`, 'error');
        }
        throw error;
    }
    return { filename: uniqueFilename, location: `folder pilihan "${downloadDirectory.name}"` };
}

function setLoading(isLoading) {
    status.dataset.loading = String(isLoading);
    results.dataset.processing = String(isLoading);
    cancelButton.hidden = !isLoading;
    cancelButton.disabled = false;
}

cancelButton.addEventListener('click', () => {
    if (!activeOperationController || activeOperationController.signal.aborted) return;
    activeOperationController.abort(new DOMException('Proses dibatalkan oleh pengguna.', 'AbortError'));
    cancelButton.disabled = true;
    status.textContent = 'Menghentikan proses saat ini…';
    logEvent('Cancellation requested; stopping the current request.', 'error');
});

clearAllButton.addEventListener('click', () => {
    clearAfterCancel = true;
    if (activeOperationController && !activeOperationController.signal.aborted) {
        activeOperationController.abort(new DOMException('Process cancelled by Clear all.', 'AbortError'));
    }
    form.reset();
    pendingDownloadPreflight = null;
    preflightPanel.hidden = true;
    preflightStartButton.hidden = true;
    button.hidden = false;
    preflightFilter.value = '';
    inspectedAssetRecords = [];
    assetProcessingStates.clear();
    preflightSelectedAssetIds.clear();
    assetListPagination.hidden = true;
    assetList.dataset.preflight = 'false';
    folderPath.value = desktopBridge
        ? downloadFolderPath || 'Memuat folder Unduhan default…'
        : 'Lokasi unduhan default browser (jalur disembunyikan)';
    assetList.replaceChildren();
    logList.replaceChildren();
    results.classList.remove('visible');
    resultCount.textContent = '';
    meter.classList.remove('visible', 'indeterminate');
    meterFill.style.width = '0%';
    status.textContent = 'Semua masukan dan hasil telah dihapus.';
    folderStatus.textContent = desktopBridge
        ? 'File akan disimpan di folder Unduhan default atau folder pilihan Anda.'
        : '';
    assetFileInput.value = '';
    importedAssetNames.clear();
    updateAssetIdCount();
});

if (desktopBridge) {
    folderPath.value = 'Memuat folder Unduhan default…';
    void desktopBridge.getDownloadFolder().then(({ path }) => {
        downloadFolderPath = path;
        folderPath.value = path;
        folderStatus.textContent = `File akan disimpan ke ${path}. Gunakan Pilih folder untuk memilih lokasi lain.`;
    }).catch((error) => {
        folderPath.value = '';
        folderStatus.textContent = `Tidak dapat menentukan folder Unduhan: ${error.message || 'kesalahan tidak diketahui'}. Pilih folder sebelum mengunduh.`;
    });
} else {
    folderPath.value = 'Lokasi unduhan default browser (jalur disembunyikan)';
    folderStatus.textContent = '';
}

function loadTurnstile() {
    if (window.turnstile) return Promise.resolve();
    if (turnstileScriptPromise) return turnstileScriptPromise;
    turnstileScriptPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = () => window.turnstile ? resolve() : reject(new Error('Security check could not be loaded.'));
        script.onerror = () => reject(new Error('Security check could not be loaded.'));
        document.head.append(script);
    });
    return turnstileScriptPromise;
}

function waitForSignal(promise, signal) {
    if (signal.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
        const finish = (callback, value) => {
            signal.removeEventListener('abort', onAbort);
            callback(value);
        };
        const onAbort = () => finish(reject, signal.reason
            || new DOMException('Process cancelled by user.', 'AbortError'));
        signal.addEventListener('abort', onAbort, { once: true });
        promise.then(
            (value) => finish(resolve, value),
            (error) => finish(reject, error),
        );
    });
}

async function requestTurnstileToken(signal) {
    const configResponse = await fetch('/api/turnstile-config', { cache: 'no-store' });
    const config = await configResponse.json().catch(() => null);
    if (!configResponse.ok || !config?.siteKey) {
        throw new Error(config?.error || 'Security check is not configured.');
    }
    await waitForSignal(loadTurnstile(), signal);
    turnstileContainer.hidden = false;

    let widgetId;
    try {
        const token = await new Promise((resolve, reject) => {
            let settled = false;
            const timeout = window.setTimeout(() => {
                finish(reject, new Error('Security check timed out. Please try again.'));
            }, 120_000);
            const finish = (callback, value) => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timeout);
                signal.removeEventListener('abort', onAbort);
                callback(value);
            };
            const onAbort = () => finish(reject, signal.reason
                || new DOMException('Process cancelled by user.', 'AbortError'));
            signal.addEventListener('abort', onAbort, { once: true });
            if (signal.aborted) {
                onAbort();
                return;
            }
            widgetId = window.turnstile.render(turnstileContainer, {
                sitekey: config.siteKey,
                theme: 'dark',
                action: 'asset_download',
                appearance: 'always',
                callback: (token) => finish(resolve, token),
                'error-callback': () => finish(reject, new Error('Security check failed. Please try again.')),
                'expired-callback': () => finish(reject, new Error('Security check expired. Please try again.')),
            });
        });
        return {
            token,
            cleanup() {
                if (widgetId !== undefined) window.turnstile.remove(widgetId);
                turnstileContainer.hidden = true;
                turnstileContainer.replaceChildren();
            },
        };
    } catch (error) {
        if (widgetId !== undefined) window.turnstile.remove(widgetId);
        turnstileContainer.hidden = true;
        turnstileContainer.replaceChildren();
        throw error;
    }
}

function parseList(value) {
    return assetIdParser.extractRobloxAssetIds(value);
}

function requestedAssetNames() {
    const names = new Map(importedAssetNames);
    for (const entry of assetIdParser.extractRobloxAssetEntries(assetInput.value)) {
        if (entry.name || entry.playbackSpeed !== undefined || entry.collectionName) names.set(entry.assetId, entry);
    }
    return names;
}

function filenameForAsset(assetId, originalFilename, namesById, metadataName = '') {
    const request = namesById.get(assetId);
    const requestedName = request?.name;
    const extensionIndex = originalFilename.lastIndexOf('.');
    const extension = extensionIndex > 0 ? originalFilename.slice(extensionIndex) : '';
    let base = (requestedName || metadataName || originalFilename.slice(0, extensionIndex > 0 ? extensionIndex : undefined))
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
        .replace(/[. ]+$/g, '')
        .trim();
    if (!requestedName && request?.playbackSpeed !== undefined
        && !assetIdParser.splitPlaybackSpeedFromName(base).playbackSpeed) {
        base = assetIdParser.appendPlaybackSpeedSuffix(base, request.playbackSpeed);
    }
    if (!base) base = `Asset ${assetId}`;
    base = Array.from(base).slice(0, Math.max(1, 240 - extension.length)).join('');
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) base = `_${base}`;
    return `${base}${extension}`;
}

function updateAssetIdCount() {
    const rawIds = parseList(assetInput.value);
    const uniqueCount = new Set(rawIds).size;
    const duplicateCount = rawIds.length - uniqueCount;
    assetIdCount.textContent = `${uniqueCount.toLocaleString('id-ID')} / ${MAX_ASSET_IDS.toLocaleString('id-ID')} ID${duplicateCount ? ` · ${duplicateCount.toLocaleString('id-ID')} duplikat dihapus` : ''}`;
    assetIdCount.dataset.overLimit = String(uniqueCount > MAX_ASSET_IDS);
}

assetInput.addEventListener('input', () => {
    const remainingIds = new Set(parseList(assetInput.value));
    for (const assetId of importedAssetNames.keys()) {
        if (!remainingIds.has(assetId)) importedAssetNames.delete(assetId);
    }
    updateAssetIdCount();
});
updateAssetIdCount();

assetFileInput.addEventListener('change', async () => {
    const files = [...assetFileInput.files];
    if (!files.length) return;
    try {
        const totalBytes = files.reduce((total, file) => total + file.size, 0);
        if (totalBytes > MAX_IMPORT_BYTES) {
            throw new Error('Ukuran total file yang dipilih melebihi batas 1 MB.');
        }
        const importedContents = [];
        for (const file of files) {
            const contents = await file.text();
            if (contents.includes('\0')) {
                throw new Error(`${file.name} appears to be a binary file and cannot be scanned as text.`);
            }
            importedContents.push(contents);
        }
        const importedText = importedContents.join('\n');
        const importedEntries = assetIdParser.extractRobloxAssetEntries(importedText);
        const importedIds = importedEntries.map((entry) => entry.assetId);
        if (!importedIds.length) {
            throw new Error('ID asset Roblox tidak ditemukan. Gunakan ID numerik, tautan asset Roblox, atau kolom bernama seperti AssetId atau SoundId.');
        }
        for (const entry of assetIdParser.extractRobloxAssetEntries(assetInput.value)) {
            if (entry.name || entry.playbackSpeed !== undefined || entry.collectionName) importedAssetNames.set(entry.assetId, entry);
        }
        for (const entry of importedEntries) {
            if (entry.name || entry.playbackSpeed !== undefined || entry.collectionName) importedAssetNames.set(entry.assetId, entry);
        }
        const combined = [...new Set([...parseList(assetInput.value), ...importedIds])];
        if (combined.length > MAX_ASSET_IDS) {
            throw new Error(`Total input berisi ${combined.length.toLocaleString('id-ID')} ID asset unik setelah duplikat dihapus. Batasnya ${MAX_ASSET_IDS.toLocaleString('id-ID')}. File tidak ditambahkan.`);
        }
        clearPreflight();
        assetInput.value = [...new Set([...parseList(assetInput.value), ...importedIds])].join('\n');
        updateAssetIdCount();
        status.textContent = `${importedIds.length.toLocaleString('id-ID')} ID terbaca dari ${files.length.toLocaleString('id-ID')} file; hanya ID unik yang dimasukkan. Total ${combined.length.toLocaleString('id-ID')} ID siap.`;
        results.classList.add('visible');
        logEvent(`Imported ${files.length} text file(s); ${combined.length.toLocaleString()} unique asset ID(s) recognized.`, 'success');
    } catch (error) {
        status.textContent = error.message || 'Tidak dapat mengimpor file yang dipilih.';
        results.classList.add('visible');
        logEvent(`File import failed: ${error.message || 'unknown error'}.`, 'error');
    } finally {
        assetFileInput.value = '';
    }
});

function typeName(assetTypeId, extension) {
    const names = {
        1: 'Image', 3: 'Audio', 4: 'Mesh', 9: 'Place', 10: 'Model',
        13: 'Decal', 24: 'Animation', 40: 'Mesh', 62: 'Video',
    };
    return names[assetTypeId] || (extension !== 'bin' ? extension.toUpperCase() : 'Roblox asset');
}

function extensionFor(assetTypeId) {
    const extensions = { 1: 'png', 3: 'mp3', 4: 'mesh', 9: 'rbxl', 10: 'rbxm', 13: 'png', 24: 'rbxm', 40: 'mesh', 62: 'mp4' };
    return extensions[assetTypeId] || 'bin';
}

function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return 'Tidak tersedia sebelum diunduh';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB'];
    let size = bytes / 1024;
    let unit = units[0];
    for (let index = 1; size >= 1024 && index < units.length; index += 1) {
        size /= 1024;
        unit = units[index];
    }
    return `${size.toFixed(2)} ${unit}`;
}

function logEvent(message, kind = 'info') {
    logList.querySelector('.log-empty')?.remove();
    const row = document.createElement('li');
    row.dataset.kind = kind;
    row.style.setProperty('--log-index', String(logList.children.length));
    const time = document.createElement('time');
    time.className = 'log-time';
    time.dateTime = new Date().toISOString();
    time.textContent = new Date().toLocaleTimeString('id-ID');
    const detail = document.createElement('span');
    detail.textContent = message;
    row.append(time, detail);
    logList.append(row);
    logList.scrollTop = logList.scrollHeight;
}

function renderAssets(assets) {
    inspectedAssetRecords = assets;
    assetListPage = 0;
    preflightSelectedAssetIds = new Set(assets
        .filter((asset) => !assetModeration.hasRobloxModerationRemovalNotice(asset.metadata?.description))
        .map((asset) => asset.assetId));
    assetProcessingStates.clear();
    renderAssetPage();
    results.classList.add('visible');
    resultCount.textContent = `${assets.length} asset`;
}

function filteredAssetRecords() {
    if (preflightPanel.hidden || !preflightFilter.value) return inspectedAssetRecords;
    const confirmed = preflightFilter.value === 'confirmed';
    return inspectedAssetRecords.filter((asset) => Boolean(asset.metadata) === confirmed);
}

function updatePreflightSelectionCount() {
    preflightSelectionCount.textContent = `${preflightSelectedAssetIds.size} selected`;
    preflightStartButton.disabled = preflightSelectedAssetIds.size === 0;
}

function renderAssetPage() {
    assetList.replaceChildren();
    const filteredAssets = filteredAssetRecords();
    const pageCount = Math.max(1, Math.ceil(filteredAssets.length / ASSET_LIST_PAGE_SIZE));
    assetListPage = Math.min(assetListPage, pageCount - 1);
    const pageAssets = filteredAssets.slice(
        assetListPage * ASSET_LIST_PAGE_SIZE,
        (assetListPage + 1) * ASSET_LIST_PAGE_SIZE,
    );
    const firstItem = filteredAssets.length ? assetListPage * ASSET_LIST_PAGE_SIZE + 1 : 0;
    const lastItem = Math.min(filteredAssets.length, (assetListPage + 1) * ASSET_LIST_PAGE_SIZE);
    assetListPageLabel.textContent = `${firstItem}–${lastItem} of ${filteredAssets.length}`;
    assetListPrevious.disabled = assetListPage === 0;
    assetListNext.disabled = assetListPage >= pageCount - 1;
    assetList.dataset.preflight = String(!preflightPanel.hidden);
    assetListPagination.hidden = inspectedAssetRecords.length <= ASSET_LIST_PAGE_SIZE && preflightPanel.hidden;

    for (const asset of pageAssets) {
        const metadata = asset.metadata;
        const moderationBlocked = assetModeration.hasRobloxModerationRemovalNotice(metadata?.description);
        const card = document.createElement('article');
        card.className = 'asset-card';
        card.dataset.assetId = asset.assetId;
        card.dataset.metadataConfirmed = String(Boolean(metadata));
        if (moderationBlocked) card.dataset.state = 'skipped';
        const top = document.createElement('div');
        top.className = 'asset-top';
        const title = document.createElement('div');
        const name = document.createElement('div');
        name.className = 'asset-name';
        name.textContent = metadata?.name
            ? `${metadata.name}.${extensionFor(metadata.assetTypeId)}`
            : `Asset ${asset.assetId} · filename unknown`;
        const id = document.createElement('div');
        id.className = 'asset-id';
        id.textContent = asset.assetId;
        title.append(name, id);
        const state = document.createElement('span');
        state.className = 'asset-state';
        state.textContent = moderationBlocked
            ? 'Skipped · Roblox moderation notice'
            : metadata
                ? 'Roblox metadata verified'
                : asset.metadataError ? 'Metadata unavailable' : 'Not confirmed by Roblox metadata';
        top.append(title, state);
        const selection = document.createElement('label');
        selection.className = 'preflight-selection';
        selection.hidden = preflightPanel.hidden;
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = !moderationBlocked && preflightSelectedAssetIds.has(asset.assetId);
        checkbox.disabled = moderationBlocked;
        checkbox.setAttribute('aria-label', `Include asset ${asset.assetId} in this download`);
        checkbox.addEventListener('change', () => {
            if (moderationBlocked) return;
            if (checkbox.checked) preflightSelectedAssetIds.add(asset.assetId);
            else preflightSelectedAssetIds.delete(asset.assetId);
            updatePreflightSelectionCount();
        });
        selection.append(checkbox, document.createTextNode(moderationBlocked ? 'Skipped · moderation' : 'Include'));
        top.prepend(selection);

        const details = document.createElement('dl');
        details.className = 'asset-meta';
        const fields = [
            ['Creator', metadata?.creator?.name || 'Unknown'],
            ['Creator type', metadata?.creator?.type || 'Unknown'],
            ['Creator ID', metadata?.creator?.targetId || metadata?.creator?.id || 'Unknown'],
            ['File type', metadata ? typeName(metadata.assetTypeId, extensionFor(metadata.assetTypeId)) : 'Unknown'],
            ['Filename preview', metadata?.name ? `${metadata.name}.${extensionFor(metadata.assetTypeId)}` : 'Unknown'],
            ['Description', metadata?.description || 'No description provided'],
            ['Estimated size', 'Not provided by Roblox metadata'],
            ['Actual size', 'Available after transfer'],
        ];
        for (const [label, value] of fields) {
            const wrapper = document.createElement('div');
            if (label === 'Description') wrapper.dataset.field = 'description';
            const term = document.createElement('dt');
            term.textContent = label;
            const description = document.createElement('dd');
            description.textContent = value;
            wrapper.append(term, description);
            details.append(wrapper);
        }
        card.append(top, details);
        const processing = assetProcessingStates.get(asset.assetId);
        if (processing) {
            card.dataset.state = processing.status;
            if (processing.status === 'downloaded') {
                state.textContent = 'Downloaded';
                const actualSize = [...details.children].find((field) => field.querySelector('dt')?.textContent === 'Actual size');
                if (actualSize) actualSize.querySelector('dd').textContent = formatBytes(processing.size);
                const filenameField = [...details.children].find((field) => field.querySelector('dt')?.textContent === 'Filename preview');
                if (filenameField) {
                    filenameField.querySelector('dt').textContent = 'Downloaded filename';
                    filenameField.querySelector('dd').textContent = processing.filename;
                }
            } else if (processing.status === 'failed') {
                state.textContent = `Failed after ${processing.attempts} attempts`;
                const error = document.createElement('p');
                error.className = 'asset-error';
                error.textContent = processing.message;
                card.append(error);
            }
        }
        assetList.append(card);
    }
    updatePreflightSelectionCount();
}

function updatePreflightSummary(assets, rawIds) {
    const confirmed = assets.filter((asset) => asset.metadata).length;
    const duplicates = Math.max(0, rawIds.length - new Set(rawIds).size);
    const unconfirmed = assets.length - confirmed;
    const moderationSkipped = assets.filter((asset) => (
        assetModeration.hasRobloxModerationRemovalNotice(asset.metadata?.description)
    )).length;
    preflightSummary.textContent = `${assets.length.toLocaleString('id-ID')} ID unik · ${duplicates.toLocaleString('id-ID')} duplikat dihapus · ${confirmed.toLocaleString('id-ID')} metadata terkonfirmasi · ${unconfirmed.toLocaleString('id-ID')} belum terkonfirmasi · ${moderationSkipped.toLocaleString('id-ID')} diabaikan karena moderasi · ukuran file belum diketahui hingga transfer.`;
}

function clearPreflight() {
    if (activeOperationController) return;
    pendingDownloadPreflight = null;
    preflightPanel.hidden = true;
    preflightStartButton.hidden = true;
    button.hidden = false;
    button.disabled = false;
    preflightFilter.value = '';
    assetListPagination.hidden = true;
    assetList.dataset.preflight = 'false';
}

for (const input of [assetInput, document.querySelector('#place-id')]) {
    input.addEventListener('input', clearPreflight);
}
preflightFilter.addEventListener('change', () => {
    assetListPage = 0;
    renderAssetPage();
});
assetListPrevious.addEventListener('click', () => {
    assetListPage = Math.max(0, assetListPage - 1);
    renderAssetPage();
});
assetListNext.addEventListener('click', () => {
    assetListPage += 1;
    renderAssetPage();
});
preflightSelectVisible.addEventListener('click', () => {
    for (const card of assetList.children) {
        const checkbox = card.querySelector('.preflight-selection input');
        if (!checkbox || checkbox.disabled) continue;
        checkbox.checked = true;
        preflightSelectedAssetIds.add(card.dataset.assetId);
    }
    updatePreflightSelectionCount();
});
preflightSelectNone.addEventListener('click', () => {
    preflightSelectedAssetIds.clear();
    renderAssetPage();
});

function filenameFromDisposition(value) {
    const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(value || '');
    if (utf8) {
        try {
            return decodeURIComponent(utf8[1]);
        } catch {
            return 'roblox-asset.bin';
        }
    }
    const basic = /filename="?([^";]+)"?/i.exec(value || '');
    return basic?.[1] || 'roblox-asset.bin';
}

async function readResponseBlob(response, contentLength) {
    if (!response.body) return response.blob();
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        if (contentLength) {
            meter.classList.remove('indeterminate');
            meterFill.style.width = `${Math.min(100, (received / contentLength) * 100)}%`;
            status.textContent = `Menerima file… ${formatBytes(received)} / ${formatBytes(contentLength)}`;
        } else {
            meter.classList.add('indeterminate');
            status.textContent = `Menerima file… ${formatBytes(received)} diterima`;
        }
    }
    return new Blob(chunks, { type: response.headers.get('content-type') || 'application/octet-stream' });
}

async function readIndividualAssetStream(response, expectedAssetIds, onFile, onProgress, onError) {
    const stream = response.body || (await response.blob()).stream();
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let chunk = new Uint8Array(0);
    let offset = 0;
    let ended = false;

    const fill = async () => {
        while (offset >= chunk.length && !ended) {
            const next = await reader.read();
            chunk = next.value || new Uint8Array(0);
            offset = 0;
            ended = next.done;
        }
        return offset < chunk.length;
    };
    const readLine = async () => {
        const parts = [];
        let length = 0;
        while (await fill()) {
            const newline = chunk.indexOf(10, offset);
            const end = newline < 0 ? chunk.length : newline;
            const part = chunk.subarray(offset, end);
            parts.push(part);
            length += part.length;
            if (length > 4096) throw new Error('The server returned an oversized asset header.');
            offset = newline < 0 ? end : newline + 1;
            if (newline >= 0) {
                const bytes = new Uint8Array(length);
                let position = 0;
                for (const linePart of parts) {
                    bytes.set(linePart, position);
                    position += linePart.length;
                }
                return decoder.decode(bytes);
            }
        }
        if (length) throw new Error('The server returned an incomplete asset header.');
        return null;
    };
    const readBlob = async (size, contentType, assetId, index, total) => {
        const parts = [];
        let received = 0;
        while (received < size) {
            if (!await fill()) throw new Error('The server returned an incomplete asset file.');
            const end = Math.min(chunk.length, offset + size - received);
            const part = chunk.subarray(offset, end);
            parts.push(part);
            received += part.length;
            offset = end;
            onProgress(assetId, received, size, index, total);
        }
        return new Blob(parts, { type: contentType });
    };
    const ensureEnded = async () => {
        if (offset < chunk.length) throw new Error('The server returned unexpected trailing asset data.');
        while (!ended) {
            const next = await reader.read();
            if (next.value?.length) throw new Error('The server returned unexpected trailing asset data.');
            ended = next.done;
        }
    };

    try {
        if (await readLine() !== '3ZANE-ASSETS/2') {
            throw new Error('The server returned an invalid multi-file stream.');
        }
        const expected = new Set(expectedAssetIds);
        let processed = 0;
        while (true) {
            const line = await readLine();
            if (line === null) throw new Error('The server ended the multi-file stream unexpectedly.');
            let frame;
            try {
                frame = JSON.parse(line);
            } catch {
                throw new Error('The server returned an unreadable asset stream header.');
            }
            if (frame.type === 'error') {
                if (typeof frame.assetId !== 'string'
                    || !expected.delete(frame.assetId)
                    || typeof frame.error !== 'string'
                    || !Number.isSafeInteger(frame.attempts)
                    || frame.attempts < 1
                    || frame.attempts > 3
                    || (frame.statusCode !== undefined
                        && frame.statusCode !== null
                        && (!Number.isInteger(frame.statusCode) || frame.statusCode < 400 || frame.statusCode > 599))
                    || (frame.errorCode !== undefined
                        && !['ASSET_TOO_LARGE', 'REQUEST_BYTE_LIMIT', 'TOO_LARGE'].includes(frame.errorCode))) {
                    throw new Error('The server returned invalid asset failure details.');
                }
                await onError(
                    frame.assetId,
                    frame.error,
                    frame.attempts,
                    processed,
                    expectedAssetIds.length,
                    frame.statusCode || null,
                    frame.errorCode || null,
                );
                processed += 1;
                continue;
            }
            if (frame.type === 'done') {
                if (frame.count !== processed || expected.size) {
                    throw new Error('The server did not return a file for every asset ID.');
                }
                await ensureEnded();
                return typeof frame.cacheStatus === 'string' ? frame.cacheStatus : 'not-applicable';
            }
            if (frame.type !== 'file'
                || typeof frame.assetId !== 'string'
                || !expected.delete(frame.assetId)
                || typeof frame.filename !== 'string'
                || !frame.filename
                || /[\\/]/.test(frame.filename)
                || typeof frame.contentType !== 'string'
                || !Number.isSafeInteger(frame.size)
                || frame.size < 0
                || frame.size > 64 * 1024 * 1024) {
                throw new Error('The server returned invalid asset file details.');
            }
            const blob = await readBlob(frame.size, frame.contentType, frame.assetId, processed, expectedAssetIds.length);
            await onFile({
                assetId: frame.assetId,
                filename: frame.filename,
                contentType: frame.contentType,
                blob,
            }, processed, expectedAssetIds.length);
            processed += 1;
        }
    } finally {
        reader.releaseLock();
    }
}

async function downloadIndividualAssetBatch({
    assetIds,
    cookie,
    placeIdHints,
    operationController,
    savedAssetIds,
    onFile,
    onProgress,
    onError,
}) {
    let lastError;
    let cacheStatus = 'not-applicable';

    for (let attempt = 1; attempt <= DOWNLOAD_RESUME_ATTEMPTS; attempt += 1) {
        if (operationController.signal.aborted) throw operationController.signal.reason;
        const pendingAssetIds = assetIds.filter((assetId) => !savedAssetIds.has(assetId));
        if (!pendingAssetIds.length) return cacheStatus;

        let turnstileChallenge;
        let requestController;
        let requestTimeout;
        let abortRequest;
        const receivedByAsset = new Map();
        try {
            status.textContent = 'Memverifikasi bagian unduhan berikutnya…';
            turnstileChallenge = await requestTurnstileToken(operationController.signal);
            if (operationController.signal.aborted) throw operationController.signal.reason;

            requestController = new AbortController();
            abortRequest = () => requestController.abort(operationController.signal.reason);
            operationController.signal.addEventListener('abort', abortRequest, { once: true });
            requestTimeout = window.setTimeout(() => {
                requestController.abort(new DOMException(
                    'The server took too long to prepare the download request.',
                    'TimeoutError',
                ));
            }, DOWNLOAD_REQUEST_TIMEOUT_MS);

            const response = await apiFetch('/api/download', {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'x-roblox-cookie': cookie,
                },
                body: JSON.stringify({
                    assetIds: pendingAssetIds,
                    placeId: placeIdHints.length === 1 ? placeIdHints[0] : '',
                    placeIdHints,
                    turnstileToken: turnstileChallenge.token,
                    responseFormat: 'individual',
                    maxTotalBytes: MAX_REQUEST_DOWNLOAD_BYTES,
                }),
                cache: 'no-store',
                signal: requestController.signal,
            });
            if (!response.ok) {
                const payload = await response.json().catch(() => null);
                const error = new Error(payload?.error || `Download failed (HTTP ${response.status}).`);
                error.statusCode = response.status;
                throw error;
            }
            if (response.headers.get('content-type')?.split(';')[0].trim() !== 'application/x-3zane-assets') {
                throw new Error('The server did not return the requested streamed asset files.');
            }
            cacheStatus = await readIndividualAssetStream(
                response,
                pendingAssetIds,
                onFile,
                (assetId, received, size, index, total) => {
                    const previousReceived = receivedByAsset.get(assetId) || 0;
                    receivedByAsset.set(assetId, received);
                    onProgress(assetId, received - previousReceived, size, received, index, total);
                },
                onError,
            );
            return cacheStatus;
        } catch (error) {
            if (operationController.signal.aborted) throw operationController.signal.reason || error;
            lastError = requestController?.signal.aborted
                ? requestController.signal.reason || error
                : error;
            if (requestController && !requestController.signal.aborted) {
                requestController.abort(lastError);
            }
            if (Number.isInteger(lastError?.statusCode) && lastError.statusCode < 500) {
                lastError.resumeAttempts = attempt;
                throw lastError;
            }
            if (attempt < DOWNLOAD_RESUME_ATTEMPTS) {
                const remaining = assetIds.filter((assetId) => !savedAssetIds.has(assetId)).length;
                logEvent(
                    `Connection interrupted; automatically resuming ${remaining} unfinished asset(s) (attempt ${attempt}/${DOWNLOAD_RESUME_ATTEMPTS - 1}).`,
                    'error',
                );
            }
        } finally {
            if (requestTimeout) window.clearTimeout(requestTimeout);
            if (abortRequest) operationController.signal.removeEventListener('abort', abortRequest);
            turnstileChallenge?.cleanup();
        }
    }

    if (lastError && typeof lastError === 'object') {
        lastError.resumeAttempts = DOWNLOAD_RESUME_ATTEMPTS;
    }
    throw lastError || new Error('The download request could not be resumed.');
}

function updateDownloadedAsset(assetId, filename, size) {
    assetProcessingStates.set(assetId, { status: 'downloaded', filename, size });
    const card = [...assetList.children].find((item) => item.dataset.assetId === assetId);
    if (!card) return;
    card.dataset.state = 'downloaded';
    const state = card.querySelector('.asset-state');
    if (state) state.textContent = 'Downloaded';
    card.querySelector('.asset-error')?.remove();
    const fields = [...card.querySelectorAll('.asset-meta > div')];
    const actualSize = fields.find((field) => field.querySelector('dt')?.textContent === 'Actual size');
    if (actualSize) actualSize.querySelector('dd').textContent = formatBytes(size);
    const filenameField = fields.find((field) => field.querySelector('dt')?.textContent === 'Filename preview'
        || field.querySelector('dt')?.textContent === 'Downloaded filename');
    if (filenameField) {
        filenameField.querySelector('dt').textContent = 'Downloaded filename';
        filenameField.querySelector('dd').textContent = filename;
    }
}

function isRetryableDownloadStatus(statusCode) {
    return statusCode === null
        || statusCode >= 500
        || [408, 425, 429].includes(statusCode);
}

function updateFailedAsset(assetId, message, attempts) {
    assetProcessingStates.set(assetId, { status: 'failed', message, attempts });
    const card = [...assetList.children].find((item) => item.dataset.assetId === assetId);
    if (!card) return;
    card.dataset.state = 'failed';
    const state = card.querySelector('.asset-state');
    state.textContent = attempts > 0 ? `Failed after ${attempts} attempts` : 'Not downloaded · size limit';
    let details = card.querySelector('.asset-error');
    if (!details) {
        details = document.createElement('p');
        details.className = 'asset-error';
        card.append(details);
    }
    details.textContent = message;
}

async function publishDownloadedAssetsAfterDownload(downloadedAssets, inspectedAssets, signal) {
    if (!autoPublishCheckbox.checked || signal?.aborted) return;
    if (!desktopBridge) {
        updateLogQueueBatch({ status: 'skipped', message: 'Download completed; automatic publishing requires the desktop app.' }, ['downloaded']);
        logEvent('Automatic republishing is available only in the desktop app. Downloaded files remain saved.', 'error');
        return;
    }
    if (!desktopAutoPublishAvailable) {
        updateLogQueueBatch({ status: 'skipped', message: 'Download completed; update the desktop app to enable automatic publishing.' }, ['downloaded']);
        logEvent(`Automatic republishing needs a newer desktop app. Install the latest version from ${desktopUpdateUrl}. Downloaded files remain saved.`, 'error');
        return;
    }

    try {
        const customNamesById = requestedAssetNames();
        const savedAssets = await desktopBridge.getDownloadedAssets(inspectedAssets.map((asset) => asset.assetId));
        const filesById = new Map(savedAssets.map((file) => [file.assetId, file]));
        for (const file of downloadedAssets) filesById.set(file.assetId, file);
        const currentAssetIds = new Set(downloadedAssets.map((file) => file.assetId));
        const metadataById = new Map(inspectedAssets.map((asset) => [asset.assetId, asset.metadata]));
        const assetsToPublish = [];
        for (const [assetId, file] of filesById) {
            const metadata = metadataById.get(assetId);
            const requested = customNamesById.get(assetId);
            const filenameStem = file.filename.replace(/\.[^.]+$/, '');
            const filenameMetadata = assetIdParser.splitPlaybackSpeedFromName(filenameStem);
            if (!metadata) {
                updateLogQueueAsset(assetId, { status: 'skipped', message: 'Roblox metadata is unavailable; the file was not published.' });
                logEvent(`Auto-publish skipped for original asset ${assetId}: Roblox metadata is unavailable.`, 'error');
                continue;
            }
            if (file.size > MAX_PUBLISH_FILE_BYTES) {
                updateLogQueueAsset(assetId, { status: 'skipped', message: 'The file exceeds Roblox’s 20 MB publishing limit.' });
                logEvent(`Auto-publish skipped for original asset ${assetId} (${metadata.name || 'unnamed'}): file exceeds Roblox's 20 MB limit.`, 'error');
                continue;
            }
            assetsToPublish.push({
                originalAssetId: assetId,
                originalName: metadata.name || '',
                publishName: requested?.publishName || filenameMetadata.publishName || '',
                playbackSpeed: requested?.playbackSpeed ?? filenameMetadata.playbackSpeed,
                collectionName: requested?.collectionName || '',
                collectionImageId: requested?.collectionImageId || '',
                collectionTrackImageId: requested?.collectionTrackImageId || '',
                collectionTrackName: requested?.collectionTrackName || '',
                collectionTrackKey: requested?.collectionTrackKey || '',
                collectionPartIndex: requested?.collectionPartIndex,
                collectionPartCount: requested?.collectionPartCount,
                description: metadata.description || '',
                assetTypeId: metadata.assetTypeId,
                filename: file.filename,
                contentType: file.contentType || 'application/octet-stream',
            });
        }
        if (!assetsToPublish.length) {
            if (!filesById.size) {
                logEvent('Automatic republishing found no downloaded files matching the entered asset IDs.', 'error');
            }
            return;
        }
        const previouslySavedCount = assetsToPublish.filter((asset) => !currentAssetIds.has(asset.originalAssetId)).length;
        logEvent(`Found ${assetsToPublish.length - previouslySavedCount} current and ${previouslySavedCount} previously saved matching file(s).`);

        const credentials = await desktopBridge.getCredentialStatus();
        if (!credentials.hasOpenCloudApiKey) {
            updateLogQueueBatch({ status: 'skipped', message: 'Download completed; add an Open Cloud API key in Accounts to publish.' }, ['downloaded']);
            logEvent('Automatic republishing skipped: save an Open Cloud API key in Accounts. Downloaded files remain saved.', 'error');
            return;
        }
        const creatorType = creatorTypeInput.value;
        const creatorId = creatorIdInput.value.trim();
        const validCreators = creatorType === 'user'
            ? discoveredCreators?.user ? [discoveredCreators.user] : []
            : discoveredCreators?.groups || [];
        if (!validCreators.some((creator) => creator.id === creatorId)) {
            updateLogQueueBatch({ status: 'skipped', message: 'Download completed; select a verified user or group destination in Accounts.' }, ['downloaded']);
            logEvent('Automatic republishing skipped: detect your Roblox account and select a user or group in Accounts first. Downloaded files remain saved.', 'error');
            return;
        }
        const selectedCreator = validCreators.find((creator) => creator.id === creatorId);
        const creatorName = selectedCreator?.name || selectedCreator?.displayName || '';

        logEvent(`Automatically publishing ${assetsToPublish.length} available asset file(s) as new Roblox assets using the saved Open Cloud API key.`, 'success');
        status.textContent = `Mempublikasikan ulang ${assetsToPublish.length} file asset sebagai asset Roblox baru…`;
        for (const asset of assetsToPublish) {
            updateLogQueueAsset(asset.originalAssetId, {
                status: 'publishing',
                message: `Publishing ${asset.publishName || asset.originalName || asset.filename} to Roblox.`,
            });
        }
        const results = await desktopBridge.publishDownloadedAssets({
            creatorType,
            creatorId,
            creatorName,
            assets: assetsToPublish,
        });
        for (const result of results) {
            updateLogQueuePublishResult(result);
            const originalLabel = `Original asset ${result.originalAssetId}${result.originalName ? ` (“${result.originalName}”)` : ''}`;
            const descriptionLabel = result.description ? `; description: ${result.description}` : '; description: none';
            if (result.skipped) {
                logEvent(`Auto-publish skipped for ${originalLabel}${descriptionLabel}: ${result.skippedReason}`, 'error');
            } else if (result.error) {
                logEvent(`Auto-publish failed for ${originalLabel}${descriptionLabel}: ${result.error}`, 'error');
            } else if (result.libraryError) {
                logEvent(`${originalLabel}${descriptionLabel}; published asset ID ${result.assetId}, but the local Published library could not save it: ${result.libraryError}`, 'error');
            } else if (result.pending) {
                logEvent(`${originalLabel}${descriptionLabel}; Roblox is still processing the publish operation ${result.operationId}.`, 'success');
            } else {
                logEvent(`${originalLabel}${descriptionLabel}; published asset ID ${result.assetId}${result.moderationState ? `; moderation: ${result.moderationState}` : ''}.`, 'success');
            }
        }
        const succeeded = results.filter((result) => !result.error && !result.skipped).length;
        const skipped = results.filter((result) => result.skipped).length;
        const failed = results.filter((result) => !result.skipped && result.error).length;
        status.textContent += ` Publikasi otomatis: ${succeeded} dikirim, ${skipped} dilewati karena batas format Roblox, ${failed} gagal. Lihat Riwayat untuk hasil dan ID asset baru.`;
        if (results.some((result) => result.assetId && !result.pending && !result.error && !result.libraryError)) {
            await refreshPublishedAssets();
        }
    } catch (error) {
        updateLogQueueBatch({ status: 'failed', message: error.message || 'Automatic publishing failed.' }, ['downloaded', 'publishing']);
        status.textContent = `Publikasi ulang otomatis dihentikan: ${error.message || 'kesalahan tidak diketahui'}. File yang diunduh tetap tersimpan.`;
        logEvent(`Automatic republishing stopped: ${error.message || 'unknown error'}. Downloaded files remain saved.`, 'error');
    }
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const enteredIds = [...new Set(parseList(assetInput.value))];
    updateAssetIdCount();
    const placeIdValues = document.querySelector('#place-id').value.trim();
    const placeIdParts = placeIdValues ? placeIdValues.split(/[\s,;]+/) : [];
    const placeIdHints = [...new Set(placeIdParts)];
    if (enteredIds.length < 1 || enteredIds.length > MAX_ASSET_IDS || enteredIds.some((id) => !/^\d{1,20}$/.test(id))) {
        status.textContent = `Masukkan 1–${MAX_ASSET_IDS.toLocaleString('id-ID')} ID asset numerik unik (maksimal 20 digit). Duplikat dihapus otomatis.`;
        results.classList.add('visible');
        return;
    }
    if (placeIdHints.length > 10 || placeIdParts.some((id) => !/^\d{1,20}$/.test(id))) {
        status.textContent = 'Masukkan maksimal 10 Place ID numerik, pisahkan dengan koma atau baris baru.';
        results.classList.add('visible');
        return;
    }
    const preflightKey = JSON.stringify({ assetIds: enteredIds, placeIdHints });
    const preparedJob = pendingDownloadPreflight?.key === preflightKey ? pendingDownloadPreflight : null;
    if (pendingDownloadPreflight && !preparedJob) clearPreflight();
    let assetIds = preparedJob
        ? assetModeration.filterEligibleAssetIds(
            enteredIds,
            preflightSelectedAssetIds,
            preparedJob.inspectedAssets,
        )
        : enteredIds;
    if (!assetIds.length) {
        status.textContent = 'Pilih setidaknya satu asset pada tinjauan awal sebelum memulai unduhan.';
        return;
    }
    const namesById = preparedJob?.namesById || requestedAssetNames();
    const moderationSkippedAssets = preparedJob?.inspectedAssets.filter((asset) => (
        assetModeration.hasRobloxModerationRemovalNotice(asset.metadata?.description)
    )) || [];
    if (desktopBridge && !downloadFolderPath) {
        status.textContent = 'Pilih folder unduhan untuk melihat lokasi lengkap dan menyimpan file di sana.';
        folderStatus.textContent = 'Pilih folder tujuan sebelum memulai unduhan.';
        results.classList.add('visible');
        return;
    }
    let cookie = '';
    if (preparedJob) {
        try {
            cookie = desktopBridge
                ? (await desktopBridge.getRobloxCookieForDownload()).trim()
                : browserRobloxCookie;
        } catch (error) {
            accountStatus.textContent = `Tidak dapat membaca cookie Roblox tersimpan: ${error.message || 'kesalahan tidak diketahui'}.`;
            accountStatus.dataset.state = 'error';
            selectView('accounts');
            return;
        }
        if (!cookie) {
            accountStatus.textContent = 'Tambahkan cookie Roblox milik Anda di menu Akun sebelum memulai unduhan.';
            accountStatus.dataset.state = 'error';
            selectView('accounts');
            return;
        }
    }

    let clearedPublishedCount = null;
    if (preparedJob) {
        try {
            clearedPublishedCount = await clearPublishedAssetsForNewDownload();
        } catch (error) {
            status.textContent = `Tidak dapat mengosongkan pustaka terpublikasi lokal: ${error.message || 'kesalahan tidak diketahui'}. Unduhan tidak dimulai.`;
            results.classList.add('visible');
            return;
        }
    }

    selectView('direct-id');
    if (preparedJob) startLogQueue(assetIds, namesById);
    if (clearedPublishedCount !== null) {
        logEvent(`Cleared ${clearedPublishedCount} locally saved Published asset record(s) before this download. Roblox assets were not deleted.`);
    }
    if (preparedJob) updateLogQueueBatch({ status: 'inspecting', message: 'Starting the reviewed download.' }, ['queued']);
    button.disabled = true;
    preflightStartButton.disabled = true;
    clearAfterCancel = false;
    activeOperationController = new AbortController();
    const operationController = activeOperationController;
    results.classList.remove('ready');
    results.classList.add('visible');
    logList.replaceChildren();
    if (!preparedJob) assetList.replaceChildren();
    meter.classList.add('visible', 'indeterminate');
    meterFill.style.width = '';
    setLoading(true);
    status.textContent = preparedJob ? 'Menyiapkan asset yang ditinjau…' : 'Meminta metadata asset…';
    if (!preparedJob) {
        logEvent(`Checking ${enteredIds.length} numeric asset ID(s); this format check does not prove that Roblox recognizes them.`);
        logEvent('Requesting creator and asset metadata from Roblox for server-side verification.');
    } else if (moderationSkippedAssets.length) {
        logEvent(
            `Skipping ${moderationSkippedAssets.length} asset(s) before download because Roblox metadata marks them as removed for Terms of Use violations.`,
        );
    }

    let inspectedAssets = preparedJob
        ? preparedJob.inspectedAssets.filter((asset) => assetIds.includes(asset.assetId))
        : assetIds.map((assetId) => ({ assetId, metadata: null }));
    const downloadedAssets = [];
    const downloadFailedIds = new Set(assetIds);
    try {
        if (!preparedJob) inspectedAssets = await inspectAssetMetadata(assetIds, operationController.signal);
        const known = inspectedAssets.filter((asset) => asset.metadata).length;
        if (!preparedJob) {
            logEvent(`Metadata response received: ${known}/${assetIds.length} asset(s) resolved.`, known ? 'success' : 'error');
            for (const asset of inspectedAssets) {
                if (asset.metadata) {
                    const creator = asset.metadata.creator;
                    if (assetModeration.hasRobloxModerationRemovalNotice(asset.metadata.description)) {
                        logEvent(`Asset ${asset.assetId}: skipped before download because Roblox metadata marks it as removed for Terms of Use violations.`);
                    } else {
                        logEvent(`Asset ${asset.assetId}: ${asset.metadata.name || 'unnamed'}; description: ${asset.metadata.description || 'none'}; type ${asset.metadata.assetTypeId ?? 'unknown'}; creator ${creator?.type || 'unknown'} ${creator?.id || 'unknown'}.`);
                    }
                } else {
                    logEvent(`Asset ${asset.assetId}: Roblox metadata did not confirm this ID; name, creator, and type are unknown. Roblox will make the final decision during download.`, 'error');
                }
            }
        }
    } catch (error) {
        if (operationController.signal.aborted) {
            if (preparedJob) {
                updateLogQueueBatch({ status: 'cancelled', message: 'Cancelled before metadata inspection completed.' }, ['queued', 'inspecting']);
            }
            if (!clearAfterCancel) {
                status.textContent = 'Proses dibatalkan. File yang sudah disimpan tetap berada di folder tujuan.';
                logEvent('Process cancelled before the download request.', 'error');
            }
            setLoading(false);
            button.disabled = false;
            meter.classList.remove('indeterminate');
            if (activeOperationController === operationController) activeOperationController = null;
            return;
        }
        logEvent(`Metadata inspection unavailable: ${error.message || 'request failed'}. Continuing without metadata.`, 'error');
    }
    for (const asset of inspectedAssets) {
        const metadata = asset.metadata;
        if (preparedJob) {
            updateLogQueueAsset(asset.assetId, {
                name: namesById.get(asset.assetId)?.name || metadata?.name || `Asset ${asset.assetId}`,
                status: 'downloading',
                message: metadata
                    ? 'Metadata confirmed; waiting for download.'
                    : 'Metadata could not be confirmed; attempting download.',
            });
        }
    }
    renderAssets(inspectedAssets);
    if (!preparedJob) {
        updatePreflightSummary(inspectedAssets, parseList(assetInput.value));
        pendingDownloadPreflight = {
            key: preflightKey,
            assetIds: enteredIds,
            namesById,
            inspectedAssets,
        };
        preflightPanel.hidden = false;
        button.hidden = true;
        preflightStartButton.hidden = false;
        assetListPage = 0;
        renderAssetPage();
        const moderationSkipped = inspectedAssets.filter((asset) => (
            assetModeration.hasRobloxModerationRemovalNotice(asset.metadata?.description)
        )).length;
        status.textContent = moderationSkipped
            ? `Pemeriksaan awal selesai. ${moderationSkipped} asset dengan tanda penghapusan karena pelanggaran Terms of Use otomatis diabaikan; pilih asset lainnya untuk diunduh.`
            : 'Pemeriksaan awal selesai. Tinjau metadata, pilih asset yang disertakan, lalu mulai unduhan. Ukuran file diperiksa saat diterima.';
        meter.classList.remove('visible', 'indeterminate');
        meterFill.style.width = '0%';
        setLoading(false);
        button.disabled = false;
        updatePreflightSelectionCount();
        if (activeOperationController === operationController) activeOperationController = null;
        return;
    }
    pendingDownloadPreflight = null;
    preflightPanel.hidden = true;
    preflightStartButton.hidden = true;
    button.hidden = false;
    preflightFilter.value = '';
    assetList.dataset.preflight = 'false';
    assetListPagination.hidden = inspectedAssets.length <= ASSET_LIST_PAGE_SIZE;
    renderAssetPage();
    logEvent('Metadata review confirmed; preparing the authorized download request.');

    let turnstileChallenge;
    let downloadTimeout;
    try {
        if (assetIds.length > 1) {
            const savedFiles = [];
            const savedAssetIds = new Set();
            const failedFiles = new Map();
            let cacheStatus = 'not-applicable';

            for (let start = 0; start < assetIds.length; start += DOWNLOAD_BATCH_SIZE) {
                const batchAssetIds = assetIds.slice(start, start + DOWNLOAD_BATCH_SIZE);
                const retryableAssetIds = new Set();
                const requestByteLimitAssetIds = new Set();
                let retryRound = 0;
                if (operationController.signal.aborted) throw operationController.signal.reason;
                for (const assetId of batchAssetIds) {
                    updateLogQueueAsset(assetId, { status: 'downloading', message: 'Downloading as part of this job.' });
                }
                status.textContent = `Mengunduh ${assetIds.length} asset; ${savedAssetIds.size} sudah disimpan…`;
                try {
                    const downloadAssetBatch = (assetIdsForBatch) => downloadIndividualAssetBatch({
                        assetIds: assetIdsForBatch,
                        cookie,
                        placeIdHints,
                        operationController,
                        savedAssetIds,
                        onFile: async (file) => {
                            const filename = filenameForAsset(
                                file.assetId,
                                file.filename,
                                namesById,
                                inspectedAssets.find((asset) => asset.assetId === file.assetId)?.metadata?.name || '',
                            );
                            status.textContent = `Menyimpan file: ${filename}…`;
                            const savedFile = await saveBlob(file.blob, filename, file.assetId);
                            savedAssetIds.add(file.assetId);
                            downloadFailedIds.delete(file.assetId);
                            retryableAssetIds.delete(file.assetId);
                            requestByteLimitAssetIds.delete(file.assetId);
                            failedFiles.delete(file.assetId);
                            savedFiles.push({ ...savedFile, assetId: file.assetId, size: file.blob.size });
                            downloadedAssets.push({
                                assetId: file.assetId,
                                filename: savedFile.filename,
                                contentType: file.contentType,
                                size: file.blob.size,
                            });
                            updateLogQueueAsset(file.assetId, {
                                status: 'downloaded',
                                filename: savedFile.filename,
                                message: `Downloaded ${savedFile.filename} (${formatBytes(file.blob.size)}).`,
                            });
                            updateDownloadedAsset(file.assetId, savedFile.filename, file.blob.size);
                            logEvent(`Saved ${savedFiles.length}/${assetIds.length}: ${savedFile.filename} · ${formatBytes(file.blob.size)}.`, 'success');
                        },
                        onProgress: (_assetId, _receivedBytes, size, received) => {
                            const progress = size ? received / size : 1;
                            meter.classList.remove('indeterminate');
                            meterFill.style.width = `${Math.min(100, ((savedAssetIds.size + progress) / assetIds.length) * 100)}%`;
                            status.textContent = `Menerima asset… ${savedAssetIds.size} dari ${assetIds.length} selesai · ${formatBytes(received)} / ${formatBytes(size)}`;
                        },
                        onError: async (assetId, message, attempts, _processed, _total, statusCode, errorCode) => {
                            if (errorCode === 'REQUEST_BYTE_LIMIT') {
                                requestByteLimitAssetIds.add(assetId);
                                updateLogQueueAsset(assetId, {
                                    status: 'queued',
                                    message: 'Continuing automatically in another server request.',
                                });
                                return;
                            }
                            const totalAttempts = attempts + retryRound * 3;
                            if (isRetryableDownloadStatus(statusCode)) retryableAssetIds.add(assetId);
                            failedFiles.set(assetId, { assetId, message, attempts: totalAttempts });
                            updateLogQueueAsset(assetId, {
                                status: 'failed',
                                message: errorCode === 'ASSET_TOO_LARGE' || errorCode === 'TOO_LARGE'
                                    ? message
                                    : `Download failed after ${totalAttempts} attempts: ${message}`,
                            });
                            updateFailedAsset(assetId, message, totalAttempts);
                            logEvent(`Asset ${assetId} failed after ${totalAttempts} server attempts: ${message}`, 'error');
                        },
                    });
                    const mergeCacheStatus = (nextCacheStatus) => {
                        if (nextCacheStatus === 'saved') cacheStatus = 'saved';
                        else if (nextCacheStatus === 'write-failed' && cacheStatus !== 'saved') cacheStatus = 'write-failed';
                    };
                    mergeCacheStatus(await downloadAssetBatch(batchAssetIds));

                    for (retryRound = 1; retryRound <= ASSET_RETRY_ROUNDS; retryRound += 1) {
                        const retryAssetIds = batchAssetIds.filter((assetId) => retryableAssetIds.has(assetId));
                        if (!retryAssetIds.length) break;
                        for (const assetId of retryAssetIds) retryableAssetIds.delete(assetId);
                        for (const assetId of retryAssetIds) {
                            updateLogQueueAsset(assetId, { status: 'downloading', message: `Retrying download (${retryRound}/${ASSET_RETRY_ROUNDS}).` });
                        }
                        logEvent(
                            `Automatically retrying ${retryAssetIds.length} failed asset(s), retry ${retryRound}/${ASSET_RETRY_ROUNDS}.`,
                            'info',
                        );
                        const retryCacheStatus = await downloadAssetBatch(retryAssetIds);
                        mergeCacheStatus(retryCacheStatus);
                    }

                    let pendingRequestAssets = [...requestByteLimitAssetIds];
                    while (pendingRequestAssets.length) {
                        requestByteLimitAssetIds.clear();
                        for (const assetId of pendingRequestAssets) {
                            updateLogQueueAsset(assetId, {
                                status: 'downloading',
                                message: 'Continuing in another request to stay within the server transfer limit.',
                            });
                        }
                        logEvent(`Continuing ${pendingRequestAssets.length} asset(s) in another bounded server request.`);
                        const savedCountBeforeRequest = savedAssetIds.size;
                        mergeCacheStatus(await downloadAssetBatch(pendingRequestAssets));
                        const nextPendingAssets = [...requestByteLimitAssetIds];
                        if (nextPendingAssets.length === pendingRequestAssets.length
                            && savedAssetIds.size === savedCountBeforeRequest) {
                            for (const assetId of nextPendingAssets) {
                                const message = 'This asset could not fit within a fresh 128 MiB server request. Try it separately.';
                                failedFiles.set(assetId, { assetId, message, attempts: 1 });
                                updateLogQueueAsset(assetId, { status: 'failed', message });
                                updateFailedAsset(assetId, message, 1);
                            }
                            logEvent(
                                `${nextPendingAssets.length} asset(s) still exceeded the server request limit after restarting the request.`,
                                'error',
                            );
                            break;
                        }
                        pendingRequestAssets = nextPendingAssets;
                    }
                } catch (error) {
                    if (operationController.signal.aborted) throw operationController.signal.reason || error;
                    for (const assetId of batchAssetIds) {
                        if (savedAssetIds.has(assetId) || failedFiles.has(assetId)) continue;
                        const failure = {
                            assetId,
                            message: error instanceof Error ? error.message : 'The download request could not be resumed.',
                            attempts: error?.resumeAttempts || DOWNLOAD_RESUME_ATTEMPTS,
                        };
                        failedFiles.set(assetId, failure);
                        updateLogQueueAsset(assetId, { status: 'failed', message: failure.message });
                        updateFailedAsset(failure.assetId, failure.message, failure.attempts);
                    }
                    logEvent(`Could not download ${batchAssetIds.length} asset(s) in this request: ${error.message || 'download failed'}. Continuing automatically with the remaining IDs.`, 'error');
                }
            }

            const failedAssetList = [...failedFiles.values()];
            meter.classList.remove('indeterminate');
            meterFill.style.width = `${(savedAssetIds.size / assetIds.length) * 100}%`;
            const totalSize = savedFiles.reduce((total, file) => total + file.size, 0);
            const destination = desktopBridge
                ? downloadFolderPath
                : savedFiles[0]?.location || downloadDirectory?.name || 'your Downloads folder';
            const moderationSkipSummary = moderationSkippedAssets.length
                ? `; ${moderationSkippedAssets.length} asset diabaikan karena moderasi`
                : '';
            status.textContent = failedAssetList.length
                ? `${savedFiles.length} dari ${assetIds.length} file disimpan ke ${destination}; ${failedAssetList.length} masih perlu ditangani${moderationSkipSummary}.`
                : `${savedFiles.length} file terpisah disimpan ke ${destination} · total ${formatBytes(totalSize)}${moderationSkipSummary}.`;
            logEvent(
                failedAssetList.length
                    ? `Finished: ${savedFiles.length} saved, ${failedAssetList.length} still need attention${moderationSkipSummary}.`
                    : `All ${savedFiles.length} files saved separately; total ${formatBytes(totalSize)}${moderationSkipSummary}.`,
                failedAssetList.length ? 'error' : 'success',
            );
            if (cacheStatus === 'saved') {
                logEvent('A successfully resolved Place ID was saved to the shared cache.', 'success');
            } else if (cacheStatus === 'write-failed') {
                logEvent('Downloads completed, but writing a Place ID hint to the shared cache failed.', 'error');
            }
            await publishDownloadedAssetsAfterDownload(downloadedAssets, inspectedAssets, operationController.signal);
            return;
        }

        updateLogQueueAsset(assetIds[0], { status: 'downloading', message: 'Preparing the authorized download request.' });
        status.textContent = 'Selesaikan pemeriksaan keamanan untuk melanjutkan…';
        logEvent('Requesting a one-time security verification token.');
        turnstileChallenge = await requestTurnstileToken(operationController.signal);
        logEvent('Turnstile issued a one-time token; submitting the authorized download request.', 'success');
        status.textContent = 'Pemeriksaan keamanan berhasil. Server sedang memeriksa akses dan menyiapkan unduhan; proses ini dapat berlangsung beberapa menit…';
        logEvent('Sending the download request to the server. Waiting for Roblox access checks and asset preparation.');
        downloadTimeout = window.setTimeout(() => {
            operationController.abort(new DOMException('The server took too long to prepare the download.', 'TimeoutError'));
        }, DOWNLOAD_REQUEST_TIMEOUT_MS);
        const response = await apiFetch('/api/download', {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                'x-roblox-cookie': cookie,
            },
            body: JSON.stringify({
                assetIds,
                placeId: placeIdHints.length === 1 ? placeIdHints[0] : '',
                placeIdHints,
                turnstileToken: turnstileChallenge.token,
            }),
            cache: 'no-store',
            signal: operationController.signal,
        });
        logEvent(`Download server responded with HTTP ${response.status}.`);
        if (!response.ok) {
            const payload = await response.json().catch(() => null);
            throw new Error(payload?.error || `Download failed (HTTP ${response.status}).`);
        }
        logEvent(`Server accepted the security check and returned HTTP ${response.status}.`, 'success');

        const contentLengthHeader = response.headers.get('content-length');
        const contentLength = contentLengthHeader && /^\d+$/.test(contentLengthHeader)
            ? Number(contentLengthHeader)
            : null;
        logEvent(`Download endpoint returned HTTP ${response.status}; streaming response bytes.`);
        const blob = await readResponseBlob(response, contentLength);
        meter.classList.remove('indeterminate');
        meterFill.style.width = '100%';
        const filename = filenameForAsset(
            assetIds[0],
            filenameFromDisposition(response.headers.get('content-disposition')),
            namesById,
            inspectedAssets[0]?.metadata?.name || '',
        );
        const savedFile = await saveBlob(blob, filename, assetIds[0]);
        downloadedAssets.push({
            assetId: assetIds[0],
            filename: savedFile.filename,
            contentType: blob.type || 'application/octet-stream',
            size: blob.size,
        });
        updateLogQueueAsset(assetIds[0], {
            status: 'downloaded',
            filename: savedFile.filename,
            message: `Downloaded ${savedFile.filename} (${formatBytes(blob.size)}).`,
        });
        downloadFailedIds.delete(assetIds[0]);
        updateDownloadedAsset(assetIds[0], savedFile.filename, blob.size);
        status.textContent = `${savedFile.filename} disimpan ke ${savedFile.location} · ${formatBytes(blob.size)}.`;
        logEvent(`Transfer complete: ${savedFile.filename}; actual response size ${formatBytes(blob.size)}; saved to ${savedFile.location}.`, 'success');
        if (assetIds.length === 1 && response.headers.get('x-place-cache') === 'saved') {
            logEvent('A successfully resolved Place ID was saved to the shared cache.', 'success');
        } else if (assetIds.length === 1 && response.headers.get('x-place-cache') === 'write-failed') {
            logEvent('Download completed, but writing the Place ID hint to the shared cache failed.', 'error');
        }
        await publishDownloadedAssetsAfterDownload(downloadedAssets, inspectedAssets, operationController.signal);
    } catch (error) {
        const finalQueueStatus = operationController.signal.aborted ? 'cancelled' : 'failed';
        const queueMessage = operationController.signal.aborted
            ? 'Process cancelled before the asset finished processing.'
            : error instanceof Error ? error.message : 'Asset processing failed.';
        updateLogQueueBatch({ status: finalQueueStatus, message: queueMessage }, ['queued', 'inspecting', 'downloading', 'publishing']);
        if (!clearAfterCancel) {
            const reason = operationController.signal.reason;
            const message = reason?.name === 'TimeoutError'
                ? 'The server took too long to prepare the download. Check the Vercel function logs, then try again.'
                : operationController.signal.aborted
                    ? 'Process cancelled. Any files already saved remain in the destination folder.'
                    : error instanceof Error ? error.message : 'Download failed.';
            status.textContent = message;
            logEvent(message, 'error');
        }
        if (!operationController.signal.aborted) {
            await publishDownloadedAssetsAfterDownload([], inspectedAssets, operationController.signal);
        }
    } finally {
        turnstileChallenge?.cleanup();
        if (downloadTimeout) window.clearTimeout(downloadTimeout);
        setLoading(false);
        button.disabled = false;
        updatePreflightSelectionCount();
        meter.classList.remove('indeterminate');
        if (activeOperationController === operationController) activeOperationController = null;
        void refreshLiveStatus();
    }
});

function startParticles() {
    const canvas = document.querySelector('#particle-field');
    const context = canvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let particles = [];
    const resize = () => {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * ratio);
        canvas.height = Math.floor(height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        const count = Math.min(70, Math.floor((width * height) / 19000));
        particles = Array.from({ length: count }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: Math.random() * 1.5 + .35,
            vx: (Math.random() - .5) * .18,
            vy: (Math.random() - .5) * .18,
            alpha: Math.random() * .38 + .12,
        }));
    };
    const draw = () => {
        context.clearRect(0, 0, width, height);
        for (const particle of particles) {
            particle.x += particle.vx;
            particle.y += particle.vy;
            if (particle.x < 0 || particle.x > width) particle.vx *= -1;
            if (particle.y < 0 || particle.y > height) particle.vy *= -1;
            context.beginPath();
            context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
            context.fillStyle = `rgba(215, 218, 226, ${particle.alpha})`;
            context.fill();
        }
        if (!reducedMotion) window.requestAnimationFrame(draw);
    };
    resize();
    draw();
    window.addEventListener('resize', resize, { passive: true });
}

startParticles();

if (!desktopBridge) {
    const startupStartedAt = performance.now();
    const startupStatus = document.querySelector('#startup-status');
    const startupStages = ['Menyiapkan efek visual…', 'Mengaktifkan formulir downloader…', 'Menyelesaikan persiapan…'];
    let startupStage = 0;
    const startupStageTimer = window.setInterval(() => {
        startupStage = Math.min(startupStage + 1, startupStages.length - 1);
        startupStatus.textContent = startupStages[startupStage];
    }, 600);
    window.setTimeout(() => {
        window.clearInterval(startupStageTimer);
        document.body.classList.add('startup-exiting');
        window.setTimeout(() => {
            document.body.classList.add('app-ready', 'startup-complete');
        }, 450);
    }, Math.max(0, 1800 - (performance.now() - startupStartedAt)));
}
