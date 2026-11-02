'use strict';

const preview = document.querySelector('.preview');
const previewStage = document.querySelector('.preview-stage');
const supportsHover = window.matchMedia('(hover: hover) and (pointer: fine)');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (preview) {
    const completedCount = preview.querySelector('#preview-completed');
    const totalCount = preview.querySelector('#preview-total');
    const kindLabel = preview.querySelector('#preview-kind');
    const statusLine = preview.querySelector('#preview-status');
    const speedLabel = preview.querySelector('#preview-speed');
    const elapsedLabel = preview.querySelector('#preview-elapsed');
    const progressBar = preview.querySelector('.preview-progress');
    const progressFill = progressBar.querySelector('span');
    const badgeText = preview.querySelector('#preview-badge-text');
    const rows = [...preview.querySelectorAll('.preview-row')];
    const phases = [
        { label: 'Memeriksa metadata', row: 'Diperiksa', badge: 'Memeriksa antrean' },
        { label: 'Mengunduh file', row: 'Mengunduh', badge: 'Antrean berjalan' },
        { label: 'Menyimpan ke komputer', row: 'Menyimpan', badge: 'Menyimpan file' },
        { label: 'Unduhan selesai', row: 'Tersimpan', badge: 'Asset tersimpan' },
    ];
    const jobs = [
        {
            kind: 'AUDIO ASSETS',
            total: 100,
            completed: 68,
            speed: '2,4 MB/s',
            files: ['rbxasset_407251.ogg', 'rbxasset_293810.ogg', 'rbxasset_184092.ogg', 'rbxasset_310842.ogg', 'rbxasset_512903.ogg'],
        },
        {
            kind: 'IMAGE ASSETS',
            total: 48,
            completed: 31,
            speed: '1,8 MB/s',
            files: ['rbximage_720184.png', 'rbximage_820631.png', 'rbximage_419205.png', 'rbximage_301772.png', 'rbximage_994180.png'],
        },
        {
            kind: '3D MODEL ASSETS',
            total: 32,
            completed: 14,
            speed: '3,1 MB/s',
            files: ['rbxmodel_584210.mesh', 'rbxmodel_190472.mesh', 'rbxmodel_712548.mesh', 'rbxmodel_385099.mesh', 'rbxmodel_860231.mesh'],
        },
    ];
    let activeJob = 0;
    let phaseIndex = 1;
    let filesCompleted = 0;
    let elapsedSeconds = 18;
    let queueTimer;

    const refreshRow = (row, name, status) => {
        row.classList.remove('is-changing');
        row.querySelector('.row-name').textContent = name;
        row.querySelector('.row-status').textContent = status;
        void row.offsetWidth;
        row.classList.add('is-changing');
    };

    const renderQueue = () => {
        const job = jobs[activeJob];
        const phase = phases[phaseIndex];
        const percent = Math.min(100, ((job.completed + phaseIndex / phases.length) / job.total) * 100);

        kindLabel.textContent = job.kind;
        completedCount.textContent = String(job.completed);
        totalCount.textContent = String(job.total);
        statusLine.textContent = `${phase.label} · ${job.files[0]}`;
        speedLabel.textContent = phaseIndex === 1 ? job.speed : phaseIndex === 0 ? 'Menyiapkan…' : 'Memproses';
        elapsedLabel.textContent = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(elapsedSeconds % 60).padStart(2, '0')}`;
        progressBar.setAttribute('aria-valuenow', String(Math.round(percent)));
        progressFill.style.width = `${percent}%`;
        badgeText.textContent = phase.badge;

        rows.forEach((row, index) => {
            const status = index === 0
                ? phase.row
                : index === 1 ? 'Dalam antrean' : 'Tersimpan';
            refreshRow(row, job.files[index], status);
        });
    };

    const advanceQueue = () => {
        phaseIndex += 1;
        elapsedSeconds += 2;

        if (phaseIndex === phases.length) {
            phaseIndex = 0;
            filesCompleted += 1;
            const job = jobs[activeJob];
            job.completed = job.completed >= job.total ? 8 : job.completed + 1;

            if (filesCompleted === 2) {
                filesCompleted = 0;
                activeJob = (activeJob + 1) % jobs.length;
            } else {
                job.files.unshift(job.files.pop());
            }
        }

        renderQueue();
    };

    const stopQueue = () => {
        window.clearInterval(queueTimer);
        queueTimer = undefined;
    };

    const syncQueue = () => {
        stopQueue();
        if (!prefersReducedMotion.matches && !document.hidden) {
            queueTimer = window.setInterval(advanceQueue, 1400);
        }
    };

    renderQueue();
    document.addEventListener('visibilitychange', syncQueue);
    prefersReducedMotion.addEventListener('change', syncQueue);
    syncQueue();
}

if (preview && !prefersReducedMotion.matches) {
    const maxRotateX = supportsHover.matches ? 32 : 14;
    const maxRotateY = supportsHover.matches ? 44 : 16;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let tiltFrame;
    let touchResetTimer;

    const animateTilt = () => {
        currentX += (targetX - currentX) * 0.17;
        currentY += (targetY - currentY) * 0.17;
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

    const hoverRegion = preview.closest('.hero') ?? previewStage ?? preview;

    if (previewStage) {
        hoverRegion.addEventListener('pointermove', (event) => {
            if (event.pointerType !== 'mouse') return;

            const bounds = previewStage.getBoundingClientRect();
            const margin = 90;
            const isNearPreview = event.clientX >= bounds.left - margin
                && event.clientX <= bounds.right + margin
                && event.clientY >= bounds.top - margin
                && event.clientY <= bounds.bottom + margin;

            if (isNearPreview) {
                tiltToPointer(event);
            } else if (preview.classList.contains('is-tilting')) {
                resetTilt();
            }
        });
        hoverRegion.addEventListener('pointerleave', resetTilt);
    }

    hoverRegion.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'touch') return;

        window.clearTimeout(touchResetTimer);
        tiltToPointer(event);
        touchResetTimer = window.setTimeout(resetTilt, 900);
    });
}

if (!prefersReducedMotion.matches && 'IntersectionObserver' in window) {
    const revealTargets = document.querySelectorAll('.section-heading, .feature, .step, .download-panel');
    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.dataset.reveal = 'visible';
            observer.unobserve(entry.target);
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -24px 0px' });

    revealTargets.forEach((target, index) => {
        target.dataset.reveal = 'pending';
        target.style.setProperty('--reveal-delay', `${(index % 3) * 90}ms`);
        revealObserver.observe(target);
    });
}
