import react from '@vitejs/plugin-react-swc'
import { fileURLToPath } from 'url'
import { defineConfig } from 'vite'
import { zodLocalePlugin } from './scripts/vite-zod-locale-plugin.js'

/**
 * The app is a static SPA; all model calls go through the FastAPI service in `backend/`.
 *
 * `VITE_AGENT_API` (shell variable) sets where the dev server proxies `/stream` and `/api`.
 * See `.env.example` for the variables that are compiled into the client.
 */
export default defineConfig(() => {
	return {
		root: '.',
		publicDir: 'public',
		server: {
			host: '0.0.0.0',
			proxy: {
				'/stream': {
					target: process.env.VITE_AGENT_API ?? 'http://127.0.0.1:8000',
					changeOrigin: true,
				},
				'/api': {
					target: process.env.VITE_AGENT_API ?? 'http://127.0.0.1:8000',
					changeOrigin: true,
				},
			},
		},
		build: {
			chunkSizeWarningLimit: 3000,
		},
		plugins: [
			zodLocalePlugin(fileURLToPath(new URL('./scripts/zod-locales-shim.js', import.meta.url))),
			react(),
		],
	}
})
