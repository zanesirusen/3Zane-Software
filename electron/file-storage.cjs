'use strict';

const { open, unlink } = require('node:fs/promises');
const path = require('node:path');

function validateFilename(filename) {
    if (typeof filename !== 'string' || !filename || filename.length > 240
        || filename !== path.win32.basename(filename)
        || filename !== path.posix.basename(filename)
        || /[<>:"/\\|?*\u0000-\u001f]/.test(filename)
        || /[. ]$/.test(filename)
        || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(filename)) {
        throw new Error('The server returned an invalid filename.');
    }
    return filename;
}

function candidateFilename(filename, suffix) {
    if (suffix === 0) return filename;
    const extensionIndex = filename.lastIndexOf('.');
    const base = extensionIndex > 0 ? filename.slice(0, extensionIndex) : filename;
    const extension = extensionIndex > 0 ? filename.slice(extensionIndex) : '';
    return `${base} (${suffix})${extension}`;
}

async function saveFileWithoutOverwrite(folderPath, filename, bytes) {
    validateFilename(filename);
    if (!(bytes instanceof ArrayBuffer)) {
        throw new Error('The downloaded file data is invalid.');
    }

    for (let suffix = 0; suffix < 100; suffix += 1) {
        const candidate = candidateFilename(filename, suffix);
        const filePath = path.join(folderPath, candidate);
        let fileHandle;
        try {
            fileHandle = await open(filePath, 'wx');
        } catch (error) {
            if (error.code === 'EEXIST') continue;
            throw error;
        }

        try {
            await fileHandle.writeFile(Buffer.from(bytes));
            await fileHandle.close();
            return { filename: candidate, path: filePath };
        } catch (error) {
            await fileHandle.close().catch((closeError) => {
                console.error('Could not close an incomplete download file:', closeError);
            });
            await unlink(filePath).catch((cleanupError) => {
                console.error('Could not remove an incomplete download file:', cleanupError);
            });
            throw error;
        }
    }

    throw new Error('Could not find an unused filename in the selected folder.');
}

module.exports = { saveFileWithoutOverwrite, validateFilename };
