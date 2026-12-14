import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handleApiRequest } from './server/api.mjs';

function attemptsApiPlugin(): Plugin {
  const middleware = async (req: any, res: any, next: () => void) => {
    try {
      const handled = await handleApiRequest(req, res);
      if (!handled) next();
    } catch (err) {
      next();
    }
  };
  return {
    name: 'gate-attempts-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  plugins: [react(), attemptsApiPlugin()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react'],
          katex: ['katex'],
          questionBank: ['./src/data/questions.json', './src/data/chapters.json'],
        },
      },
    },
  },
});
