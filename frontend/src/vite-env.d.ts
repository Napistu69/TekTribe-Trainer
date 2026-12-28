/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string
  readonly VITE_OVERSEER_ID_ISSUER: string
  readonly VITE_OVERSEER_ID_CLIENT_ID: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
