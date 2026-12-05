// ダブルクリックで開けるデモ用の1ファイルHTMLを作る設定（npm run build:demo）
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  define: {
    'import.meta.env.VITE_FIREBASE_API_KEY': '""',
    'import.meta.env.VITE_FIREBASE_PROJECT_ID': '""',
  },
  build: { outDir: 'demo-dist', emptyOutDir: true },
})
