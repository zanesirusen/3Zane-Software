'use strict';

const preview = document.querySelector('.preview');
const previewStage = document.querySelector('.preview-stage');
const supportsHover = window.matchMedia('(hover: hover) and (pointer: fine)');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (preview) {
    const completedCount = preview.querySelector('#preview-completed');
    const statusLine = preview.querySelector('#preview-status');
    const progressBar = preview.querySelector('.preview-progress');
    const progressFill = progressBar.querySelector('span');
    const badgeText = preview.querySelector('#preview-badge-text');
    const rows = [...preview.querySelectorAll('.preview-row')];
    const phases = [
        { label: 'Memeriksa metadata', row: 'Memeriksa' },
        { label: 'Mengunduh file', row: 'Mengunduh' },
        { label: 'Menyimpan file', row: 'Menyimpan' },
        { label: 'Unduhan selesai', row: 'Tersimpan' },
    ];
    let completed = 68;
    let phaseIndex = 1;
    let nextAssetId = 407252;
    let assetIds = ['rbxasset_407251.ogg', 'rbxasset_293810.ogg', 'rbxasset_184092.ogg'];
    let progressTimer;

    const renderQueue = () => {
        const phase = phases[phaseIndex];
        const progress = Math.min(100, completed + phaseIndex * 0.2);

        completedCount.textContent = String(completed);
        statusLine.textContent = `${phase.label} · ${assetIds[0]}`;
        progressBar.setAttribute('aria-valuenow', String(completed));
        progressFill.style.width = `${progress}%`;
        badgeText.textContent = phaseIndex === phases.length - 1 ? 'Asset tersimpan' : 'Antrean berjalan';

        rows.forEach((row, index) => {
            row.querySelector('.row-name').textContent = assetIds[index];
            row.querySelector('.row-status').textContent = index === 0
                ? phase.row
                : index === 1 ? 'Dalam antrean' : 'Tersimpan';
        });
    };

    const advanceQueue = () => {
        phaseIndex += 1;
        if (phaseIndex === phases.length) {
            phaseIndex = 0;
            completed = completed === 100 ? 68 : completed + 1;
            assetIds = [assetIds[1], assetIds[2], `rbxasset_${nextAssetId}.ogg`];
            nextAssetId += 1;
        }
        renderQueue();
    };

    const stopQueue = () => {
        window.clearInterval(progressTimer);
        progressTimer = undefined;
    };

    const syncQueue = () => {
        stopQueue();
        if (!prefersReducedMotion.matches && !document.hidden) {
            progressTimer = window.setInterval(advanceQueue, 1400);
        }
    };

    renderQueue();
    document.addEventListener('visibilitychange', syncQueue);
    prefersReducedMotion.addEventListener('change', syncQueue);
    syncQueue();
}

if (preview && !prefersReducedMotion.matches) {
    const maxRotateX = 22;
    const maxRotateY = 30;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let tiltFrame;
    let touchResetTimer;

    const animateTilt = () => {
        currentX += (targetX - currentX) * 0.16;
        currentY += (targetY - currentY) * 0.16;
        preview.style.setProperty('--preview-rotate-x', `${currentX.toFixed(2)}deg`);
        preview.style.setProperty('--preview-rotate-y', `${currentY.toFixed(2)}deg`);

        if (Math.abs(targetX - currentX) > 0.08 || Math.abs(targetY - currentY) > 0.08) {
            tiltFrame = window.requestAnimationFrame(animateTilt);
            return;
        }

        currentX = targetX;
        currentY = targetY;
        preview.style.setProperty('--preview-rotate-x', `${currentX.toFixed(2)}deg`);
        preview.style.setProperty('--preview-rotate-y', `${currentY.toFixed(2)}deg`);

        if (currentX === 0 && currentY === 0) {
            preview.classList.remove('is-tilting');
            preview.style.removeProperty('--preview-rotate-x');
            preview.style.removeProperty('--preview-rotate-y');
            preview.style.removeProperty('--pointer-x');
            preview.style.removeProperty('--pointer-y');
        }

        tiltFrame = undefined;
    };

    const tiltToPointer = (event) => {
        const bounds = previewStage.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
        const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));

        targetY = (x - 0.5) * maxRotateY;
        targetX = (0.5 - y) * maxRotateX;
        preview.style.setProperty('--pointer-x', `${(x * 100).toFixed(1)}%`);
        preview.style.setProperty('--pointer-y', `${(y * 100).toFixed(1)}%`);
        preview.classList.add('is-tilting');

        if (tiltFrame === undefined) {
            tiltFrame = window.requestAnimationFrame(animateTilt);
        }
    };

    const resetTilt = () => {
        targetX = 0;
        targetY = 0;
        if (tiltFrame === undefined) {
            tiltFrame = window.requestAnimationFrame(animateTilt);
        }
    };

    if (supportsHover.matches && previewStage) {
        previewStage.addEventListener('pointerenter', () => preview.classList.add('is-tilting'));
        previewStage.addEventListener('pointermove', tiltToPointer);
        previewStage.addEventListener('pointerleave', resetTilt);
    }

    (previewStage ?? preview).addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'touch') return;

        window.clearTimeout(touchResetTimer);
        tiltToPointer(event);
        touchResetTimer = window.setTimeout(resetTilt, 900);
    });
}
