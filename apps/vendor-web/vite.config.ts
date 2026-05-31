import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
  // @tailwindcss/vite compiles the `@import "tailwindcss"` + @theme tokens in
  // src/index.css. Without it, Tailwind utilities are never generated.
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    // 3402 to avoid colliding with admin-web (3300).
    port: 3402,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
