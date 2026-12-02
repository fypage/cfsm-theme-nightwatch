import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 运行时配置全部来自环境变量，不写死任何 Worker 地址
function runtimeConfig() {
  return {
    name: 'cfsm-runtime-config',
    transformIndexHtml(html) {
      const api = process.env.API_BASE || process.env.VITE_API_BASE || ''
      const title = process.env.TITLE || process.env.VITE_TITLE || 'CF Server Monitor'
      return html
        .replaceAll('__API_BASE__', api)
        .replaceAll('__TITLE__', title)
    }
  }
}

export default defineConfig({
  base: './',
  plugins: [vue(), runtimeConfig()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    cssCodeSplit: false,
    target: 'es2019',
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]'
      }
    }
  }
})
