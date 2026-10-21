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
const meter = document.querySelector('#meter');
const meterFill = document.querySelector('#meter-fill');
const turnstileContainer = document.querySelector('#turnstile-container');
const folderButton = document.querySelector('#choose-folder');
const folderStatus = document.querySelector('#folder-status');
const folderPath = document.querySelector('#folder-path');
const assetInput = document.querySelector('#asset-ids');
const assetIdCount = document.querySelector('#asset-id-count');
const assetFileInput = document.querySelector('#asset-file-input');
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
const publishForm = document.querySelector('#publish-form');
const publishSubmit = document.querySelector('#publish-submit');
const publishStatus = document.querySelector('#publish-status');
const publishFileInput = document.querySelector('#publish-file');
const publishFilePicker = document.querySelector('#publish-file-picker');
const publishFileName = document.querySelector('#publish-file-name');
const publishFileTitle = document.querySelector('#publish-file-title');
const publishFileError = document.querySelector('#publish-file-error');
const browsePublishFile = document.querySelector('#browse-publish-file');
const clearPublishFile = document.querySelector('#clear-publish-file');
const creatorTypeInput = document.querySelector('#publish-creator-type');
const creatorIdInput = document.querySelector('#publish-creator-id');
const detectCreatorsButton = document.querySelector('#detect-creators');
const creatorDetectionStatus = document.querySelector('#creator-detection-status');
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
const desktopCredentialMethods = ['getCredentialStatus', 'discoverRobloxCreators', 'saveCredential', 'clearCredential', 'publishAsset'];
const desktopCredentialBridgeAvailable = Boolean(desktopBridge
    && desktopCredentialMethods.every((method) => typeof desktopBridge[method] === 'function'));
const desktopAutoPublishAvailable = typeof desktopBridge?.publishDownloadedAssets === 'function';
const desktopUpdateUrl = 'https://github.com/zanesirusen/3Zane-Asset-Downloader-Release/releases/tag/desktop-latest';
const assetIdParser = window.zaneAssetIdImport;
const appViews = {
    dashboard: document.querySelector('#dashboard-view'),
    'direct-id': document.querySelector('#direct-id-view'),
    logs: document.querySelector('#logs-view'),
    access: document.querySelector('#access-view'),
    accounts: document.querySelector('#accounts-view'),
    'live-status': liveStatusView,
};
const MAX_ASSET_IDS = 1000;
const MAX_IMPORT_BYTES = 1024 * 1024;
const DOWNLOAD_REQUEST_TIMEOUT_MS = 270_000;
const DOWNLOAD_BATCH_SIZE = 20;
const DOWNLOAD_RESUME_ATTEMPTS = 3;
const ASSET_RETRY_ROUNDS = 2;
const LIVE_STATUS_REFRESH_MS = 3_000;
const LIVE_STATUS_TIMEOUT_MS = 5_000;
const MAX_PUBLISH_FILE_BYTES = 20_000_000;
let downloadDirectory = null;
let downloadFolderPath = null;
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
let accessToken = localStorage.getItem('3zane-access-token') || '';
if (!accessToken) {
    accessToken = sessionStorage.getItem('3zane-access-token') || '';
    if (accessToken) {
        localStorage.setItem('3zane-access-token', accessToken);
        sessionStorage.removeItem('3zane-access-token');
    }
}

if (desktopBridge) document.body.classList.add('desktop-app', 'app-ready');
if (typeof desktopBridge?.windowControl === 'function') {
    document.body.classList.add('custom-window-controls-ready');
}
if (accessToken) document.body.classList.add('access-granted');
for (const control of windowControlButtons) {
    control.addEventListener('click', async () => {
        if (typeof desktopBridge?.windowControl !== 'function') return;
        try {
            const action = control.dataset.windowControl;
            const isMaximized = await desktopBridge.windowControl(action);
            if (action === 'toggle-maximize') {
                control.setAttribute('aria-label', isMaximized ? 'Restore window' : 'Maximize window');
                control.title = isMaximized ? 'Restore' : 'Maximize';
                control.textContent = isMaximized ? '❐' : '□';
            }
        } catch (error) {
            logEvent(`Window control failed: ${error.message || 'unknown error'}.`, 'error');
        }
    });
}
document.querySelector('#desktop-credential-note').hidden = Boolean(desktopBridge);
if (!desktopBridge) {
    openCloudKeyInput.disabled = true;
    publishSubmit.disabled = true;
    detectCreatorsButton.disabled = true;
    publishSubmit.title = 'Open Cloud publishing is available only in the desktop app.';
    detectCreatorsButton.title = 'Account and group detection is available only in the desktop app.';
} else if (!desktopCredentialBridgeAvailable) {
    const updateMessage = `This desktop app is out of date and cannot manage credentials. Install the latest version from ${desktopUpdateUrl}.`;
    document.querySelector('#save-credentials').disabled = true;
    clearCredentialsButton.disabled = true;
    detectCreatorsButton.disabled = true;
    publishSubmit.disabled = true;
    robloxCookieInput.disabled = true;
    openCloudKeyInput.disabled = true;
    accountStatus.textContent = updateMessage;
    accountStatus.dataset.state = 'error';
    creatorDetectionStatus.textContent = updateMessage;
    creatorDetectionStatus.dataset.state = 'error';
    publishStatus.textContent = updateMessage;
    publishStatus.dataset.state = 'error';
}
dashboardAccessStatus.textContent = accessToken ? 'Dashboard session is unlocked.' : 'Dashboard session is locked.';

function grantDashboardAccess(token) {
    accessToken = token;
    localStorage.setItem('3zane-access-token', token);
    document.body.classList.add('access-granted');
    accessError.textContent = '';
    dashboardAccessStatus.textContent = 'Dashboard session is unlocked.';
    startLiveStatusPolling();
}

