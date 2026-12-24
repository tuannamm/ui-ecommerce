import { defineConfig } from 'vite';

export default defineConfig({
    server: {
        proxy: {
            // same origin for the browser, so the backend needs no CORS
            '/api': {
                target: process.env.API_URL || 'http://localhost:5005',
                changeOrigin: true,
                rewrite: (path) => path.replace(/^\/api/, ''),
            },
        },
    },
});
