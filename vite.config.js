import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import searchHandler from './api/search.js';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'youtube-lite-search-api',
      configureServer(server) {
        server.middlewares.use('/api/search', (req, res) => {
          const url = new URL(req.url || '/', 'http://localhost');
          req.query = Object.fromEntries(url.searchParams.entries());
          const response = Object.create(res);
          response.status = (code) => { res.statusCode = code; return response; };
          response.json = (payload) => {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(payload));
            return response;
          };
          searchHandler(req, response);
        });
      }
    }
  ]
});