function lockDashboard(message) {
    accessToken = '';
    localStorage.removeItem('3zane-access-token');
    document.body.classList.remove('access-granted');
    dashboardAccessStatus.textContent = 'Dashboard session is locked.';
    accessError.textContent = message;
    accessKeyInput.value = '';
    accessKeyInput.focus();
}

async function apiFetch(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (accessToken) headers.set('authorization', `Bearer ${accessToken}`);
    const response = await fetch(url, { ...options, headers });
    if (response.status === 401 && response.headers.get('www-authenticate') === 'Bearer') {
        lockDashboard('Your dashboard session is no longer valid. Access settings may have changed. Enter the current access key to continue.');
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
            lockDashboard('Your dashboard session is no longer valid. Access settings may have changed. Enter the current access key to continue.');
        }
        else if (response.ok) startLiveStatusPolling();
    } catch (error) {
        console.warn('[3Zane] Could not verify the saved access session:', error);
    }
}

accessForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    accessSubmit.disabled = true;
    accessError.textContent = 'Verifying access key…';
    try {
        const response = await fetch('/api/access', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ key: accessKeyInput.value }),
            cache: 'no-store',
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || typeof result?.accessToken !== 'string') {
            throw new Error(result?.error || `Access verification failed (HTTP ${response.status}).`);
        }
        accessKeyInput.value = '';
        grantDashboardAccess(result.accessToken);
    } catch (error) {
        accessError.textContent = error instanceof Error ? error.message : 'Could not verify the access key.';
    } finally {
        accessSubmit.disabled = false;
    }
});

void restoreAccessSession();

function renderLiveStatus(snapshot) {
    const success = BigInt(snapshot.success);
    const failed = BigInt(snapshot.failed);
    const total = success + failed;
    document.querySelector('#live-total').textContent = total.toLocaleString();
    document.querySelector('#live-success').textContent = success.toLocaleString();
    document.querySelector('#live-failed').textContent = failed.toLocaleString();
    const tenthsPercent = total ? Number((success * 1000n) / total) : 0;
    document.querySelector('#live-rate').textContent = `${(tenthsPercent / 10).toFixed(1)}%`;

    const activitySignature = JSON.stringify(snapshot.recentActivity);
    if (renderedActivity === activitySignature) return;
    renderedActivity = activitySignature;
    liveActivityList.replaceChildren();
    if (!snapshot.recentActivity.length) {
        const empty = document.createElement('li');
        empty.className = 'activity-empty';
        empty.textContent = 'No activity yet.';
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
            ? `${successful.toLocaleString()} succeeded · ${unsuccessful.toLocaleString()} failed`
            : unsuccessful
                ? `${unsuccessful.toLocaleString()} assets failed to process`
                : `${successful.toLocaleString()} assets processed successfully`;
        const timestamp = document.createElement('time');
        timestamp.className = 'activity-time';
        timestamp.dateTime = new Date(entry.at).toISOString();
        timestamp.textContent = new Date(entry.at).toLocaleString('en-US');
        row.append(indicator, summary, timestamp);
        liveActivityList.append(row);
    }
}

function setApiStatus(online) {
    const nextState = online ? 'online' : 'offline';
    if (apiStatus.dataset.state === nextState) return;
    apiStatus.dataset.state = nextState;
    apiStatus.querySelector('span:last-child').textContent = online ? 'API Online' : 'API Offline';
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
            ? `Updated ${new Date(snapshot.updatedAt).toLocaleTimeString('en-US')}`
            : 'Waiting for first activity';
    } catch {
        setApiStatus(false);
        liveStatusUpdated.textContent = 'Connection lost — reconnecting…';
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
}

function formatFileSize(bytes) {
    if (bytes < 1000) return `${bytes} B`;
    if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
    return `${(Math.ceil(bytes / 100_000) / 10).toFixed(1)} MB`;
}

function updatePublishFile(file) {
    publishFileError.textContent = '';
    publishFileError.dataset.state = '';
    if (!file) {
        publishFileName.textContent = 'No file selected';
        publishFileTitle.textContent = 'Choose an asset file';
        clearPublishFile.hidden = true;
        publishFilePicker.dataset.selected = 'false';
        return;
    }
    if (file.size > MAX_PUBLISH_FILE_BYTES) {
        publishFileInput.value = '';
        publishFileName.textContent = 'No file selected';
        publishFileTitle.textContent = 'Choose an asset file';
        clearPublishFile.hidden = true;
        publishFilePicker.dataset.selected = 'false';
        publishFileError.textContent = `${file.name} is ${formatFileSize(file.size)}. The maximum file size is 20 MB.`;
        publishFileError.dataset.state = 'error';
        return;
    }
    publishFileName.textContent = `${file.name} · ${formatFileSize(file.size)}`;
    publishFileTitle.textContent = 'File ready to publish';
    clearPublishFile.hidden = false;
    publishFilePicker.dataset.selected = 'true';
}

publishFileInput.addEventListener('change', () => updatePublishFile(publishFileInput.files[0]));
browsePublishFile.addEventListener('click', () => publishFileInput.click());
clearPublishFile.addEventListener('click', () => {
    publishFileInput.value = '';
    updatePublishFile(null);
});

for (const eventName of ['dragenter', 'dragover']) {
    publishFilePicker.addEventListener(eventName, (event) => {
        event.preventDefault();
        publishFilePicker.dataset.dragging = 'true';
    });
}
for (const eventName of ['dragleave', 'drop']) {
    publishFilePicker.addEventListener(eventName, (event) => {
        event.preventDefault();
        delete publishFilePicker.dataset.dragging;
    });
}
publishFilePicker.addEventListener('drop', (event) => {
    const [file] = [...(event.dataTransfer?.files || [])];
    if (!file) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    publishFileInput.files = transfer.files;
    updatePublishFile(file);
});

