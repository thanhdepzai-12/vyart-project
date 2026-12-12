export function normalizeRole(value) {
  return typeof value === 'string' ? value.trim() || 'user' : 'user';
}
