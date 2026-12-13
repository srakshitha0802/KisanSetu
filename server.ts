import 'dotenv/config';
import http from 'http';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { WebSocketServer } from 'ws';
import { app } from './src/server/app.ts';
import { attachVoiceAgentWebSocket } from './src/server/liveVoiceAgent.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  attachVoiceAgentWebSocket(wss);

  server.on('upgrade', (request, socket, head) => {
    try {
      const pathname = new URL(
        request.url || '/',
        `http://${request.headers.host || 'localhost'}`
      ).pathname;
      if (pathname === '/ws/voice-agent') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      // Ignore malformed upgrade URL
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {
          server,
          path: '/__vite_hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`KisanSetu server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
