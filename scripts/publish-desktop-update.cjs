'use strict';

const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { put } = require('@vercel/blob');

const ALLOWED_FILES = new Set(['latest.yml', '3Zane-Asset-Downloader-Setup.exe']);

async function main() {
    const token = process.env.BLOB_READ_WRITE_TOKEN;
    if (!token) throw new Error('Set the BLOB_READ_WRITE_TOKEN GitHub Actions secret.');
    if (process.argv.length < 3) throw new Error('Pass the generated update metadata and installer paths.');

    for (const inputPath of process.argv.slice(2)) {
        const filename = path.basename(inputPath);
        if (!ALLOWED_FILES.has(filename)) throw new Error(`Unexpected update artifact: ${filename}`);
        const body = await readFile(inputPath);
        await put(`desktop-updates/${filename}`, body, {
            access: 'private',
            token,
            addRandomSuffix: false,
            allowOverwrite: true,
            contentType: filename.endsWith('.yml') ? 'text/yaml; charset=utf-8' : 'application/octet-stream',
        });
        console.log(`Published desktop update artifact: ${filename}`);
    }
}

main().catch((error) => {
    console.error('[desktop-updates] Publish failed:', error.message);
    process.exitCode = 1;
});
