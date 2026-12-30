/// <reference types="vite/client" />

interface ImportMetaEnv {
	readonly VITE_STREAM_URL?: string
	readonly VITE_AGENT_API_BASE?: string
	readonly VITE_DEFAULT_ROOM_ID?: string
	readonly VITE_SPEECH_LANG?: string
}

interface ImportMeta {
	readonly env: ImportMetaEnv
}
