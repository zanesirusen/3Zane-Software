'use strict';

const form = document.querySelector('#download-form');
const button = document.querySelector('#submit');
const status = document.querySelector('#status');

function parseList(value) {
    return value.split(/[\s,]+/).map((item) => item.trim()).filter(Boolean);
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

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    status.textContent = 'Membaca metadata, lalu memeriksa akses Roblox dan menyiapkan unduhan...';
    const assetIds = parseList(document.querySelector('#asset-ids').value);
    const placeIdHints = parseList(document.querySelector('#place-hints').value);
    try {
        const response = await fetch('/api/download', {
            method: 'POST',
            headers: {
                authorization: `Bearer ${document.querySelector('#api-key').value}`,
                'content-type': 'application/json',
                'x-roblox-cookie': document.querySelector('#cookie').value,
            },
            body: JSON.stringify({
                assetIds,
                placeId: document.querySelector('#place-id').value.trim(),
                placeIdHints,
            }),
            cache: 'no-store',
        });
        if (!response.ok) {
            const payload = await response.json().catch(() => null);
            throw new Error(payload?.error || `Unduhan gagal (HTTP ${response.status}).`);
        }
        const blob = await response.blob();
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = filenameFromDisposition(response.headers.get('content-disposition'));
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 30_000);
        status.textContent = response.headers.get('x-place-cache') === 'write-failed'
            ? 'File diunduh, tetapi Place ID tidak berhasil disimpan ke cache bersama.'
            : 'Unduhan selesai.';
    } catch (error) {
        status.textContent = error.message || 'Unduhan gagal.';
    } finally {
        button.disabled = false;
    }
});
