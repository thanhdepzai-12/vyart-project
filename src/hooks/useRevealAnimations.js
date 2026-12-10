import { useEffect } from 'react';

let loaded;
let initialized = false;

export default function useRevealAnimations() {
  useEffect(() => {
    let active = true;
    const frame = requestAnimationFrame(() => {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      loaded ??= import('aos/dist/aos.css').then(() => import('aos'));
      loaded
        .then(({ default: AOS }) => {
          if (!active) return;
          if (!initialized) {
            AOS.init({ duration: 500, once: true, offset: 20, easing: 'ease-out-cubic' });
            initialized = true;
          } else AOS.refreshHard();
        })
        .catch(() => {
          loaded = undefined;
          document
            .querySelectorAll('[data-aos]')
            .forEach((item) => item.removeAttribute('data-aos'));
        });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, []);
}
