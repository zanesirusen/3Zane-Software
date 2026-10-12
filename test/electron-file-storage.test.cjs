'use strict';

const assert = require('node:assert/strict');
const { mkdtemp, readFile, readdir, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { saveFileWithoutOverwrite } = require('../electron/file-storage.cjs');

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
