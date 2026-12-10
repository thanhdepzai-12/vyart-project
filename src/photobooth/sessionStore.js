/**
 * Temporary client-side store for an active Photo Booth studio capture & result handoff.
 * Raw shots stay strictly on the user's device; only the composed final image is uploaded
 * when the authenticated user explicitly clicks "Lưu vào tài khoản".
 */

const STORAGE_KEY = 'myfcam_photobooth_active_session_v1';

let memorySession = null;

export function saveActivePhotoSession(payload) {
  memorySession = payload;
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        sessionId: payload?.sessionId || null,
        sessionToken: payload?.sessionToken || null,
        frame: payload?.frame || null,
        filterId: payload?.filterId || 'original',
        photos: payload?.photos || [],
        slotAssignments: payload?.slotAssignments,
        completedReported: Boolean(payload?.completedReported),
        createdAt: payload?.createdAt || Date.now(),
      }),
    );
  } catch {
    // SessionStorage quota may be exceeded for very high-res multi-shot captures;
    // keep in-memory copy intact for SPA navigation.
  }
}

export function loadActivePhotoSession() {
  if (memorySession) return memorySession;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    memorySession = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function clearActivePhotoSession() {
  memorySession = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage cleanup error
  }
}
