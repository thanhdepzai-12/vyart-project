export const desktopAdminProfile = '/profile?tab=photobooth';

function desktopServer() {
  const fallback = 'http://localhost:5180';
  try {
    const server = new URL(import.meta.env.VITE_PHOTOBOOTH_SERVER_URL || fallback);
    if (['http:', 'https:'].includes(server.protocol) && !server.username && !server.password) {
      return server;
    }
  } catch {
    // Use the standard local port when the deployment URL is invalid.
  }
  return new URL(fallback);
}

export function desktopServerOrigin() {
  return desktopServer().origin;
}

export function desktopAdminUrl(workspace) {
  const server = desktopServer();
  const prefix = server.pathname.replace(/\/+$/, '');
  const url = new URL(server.origin);
  url.pathname = `${prefix}/admins`;
  url.searchParams.set('section', 'machines');
  if (url.protocol === 'https:' && workspace) url.searchParams.set('workspace', workspace);
  return url.href;
}
