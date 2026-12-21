import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import artUploaderPlugin from './vite-plugins/artUploaderPlugin.mjs'
import projectUploaderPlugin from './vite-plugins/projectUploaderPlugin.mjs'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), artUploaderPlugin(), projectUploaderPlugin()],
  css: {
     preprocessorOptions: {
        scss: {
          silenceDeprecations: [
            'import',
            'mixed-decls',
            'color-functions',
            'global-builtin',
          ],
        },
     },
  },
})
