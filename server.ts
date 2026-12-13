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
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/voice-agent' });
  attachVoiceAgentWebSocket(wss);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`KisanSetu server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