function renderCreatorOptions() {
    const selectedType = creatorTypeInput.value;
    const previousSelection = creatorIdInput.value;
    const creators = selectedType === 'user'
        ? discoveredCreators?.user ? [discoveredCreators.user] : []
        : discoveredCreators?.groups || [];
    creatorIdInput.replaceChildren();
    if (!creators.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = selectedType === 'user'
            ? 'Detect your Roblox account first'
            : 'No groups found — detect your account';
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

function renderActiveAccount() {
    const user = discoveredCreators?.user;
    activeAccountName.textContent = user?.displayName || 'Roblox account not connected';
    activeAccountUsername.textContent = user ? `@${user.name}` : 'Set your Roblox cookie in Accounts';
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
        ? ['CONNECTED', 'ready']
        : credentialStatus.hasRobloxCookie
            ? creatorDiscoveryError ? ['CHECK FAILED', 'missing'] : ['CHECKING…', 'missing']
            : ['NOT CONNECTED', 'missing'];
    activeAccountCookieState.textContent = cookieState[0];
    activeAccountCookieState.dataset.state = cookieState[1];
    activeAccountApiKeyState.textContent = credentialStatus.hasOpenCloudApiKey ? 'KEY READY' : 'NOT SET';
    activeAccountApiKeyState.dataset.state = credentialStatus.hasOpenCloudApiKey ? 'ready' : 'missing';
    activeAccountModeState.textContent = user
        ? credentialStatus.hasOpenCloudApiKey ? 'DOWNLOAD + PUBLISH' : 'DOWNLOAD'
        : credentialStatus.hasRobloxCookie ? 'VERIFY ACCOUNT' : credentialStatus.hasOpenCloudApiKey ? 'OPEN CLOUD' : 'SETUP';

    activeAccountStatus.hidden = Boolean(user);
    activeAccountStatus.textContent = creatorDiscoveryError
        ? `Roblox account check failed: ${creatorDiscoveryError} Update your cookie in Accounts and try again.`
        : credentialStatus.hasRobloxCookie
            ? 'Checking the saved Roblox cookie with Roblox…'
            : 'Connect your Roblox account in Accounts to show your profile and account details.';
}

activeAccountAvatar.addEventListener('error', () => {
    activeAccountAvatar.hidden = true;
    activeAccountInitial.hidden = false;
});

async function detectRobloxCreators() {
    if (!desktopCredentialBridgeAvailable) {
        creatorDiscoveryError = desktopBridge
            ? 'This desktop app is out of date. Install the latest version from the 3Zane GitHub releases.'
            : 'Account detection is available only in the desktop app.';
        creatorDetectionStatus.textContent = creatorDiscoveryError;
        creatorDetectionStatus.dataset.state = 'error';
        renderActiveAccount();
        return;
    }
    detectCreatorsButton.disabled = true;
    creatorDetectionStatus.textContent = 'Checking the saved cookie with Roblox and loading group memberships…';
    creatorDiscoveryLoaded = false;
    try {
        discoveredCreators = await desktopBridge.discoverRobloxCreators();
        renderCreatorOptions();
        creatorDiscoveryLoaded = true;
        creatorDiscoveryError = '';
        renderActiveAccount();
        creatorDetectionStatus.textContent = `Cookie account: ${discoveredCreators.user.displayName} (@${discoveredCreators.user.name}, ${discoveredCreators.user.id}). Found ${discoveredCreators.groups.length} group(s). The Open Cloud key's permissions are separate and will be checked by Roblox during publishing.`;
        if (discoveredCreators.user.avatarError) {
            creatorDetectionStatus.textContent += ` ${discoveredCreators.user.avatarError}`;
        }
        creatorDetectionStatus.dataset.state = 'success';
        logEvent(`Detected Roblox cookie account ${discoveredCreators.user.name} (${discoveredCreators.user.id}) and ${discoveredCreators.groups.length} group membership(s).`);
    } catch (error) {
        discoveredCreators = null;
        renderCreatorOptions();
        creatorDiscoveryError = error.message || 'unknown error';
        renderActiveAccount();
        creatorDetectionStatus.textContent = `Could not detect account or groups: ${error.message || 'unknown error'}. Update the cookie or try again.`;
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
    lockDashboard('Dashboard locked. Enter the current access key to continue.');
});

async function refreshCredentialStatus() {
    if (!desktopBridge) {
        accountStatus.textContent = 'Browser mode: cookies stay in memory for this tab only. Open Cloud publishing and saved credentials require the desktop app.';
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
        const cookieStatus = credentials.hasRobloxCookie ? 'Roblox cookie saved securely' : 'Roblox cookie not set';
        const keyStatus = credentials.hasOpenCloudApiKey ? 'Open Cloud API key saved securely' : 'Open Cloud API key not set';
        accountStatus.textContent = `${cookieStatus} · ${keyStatus}`;
        accountStatus.dataset.state = 'success';
        if (credentials.hasRobloxCookie && !creatorDiscoveryLoaded) await detectRobloxCreators();
    } catch (error) {
        creatorDiscoveryError = error.message || 'Could not read secure credential status';
        renderActiveAccount();
        accountStatus.textContent = `Could not read secure credential status: ${error.message || 'unknown error'}.`;
        accountStatus.dataset.state = 'error';
    }
}

void refreshCredentialStatus();

accountForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (desktopBridge && !desktopCredentialBridgeAvailable) {
        accountStatus.textContent = `This desktop app is out of date. Install the latest version from ${desktopUpdateUrl}.`;
        accountStatus.dataset.state = 'error';
        return;
    }
    const cookie = robloxCookieInput.value.trim();
    const apiKey = openCloudKeyInput.value.trim();
    if (!cookie && !apiKey) {
        accountStatus.textContent = 'Enter a new cookie or API key to save. Leave a field blank to keep its current value.';
        accountStatus.dataset.state = 'error';
        return;
    }
    try {
        if (desktopBridge) {
            if (cookie) await desktopBridge.saveCredential('cookie', cookie);
            if (apiKey) await desktopBridge.saveCredential('apiKey', apiKey);
            accountStatus.textContent = 'Credentials saved using Windows secure storage.';
            if (cookie) await detectRobloxCreators();
        } else {
            if (apiKey) throw new Error('Open Cloud API keys can only be used by the desktop app.');
            if (cookie) browserRobloxCookie = cookie;
            accountStatus.textContent = 'Cookie is available only in memory until this browser tab is closed. It was not saved to browser storage.';
        }
        robloxCookieInput.value = '';
        openCloudKeyInput.value = '';
        accountStatus.dataset.state = 'success';
        if (desktopBridge) await refreshCredentialStatus();
    } catch (error) {
        accountStatus.textContent = `Could not save credentials: ${error.message || 'unknown error'}.`;
        accountStatus.dataset.state = 'error';
    }
});

