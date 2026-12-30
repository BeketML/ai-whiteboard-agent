/**
 * Resolve a backend path such as `/api/...`.
 *
 * Paths stay relative by default (same origin or the Vite dev proxy). Set
 * `VITE_AGENT_API_BASE` when the backend runs on another origin.
 */
export function apiUrl(pathOrUrl: string): string {
	if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl
	const base = (import.meta.env.VITE_AGENT_API_BASE ?? '').trim().replace(/\/$/, '')
	return `${base}${pathOrUrl}`
}
