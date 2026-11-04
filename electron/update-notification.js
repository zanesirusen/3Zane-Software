'use strict';

const version = document.querySelector('#version');
const restartButton = document.querySelector('#restart');
const laterButton = document.querySelector('#later');

window.zaneUpdateNotice.onVersion((nextVersion) => {
    version.textContent = nextVersion ? `Versi ${nextVersion}` : 'Versi terbaru';
});

restartButton.addEventListener('click', () => window.zaneUpdateNotice.choose('restart'));
laterButton.addEventListener('click', () => window.zaneUpdateNotice.choose('later'));