clearCredentialsButton.addEventListener('click', async () => {
    try {
        if (desktopBridge && !desktopCredentialBridgeAvailable) {
            throw new Error(`This desktop app is out of date. Install the latest version from ${desktopUpdateUrl}.`);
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
        renderActiveAccount();
        renderCreatorOptions();
        creatorDetectionStatus.textContent = 'Saved cookie removed. Save your own Roblox cookie to detect your account and groups.';
        creatorDetectionStatus.dataset.state = '';
        robloxCookieInput.value = '';
        openCloudKeyInput.value = '';
        accountStatus.textContent = desktopBridge ? 'Saved credentials removed from this device.' : 'The in-memory cookie was cleared.';
        accountStatus.dataset.state = 'success';
        if (desktopBridge) await refreshCredentialStatus();
    } catch (error) {
        accountStatus.textContent = `Could not remove credentials: ${error.message || 'unknown error'}.`;
        accountStatus.dataset.state = 'error';
    }
});

publishForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = publishFileInput.files[0];
    if (desktopBridge && !desktopCredentialBridgeAvailable) {
        publishStatus.textContent = `This desktop app is out of date. Install the latest version from ${desktopUpdateUrl}.`;
        publishStatus.dataset.state = 'error';
        return;
    }
    if (!desktopBridge) {
        publishStatus.textContent = 'Publishing is available only in the desktop app, where the API key stays in encrypted local storage.';
        publishStatus.dataset.state = 'error';
        return;
    }
    if (!file) {
        publishFileError.textContent = 'Choose an asset file before publishing.';
        publishFileError.dataset.state = 'error';
        publishStatus.textContent = 'Choose an asset file to publish.';
        publishStatus.dataset.state = 'error';
        return;
    }
    if (file.size > MAX_PUBLISH_FILE_BYTES) {
        updatePublishFile(file);
        publishStatus.textContent = 'Choose a file no larger than 20 MB.';
        publishStatus.dataset.state = 'error';
        return;
    }

    publishSubmit.disabled = true;
    publishStatus.textContent = 'Sending asset to Roblox Open Cloud…';
    publishStatus.dataset.state = '';
    selectView('logs');
    logList.replaceChildren();
    results.classList.add('visible');
    logEvent(`Publishing ${file.name} as a new ${document.querySelector('#publish-asset-type').value} asset.`, 'success');
    try {
        const result = await desktopBridge.publishAsset({
            assetType: document.querySelector('#publish-asset-type').value,
            creatorType: document.querySelector('#publish-creator-type').value,
            creatorId: document.querySelector('#publish-creator-id').value.trim(),
            displayName: document.querySelector('#publish-display-name').value.trim(),
            description: document.querySelector('#publish-description').value,
            filename: file.name,
            contentType: file.type || 'application/octet-stream',
            bytes: await file.arrayBuffer(),
        });
        if (result.pending) {
            publishStatus.textContent = `Roblox accepted the upload; processing is still pending. Operation: ${result.operationId}. Check the Creator Dashboard before retrying.`;
            logEvent(`Roblox accepted the upload; operation ${result.operationId} is still processing.`, 'success');
        } else {
            publishStatus.textContent = `Published successfully. Asset ID: ${result.assetId}${result.moderationState ? ` · Moderation: ${result.moderationState}` : ''}.`;
            logEvent(`Publish complete: asset ${result.assetId}${result.moderationState ? ` · ${result.moderationState}` : ''}.`, 'success');
            publishForm.reset();
            updatePublishFile(null);
        }
        publishStatus.dataset.state = 'success';
    } catch (error) {
        publishStatus.textContent = `Publish failed: ${error.message || 'unknown error'}.`;
        publishStatus.dataset.state = 'error';
        logEvent(publishStatus.textContent, 'error');
    } finally {
        publishSubmit.disabled = false;
    }
});

if (!desktopBridge && typeof window.showDirectoryPicker !== 'function') {
    folderButton.disabled = true;
    folderButton.title = 'Folder selection is not supported by this browser.';
    folderStatus.textContent = 'Folder selection is not supported in this browser; downloads use its default location.';
}

