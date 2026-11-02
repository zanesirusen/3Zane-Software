'use strict';

const preview = document.querySelector('.preview');
const supportsHover = window.matchMedia('(hover: hover) and (pointer: fine)');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (preview && !prefersReducedMotion.matches) {
    let touchResetTimer;

    const tiltToPointer = (event) => {
        const bounds = preview.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = (event.clientY - bounds.top) / bounds.height;
        const rotateY = (x - 0.5) * 12;
        const rotateX = (0.5 - y) * 10;

        preview.style.setProperty('--preview-rotate-x', `${rotateX.toFixed(2)}deg`);
        preview.style.setProperty('--preview-rotate-y', `${rotateY.toFixed(2)}deg`);
        preview.classList.add('is-tilting');
    };

    const resetTilt = () => {
        preview.style.removeProperty('--preview-rotate-x');
        preview.style.removeProperty('--preview-rotate-y');
        preview.classList.remove('is-tilting');
    };

    if (supportsHover.matches) {
        preview.addEventListener('pointermove', tiltToPointer);
        preview.addEventListener('pointerleave', resetTilt);
    }

    preview.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'touch') return;

        window.clearTimeout(touchResetTimer);
        tiltToPointer(event);
        touchResetTimer = window.setTimeout(resetTilt, 900);
    });
}
