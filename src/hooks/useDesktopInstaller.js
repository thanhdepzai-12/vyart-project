import { useSyncExternalStore } from 'react';

const mobileLayout = '(max-width: 768px), (hover: none) and (pointer: coarse)';

function subscribe(onChange) {
  const media = window.matchMedia?.(mobileLayout);
  media?.addEventListener?.('change', onChange);
  return () => media?.removeEventListener?.('change', onChange);
}

function canUseDesktopInstaller() {
  const { userAgent, userAgentData, maxTouchPoints } = window.navigator;
  const isMobileDevice =
    userAgentData?.mobile ||
    /Android|iPhone|iPad|iPod|Windows Phone/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);

  return !isMobileDevice && !window.matchMedia?.(mobileLayout)?.matches;
}

export default function useDesktopInstaller() {
  return useSyncExternalStore(subscribe, canUseDesktopInstaller, () => false);
}
