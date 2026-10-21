'use strict';

const assert = require('node:assert/strict');
const { mkdtemp, readFile, readdir, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
    getDownloadedAssets,
    recordDownloadedAsset,
    saveFileWithoutOverwrite,
} = require('../electron/file-storage.cjs');

test('saves to the selected full path without overwriting existing files', async (t) => {
    const folder = await mkdtemp(path.join(os.tmpdir(), '3zane-desktop-'));
    t.after(() => rm(folder, { recursive: true, force: true }));

    const data = new TextEncoder().encode('asset bytes').buffer;
    const first = await saveFileWithoutOverwrite(folder, 'music.ogg', data);
    const second = await saveFileWithoutOverwrite(folder, 'music.ogg', data);

    assert.equal(first.path, path.join(folder, 'music.ogg'));
    assert.equal(second.path, path.join(folder, 'music (1).ogg'));
    assert.equal(first.filename, 'music.ogg');
    assert.equal(second.filename, 'music (1).ogg');
    assert.equal((await readFile(first.path)).toString(), 'asset bytes');
    assert.equal((await readFile(second.path)).toString(), 'asset bytes');
    assert.deepEqual((await readdir(folder)).sort(), ['music (1).ogg', 'music.ogg']);
});

test('rejects unsafe filenames and invalid file data', async () => {
    await assert.rejects(saveFileWithoutOverwrite(os.tmpdir(), '..\\outside.ogg', new ArrayBuffer(0)), /invalid filename/i);
    await assert.rejects(saveFileWithoutOverwrite(os.tmpdir(), 'CON.txt', new ArrayBuffer(0)), /invalid filename/i);
    await assert.rejects(saveFileWithoutOverwrite(os.tmpdir(), 'valid.ogg', new Uint8Array(0)), /file data is invalid/i);
});

test('tracks downloaded filenames by asset ID and finds only existing requested files', async (t) => {
    const folder = await mkdtemp(path.join(os.tmpdir(), '3zane-indexed-downloads-'));
    const indexPath = path.join(folder, 'state', 'downloaded-assets.json');
    const assetsFolder = path.join(folder, 'assets');
    const { mkdir } = require('node:fs/promises');
    await mkdir(assetsFolder);
    t.after(() => rm(folder, { recursive: true, force: true }));

    const saved = await saveFileWithoutOverwrite(assetsFolder, 'walk animation.rbxm', new Uint8Array([1, 2, 3]).buffer);
    await saveFileWithoutOverwrite(assetsFolder, '24680.bin', new Uint8Array([4, 5]).buffer);
    await recordDownloadedAsset(indexPath, assetsFolder, '12345', saved.filename);
    await recordDownloadedAsset(indexPath, assetsFolder, '67890', 'missing.ogg');

    assert.deepEqual(await getDownloadedAssets(indexPath, assetsFolder, ['12345', '67890', '99999', '24680']), [
        { assetId: '12345', filename: 'walk animation.rbxm', size: 3 },
        { assetId: '24680', filename: '24680.bin', size: 2 },
    ]);
});
