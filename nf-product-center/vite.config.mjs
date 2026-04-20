import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/tushare': {
        target: 'https://api.tushare.pro',
        changeOrigin: true,
        rewrite: () => '/',
      },
      '/bailian': {
        target: 'https://coding.dashscope.aliyuncs.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/bailian/, ''),
      },
    },
  },
})