folderButton.addEventListener('click', async () => {
    try {
        if (desktopBridge) {
            const selectedFolder = await desktopBridge.selectDownloadFolder();
            if (!selectedFolder) return;
            downloadDirectory = null;
            downloadFolderPath = selectedFolder.path;
            folderPath.value = selectedFolder.path;
            folderStatus.textContent = `Files will be saved directly to ${selectedFolder.path}.`;
            logEvent(`Download folder selected: ${selectedFolder.path}.`, 'success');
            return;
        }
        downloadDirectory = await window.showDirectoryPicker({ mode: 'readwrite' });
        downloadFolderPath = null;
        folderPath.value = downloadDirectory.name;
        folderStatus.textContent = `Files will be saved directly to the selected “${downloadDirectory.name}” folder. Your browser hides its full path; selection lasts for this tab session.`;
        logEvent(`Download folder selected: ${downloadDirectory.name}.`, 'success');
    } catch (error) {
        if (error.name === 'AbortError') return;
        folderStatus.textContent = `Could not select folder: ${error.message || 'permission denied'}. Downloads will use the browser's default location.`;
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
    throw new Error('Could not find an unused filename in the selected folder.');
}

async function saveBlob(blob, filename) {
    if (desktopBridge) {
        if (!downloadFolderPath) {
            throw new Error('Choose a download folder before starting the download.');
        }
        const savedFile = await desktopBridge.saveDownload(filename, await blob.arrayBuffer());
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
        return { filename, location: 'the browser download location' };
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
    return { filename: uniqueFilename, location: `the selected folder "${downloadDirectory.name}"` };
}

function setLoading(isLoading) {
    status.dataset.loading = String(isLoading);
    results.dataset.processing = String(isLoading);
    cancelButton.hidden = !isLoading;
    cancelButton.disabled = false;
}

cancelButton.addEventListener('click', () => {
    if (!activeOperationController || activeOperationController.signal.aborted) return;
    activeOperationController.abort(new DOMException('Process cancelled by user.', 'AbortError'));
    cancelButton.disabled = true;
    status.textContent = 'Stopping the current process…';
    logEvent('Cancellation requested; stopping the current request.', 'error');
});

clearAllButton.addEventListener('click', () => {
    clearAfterCancel = true;
    if (activeOperationController && !activeOperationController.signal.aborted) {
        activeOperationController.abort(new DOMException('Process cancelled by Clear all.', 'AbortError'));
    }
    form.reset();
    folderPath.value = desktopBridge
        ? downloadFolderPath || 'Loading default Downloads folder…'
        : 'Browser default location (path hidden)';
    assetList.replaceChildren();
    logList.replaceChildren();
    results.classList.remove('visible');
    resultCount.textContent = '';
    meter.classList.remove('visible', 'indeterminate');
    meterFill.style.width = '0%';
    status.textContent = 'All inputs and results cleared.';
    folderStatus.textContent = desktopBridge
        ? 'Files will be saved to the default Downloads folder or the folder you choose.'
        : '';
    assetFileInput.value = '';
    updateAssetIdCount();
});

if (desktopBridge) {
    folderPath.value = 'Loading default Downloads folder…';
    void desktopBridge.getDownloadFolder().then(({ path }) => {
        downloadFolderPath = path;
        folderPath.value = path;
        folderStatus.textContent = `Files will be saved to ${path}. Use Browse Files to choose another folder.`;
    }).catch((error) => {
        folderPath.value = '';
        folderStatus.textContent = `Could not determine the Downloads folder: ${error.message || 'unknown error'}. Choose a folder before downloading.`;
    });
} else {
    folderPath.value = 'Browser default location (path hidden)';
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

function updateAssetIdCount() {
    const rawIds = parseList(assetInput.value);
    const uniqueCount = new Set(rawIds).size;
    const duplicateCount = rawIds.length - uniqueCount;
    assetIdCount.textContent = `${uniqueCount.toLocaleString()} / ${MAX_ASSET_IDS.toLocaleString()} IDs${duplicateCount ? ` · ${duplicateCount.toLocaleString()} duplicates removed` : ''}`;
    assetIdCount.dataset.overLimit = String(uniqueCount > MAX_ASSET_IDS);
}

assetInput.addEventListener('input', updateAssetIdCount);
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
        const importedIds = parseList(importedText);
        if (!importedIds.length) {
            throw new Error('No recognizable Roblox asset ID was found. Use a numeric ID, Roblox asset URL, or a named asset field such as AssetId or SoundId.');
        }
        const combined = [...new Set([...parseList(assetInput.value), ...importedIds])];
        if (combined.length > MAX_ASSET_IDS) {
            throw new Error(`Total input berisi ${combined.length.toLocaleString()} asset ID unik setelah duplikat dihapus. Batasnya ${MAX_ASSET_IDS.toLocaleString()}. File tidak ditambahkan.`);
        }
        assetInput.value = [...new Set([...parseList(assetInput.value), ...importedIds])].join('\n');
        updateAssetIdCount();
        status.textContent = `${importedIds.length.toLocaleString()} ID terbaca dari ${files.length} file; hanya ID unik yang dimasukkan. Total ${combined.length.toLocaleString()} ID siap.`;
        results.classList.add('visible');
        logEvent(`Imported ${files.length} text file(s); ${combined.length.toLocaleString()} unique asset ID(s) recognized.`, 'success');
    } catch (error) {
        status.textContent = error.message || 'Could not import the selected files.';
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
    if (!Number.isFinite(bytes) || bytes < 0) return 'Not available before download';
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
    time.textContent = new Date().toLocaleTimeString();
    const detail = document.createElement('span');
    detail.textContent = message;
    row.append(time, detail);
    logList.append(row);
    logList.scrollTop = logList.scrollHeight;
}

function renderAssets(assets) {
    assetList.replaceChildren();
    for (const asset of assets) {
        const metadata = asset.metadata;
        const card = document.createElement('article');
        card.className = 'asset-card';
        card.dataset.assetId = asset.assetId;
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
        state.textContent = metadata ? 'Roblox metadata verified' : 'Not confirmed by Roblox metadata';
        top.append(title, state);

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
        assetList.append(card);
    }
    results.classList.add('visible');
    resultCount.textContent = `${assets.length} ${assets.length === 1 ? 'asset' : 'assets'}`;
}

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
    return basic?.[1] || 'roblox-assets.zip';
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
            status.textContent = `Receiving file… ${formatBytes(received)} / ${formatBytes(contentLength)}`;
        } else {
            meter.classList.add('indeterminate');
            status.textContent = `Receiving file… ${formatBytes(received)} received`;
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
    const readBlob = async (size, contentType, index, total) => {
        const parts = [];
        let received = 0;
        while (received < size) {
            if (!await fill()) throw new Error('The server returned an incomplete asset file.');
            const end = Math.min(chunk.length, offset + size - received);
            const part = chunk.subarray(offset, end);
            parts.push(part);
            received += part.length;
            offset = end;
            onProgress(index, received, size, total);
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
                    || frame.attempts > 3) {
                    throw new Error('The server returned invalid asset failure details.');
                }
                await onError(frame.assetId, frame.error, frame.attempts, processed, expectedAssetIds.length);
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
            const blob = await readBlob(frame.size, frame.contentType, processed, expectedAssetIds.length);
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
        try {
            status.textContent = `Security check for batch ${pendingAssetIds[0]}…`;
            turnstileChallenge = await requestTurnstileToken(operationController.signal);
            if (operationController.signal.aborted) throw operationController.signal.reason;

            requestController = new AbortController();
            abortRequest = () => requestController.abort(operationController.signal.reason);
            operationController.signal.addEventListener('abort', abortRequest, { once: true });
            requestTimeout = window.setTimeout(() => {
                requestController.abort(new DOMException(
                    'The server took too long to prepare this batch.',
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
                onProgress,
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
                    `Batch connection stopped; resuming ${remaining} unfinished asset(s) (resume ${attempt}/${DOWNLOAD_RESUME_ATTEMPTS - 1}).`,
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
    throw lastError || new Error('The download batch could not be resumed.');
}

function updateDownloadedAsset(assetId, filename, size) {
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

function updateFailedAsset(assetId, message, attempts) {
    const card = [...assetList.children].find((item) => item.dataset.assetId === assetId);
    if (!card) return;
    card.dataset.state = 'failed';
    const state = card.querySelector('.asset-state');
    state.textContent = `Failed after ${attempts} attempts`;
    let details = card.querySelector('.asset-error');
    if (!details) {
        details = document.createElement('p');
        details.className = 'asset-error';
        card.append(details);
    }
    details.textContent = message;
}

async function publishDownloadedAssetsAfterDownload(downloadedAssets, inspectedAssets, signal) {
    if (!downloadedAssets.length || signal?.aborted) return;
    if (!desktopBridge) {
        logEvent('Automatic republishing is available only in the desktop app. Downloaded files remain saved.', 'error');
        return;
    }
    if (!desktopAutoPublishAvailable) {
        logEvent(`Automatic republishing needs a newer desktop app. Install the latest version from ${desktopUpdateUrl}. Downloaded files remain saved.`, 'error');
        return;
    }

    const metadataById = new Map(inspectedAssets.map((asset) => [asset.assetId, asset.metadata]));
    const assetsToPublish = [];
    for (const file of downloadedAssets) {
        const metadata = metadataById.get(file.assetId);
        if (!metadata) {
            logEvent(`Auto-publish skipped for original asset ${file.assetId}: Roblox metadata is unavailable.`, 'error');
            continue;
        }
        if (file.size > MAX_PUBLISH_FILE_BYTES) {
            logEvent(`Auto-publish skipped for original asset ${file.assetId} (${metadata.name || 'unnamed'}): file exceeds Roblox's 20 MB limit.`, 'error');
            continue;
        }
        assetsToPublish.push({
            originalAssetId: file.assetId,
            originalName: metadata.name || '',
            description: metadata.description || '',
            assetTypeId: metadata.assetTypeId,
            filename: file.filename,
            contentType: file.contentType || 'application/octet-stream',
        });
    }
    if (!assetsToPublish.length) return;

    try {
        const credentials = await desktopBridge.getCredentialStatus();
        if (!credentials.hasOpenCloudApiKey) {
            logEvent('Automatic republishing skipped: save an Open Cloud API key in Accounts. Downloaded files remain saved.', 'error');
            return;
        }
        const creatorType = creatorTypeInput.value;
        const creatorId = creatorIdInput.value.trim();
        const validCreators = creatorType === 'user'
            ? discoveredCreators?.user ? [discoveredCreators.user] : []
            : discoveredCreators?.groups || [];
        if (!validCreators.some((creator) => creator.id === creatorId)) {
            logEvent('Automatic republishing skipped: detect your Roblox account and select a user or group in Accounts first. Downloaded files remain saved.', 'error');
            return;
        }

        logEvent(`Automatically publishing ${assetsToPublish.length} downloaded asset(s) as new Roblox assets using the saved Open Cloud API key.`, 'success');
        status.textContent = `Automatically publishing ${assetsToPublish.length} downloaded asset(s) as new Roblox assets…`;
        const results = await desktopBridge.publishDownloadedAssets({
            creatorType,
            creatorId,
            assets: assetsToPublish,
        });
        for (const result of results) {
            const originalLabel = `Original asset ${result.originalAssetId}${result.originalName ? ` (“${result.originalName}”)` : ''}`;
            const descriptionLabel = result.description ? `; description: ${result.description}` : '; description: none';
            if (result.error) {
                logEvent(`Auto-publish failed for ${originalLabel}${descriptionLabel}: ${result.error}`, 'error');
            } else if (result.pending) {
                logEvent(`${originalLabel}${descriptionLabel}; Roblox is still processing the publish operation ${result.operationId}.`, 'success');
            } else {
                logEvent(`${originalLabel}${descriptionLabel}; published asset ID ${result.assetId}${result.moderationState ? `; moderation: ${result.moderationState}` : ''}.`, 'success');
            }
        }
        const succeeded = results.filter((result) => !result.error).length;
        const failed = results.length - succeeded;
        status.textContent += ` Auto-publish: ${succeeded} submitted, ${failed} failed. See Logs for original descriptions and new asset IDs.`;
    } catch (error) {
        status.textContent = `Automatic republishing stopped: ${error.message || 'unknown error'}. Downloaded files remain saved.`;
        logEvent(`Automatic republishing stopped: ${error.message || 'unknown error'}. Downloaded files remain saved.`, 'error');
    }
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const assetIds = [...new Set(parseList(assetInput.value))];
    updateAssetIdCount();
    const placeIdValues = document.querySelector('#place-id').value.trim();
    const placeIdParts = placeIdValues ? placeIdValues.split(/[\s,;]+/) : [];
    const placeIdHints = [...new Set(placeIdParts)];
    if (assetIds.length < 1 || assetIds.length > MAX_ASSET_IDS || assetIds.some((id) => !/^\d{1,20}$/.test(id))) {
        status.textContent = `Enter 1–${MAX_ASSET_IDS.toLocaleString()} unique numeric asset IDs (up to 20 digits each). Duplicates are removed automatically.`;
        results.classList.add('visible');
        return;
    }
    if (placeIdHints.length > 10 || placeIdParts.some((id) => !/^\d{1,20}$/.test(id))) {
        status.textContent = 'Masukkan maksimal 10 Place ID numerik, pisahkan dengan koma atau baris baru.';
        results.classList.add('visible');
        return;
    }
    if (desktopBridge && !downloadFolderPath) {
        status.textContent = 'Choose a download folder to show its full path and save the file there.';
        folderStatus.textContent = 'Choose a destination folder before starting the download.';
        results.classList.add('visible');
        return;
    }
    let cookie;
    try {
        cookie = desktopBridge
            ? (await desktopBridge.getRobloxCookie()).trim()
            : browserRobloxCookie;
    } catch (error) {
        accountStatus.textContent = `Could not read the saved Roblox cookie: ${error.message || 'unknown error'}.`;
        accountStatus.dataset.state = 'error';
        selectView('accounts');
        return;
    }
    if (!cookie) {
        accountStatus.textContent = 'Add your own Roblox cookie in Accounts before requesting a download.';
        accountStatus.dataset.state = 'error';
        selectView('accounts');
        return;
    }

    selectView('logs');
    button.disabled = true;
    clearAfterCancel = false;
    activeOperationController = new AbortController();
    const operationController = activeOperationController;
    results.classList.remove('ready');
    results.classList.add('visible');
    logList.replaceChildren();
    assetList.replaceChildren();
    meter.classList.add('visible', 'indeterminate');
    meterFill.style.width = '';
    setLoading(true);
    status.textContent = 'Requesting asset metadata…';
    logEvent(`Checking ${assetIds.length} numeric asset ID(s); this format check does not prove that Roblox recognizes them.`);
    logEvent('Requesting creator and asset metadata from Roblox for server-side verification.');

    let inspectedAssets = assetIds.map((assetId) => ({ assetId, metadata: null }));
    const downloadedAssets = [];
    try {
        const inspectResponse = await apiFetch('/api/inspect', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ assetIds }),
            cache: 'no-store',
            signal: operationController.signal,
        });
        const inspection = await inspectResponse.json().catch(() => null);
        if (!inspectResponse.ok) throw new Error(inspection?.error || `Metadata inspection failed (HTTP ${inspectResponse.status}).`);
        if (!Array.isArray(inspection?.assets) || inspection.assets.length !== assetIds.length) {
            throw new Error('Metadata endpoint returned an invalid response.');
        }
        inspectedAssets = inspection.assets;
        const known = inspectedAssets.filter((asset) => asset.metadata).length;
        logEvent(`Metadata response received: ${known}/${assetIds.length} asset(s) resolved.`, known ? 'success' : 'error');
        for (const asset of inspectedAssets) {
            if (asset.metadata) {
                const creator = asset.metadata.creator;
                logEvent(`Asset ${asset.assetId}: ${asset.metadata.name || 'unnamed'}; description: ${asset.metadata.description || 'none'}; type ${asset.metadata.assetTypeId ?? 'unknown'}; creator ${creator?.type || 'unknown'} ${creator?.id || 'unknown'}.`);
            } else {
                logEvent(`Asset ${asset.assetId}: Roblox metadata did not confirm this ID; name, creator, and type are unknown. Roblox will make the final decision during download.`, 'error');
            }
        }
    } catch (error) {
        if (operationController.signal.aborted) {
            if (!clearAfterCancel) {
                status.textContent = 'Process cancelled. Any files already saved remain in the destination folder.';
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
    renderAssets(inspectedAssets);
    logEvent('Metadata phase complete; preparing the authorized download request.');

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
                const batchNumber = Math.floor(start / DOWNLOAD_BATCH_SIZE) + 1;
                const retryableAssetIds = new Set();
                let retryRound = 0;
                if (operationController.signal.aborted) throw operationController.signal.reason;
                status.textContent = `Preparing asset batch ${batchNumber}…`;
                logEvent(`Starting batch ${batchNumber} of ${Math.ceil(assetIds.length / DOWNLOAD_BATCH_SIZE)} (${batchAssetIds.length} assets).`);
                try {
                    const downloadAssetBatch = (assetIdsForBatch) => downloadIndividualAssetBatch({
                        assetIds: assetIdsForBatch,
                        cookie,
                        placeIdHints,
                        operationController,
                        savedAssetIds,
                        onFile: async (file) => {
                            status.textContent = `Saving file: ${file.filename}…`;
                            const savedFile = await saveBlob(file.blob, file.filename);
                            savedAssetIds.add(file.assetId);
                            retryableAssetIds.delete(file.assetId);
                            failedFiles.delete(file.assetId);
                            savedFiles.push({ ...savedFile, assetId: file.assetId, size: file.blob.size });
                            downloadedAssets.push({
                                assetId: file.assetId,
                                filename: savedFile.filename,
                                contentType: file.contentType,
                                size: file.blob.size,
                            });
                            updateDownloadedAsset(file.assetId, savedFile.filename, file.blob.size);
                            logEvent(`Saved ${savedFiles.length}/${assetIds.length}: ${savedFile.filename} · ${formatBytes(file.blob.size)}.`, 'success');
                        },
                        onProgress: (_index, received, size) => {
                            const progress = size ? received / size : 1;
                            meter.classList.remove('indeterminate');
                            meterFill.style.width = `${Math.min(100, ((savedAssetIds.size + progress) / assetIds.length) * 100)}%`;
                            status.textContent = `Receiving assets… ${savedAssetIds.size} of ${assetIds.length} complete · ${formatBytes(received)} / ${formatBytes(size)}`;
                        },
                        onError: async (assetId, message, attempts) => {
                            const totalAttempts = attempts + retryRound * 3;
                            retryableAssetIds.add(assetId);
                            failedFiles.set(assetId, { assetId, message, attempts: totalAttempts });
                            updateFailedAsset(assetId, message, totalAttempts);
                            logEvent(`Asset ${assetId} failed after ${totalAttempts} server attempts: ${message}`, 'error');
                        },
                    });
                    const batchCacheStatus = await downloadAssetBatch(batchAssetIds);
                    if (batchCacheStatus === 'saved') cacheStatus = 'saved';
                    else if (batchCacheStatus === 'write-failed' && cacheStatus !== 'saved') cacheStatus = 'write-failed';

                    for (retryRound = 1; retryRound <= ASSET_RETRY_ROUNDS; retryRound += 1) {
                        const retryAssetIds = batchAssetIds.filter((assetId) => retryableAssetIds.has(assetId));
                        if (!retryAssetIds.length) break;
                        for (const assetId of retryAssetIds) retryableAssetIds.delete(assetId);
                        logEvent(
                            `Automatically retrying ${retryAssetIds.length} failed asset(s), retry ${retryRound}/${ASSET_RETRY_ROUNDS}.`,
                            'error',
                        );
                        const retryCacheStatus = await downloadAssetBatch(retryAssetIds);
                        if (retryCacheStatus === 'saved') cacheStatus = 'saved';
                        else if (retryCacheStatus === 'write-failed' && cacheStatus !== 'saved') cacheStatus = 'write-failed';
                    }
                } catch (error) {
                    if (operationController.signal.aborted) throw operationController.signal.reason || error;
                    for (const assetId of batchAssetIds) {
                        if (savedAssetIds.has(assetId) || failedFiles.has(assetId)) continue;
                        const failure = {
                            assetId,
                            message: error instanceof Error ? error.message : 'The batch could not be resumed.',
                            attempts: error?.resumeAttempts || DOWNLOAD_RESUME_ATTEMPTS,
                        };
                        failedFiles.set(assetId, failure);
                        updateFailedAsset(failure.assetId, failure.message, failure.attempts);
                    }
                    logEvent(`Could not resume batch ${batchNumber}: ${error.message || 'download failed'}. Continuing with the next batch.`, 'error');
                }
            }

            const failedAssetList = [...failedFiles.values()];
            meter.classList.remove('indeterminate');
            meterFill.style.width = `${(savedAssetIds.size / assetIds.length) * 100}%`;
            const totalSize = savedFiles.reduce((total, file) => total + file.size, 0);
            const destination = desktopBridge
                ? downloadFolderPath
                : savedFiles[0]?.location || downloadDirectory?.name || 'your Downloads folder';
            status.textContent = failedAssetList.length
                ? `Saved ${savedFiles.length} of ${assetIds.length} files to ${destination}; ${failedAssetList.length} still need attention.`
                : `Saved ${savedFiles.length} separate files to ${destination} · ${formatBytes(totalSize)} total.`;
            logEvent(
                failedAssetList.length
                    ? `Finished: ${savedFiles.length} saved, ${failedAssetList.length} still need attention.`
                    : `All ${savedFiles.length} files saved separately; total ${formatBytes(totalSize)}.`,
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

        status.textContent = 'Complete the security check to continue…';
        logEvent('Requesting a one-time security verification token.');
        turnstileChallenge = await requestTurnstileToken(operationController.signal);
        logEvent('Turnstile issued a one-time token; submitting the authorized download request.', 'success');
        status.textContent = 'Security check passed. The server is checking access and preparing your download; this can take a few minutes…';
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
        const filename = filenameFromDisposition(response.headers.get('content-disposition'));
        const savedFile = await saveBlob(blob, filename);
        downloadedAssets.push({
            assetId: assetIds[0],
            filename: savedFile.filename,
            contentType: blob.type || 'application/octet-stream',
            size: blob.size,
        });
        updateDownloadedAsset(assetIds[0], savedFile.filename, blob.size);
        status.textContent = `Saved ${savedFile.filename} to ${savedFile.location} · ${formatBytes(blob.size)}.`;
        logEvent(`Transfer complete: ${savedFile.filename}; actual response size ${formatBytes(blob.size)}; saved to ${savedFile.location}.`, 'success');
        if (assetIds.length === 1 && response.headers.get('x-place-cache') === 'saved') {
            logEvent('A successfully resolved Place ID was saved to the shared cache.', 'success');
        } else if (assetIds.length === 1 && response.headers.get('x-place-cache') === 'write-failed') {
            logEvent('Download completed, but writing the Place ID hint to the shared cache failed.', 'error');
        }
        await publishDownloadedAssetsAfterDownload(downloadedAssets, inspectedAssets, operationController.signal);
    } catch (error) {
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
    } finally {
        turnstileChallenge?.cleanup();
        if (downloadTimeout) window.clearTimeout(downloadTimeout);
        setLoading(false);
        button.disabled = false;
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
