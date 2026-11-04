'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');

test('NSIS installer and uninstaller use the agreement and branded wizard pages', () => {
    const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const license = fs.readFileSync(path.join(root, 'installer-license.txt'), 'utf8');
    const installerScript = fs.readFileSync(path.join(root, 'build', 'installer.nsh'), 'utf8');
    const nsis = packageJson.build.nsis;

    assert.equal(nsis.oneClick, false);
    assert.equal(nsis.license, 'installer-license.txt');
    assert.equal(nsis.allowToChangeInstallationDirectory, true);
    assert.equal(nsis.include, 'build/installer.nsh');
    assert.match(license, /selecting "I Agree"/);
    assert.match(installerScript, /customUnWelcomePage/);
    assert.match(installerScript, /berhasil dihapus dari komputer Anda/i);
    assert.match(installerScript, /MUI_BGCOLOR "080E18"/);
    assert.match(installerScript, /MUI_TEXTCOLOR "E5EDF8"/);
});
