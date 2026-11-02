'use strict';

const preview = document.querySelector('.preview');
const supportsHover = window.matchMedia('(hover: hover) and (pointer: fine)');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (preview && supportsHover.matches && !prefersReducedMotion.matches) {
    preview.addEventListener('pointermove', (event) => {
        const bounds = preview.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = (event.clientY - bounds.top) / bounds.height;
        const rotateY = (x - 0.5) * 12;
        const rotateX = (0.5 - y) * 10;

        preview.style.setProperty('--preview-rotate-x', `${rotateX.toFixed(2)}deg`);
        preview.style.setProperty('--preview-rotate-y', `${rotateY.toFixed(2)}deg`);
        preview.classList.add('is-tilting');
    });

    preview.addEventListener('pointerleave', () => {
        preview.style.removeProperty('--preview-rotate-x');
        preview.style.removeProperty('--preview-rotate-y');
        preview.classList.remove('is-tilting');
    });
}
