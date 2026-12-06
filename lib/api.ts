const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim() || 'http://localhost:3001';

export const API_BASE_URL = configuredApiUrl.replace(/\/+$/, '');

export function apiUrl(path: string) {
  const internal = typeof window === 'undefined' ? process.env.MENU_FLOW_INTERNAL_API_URL?.trim() : undefined;
  const base = internal ? internal.replace(/\/+$/, '') : API_BASE_URL;
  return `${base}/${path.replace(/^\/+/, '')}`;
}
