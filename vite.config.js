import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
    const { API_URL = 'http://localhost:5005', API_KEY } = loadEnv(mode, process.cwd(), '');
    if (command === 'serve' && !API_KEY) console.warn('Thiếu API_KEY trong .env.local, xem README.md');

    return {
        server: {
            proxy: {
                // same origin for the browser (no CORS), and the API key never reaches it
                '/api': {
                    target: API_URL,
                    changeOrigin: true,
                    headers: API_KEY ? { 'x-api-key': API_KEY } : {},
                    rewrite: (path) => path.replace(/^\/api/, ''),
                },
            },
        },
    };
});
