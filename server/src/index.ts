import express from 'express';
import path from 'path';
import fs from 'fs';
import { config, engines } from './config';
import { api } from './routes/api';

const app = express();
app.use(express.json({ limit: '30mb' }));
app.use('/api', api);

// Serve the built React app (client/dist) so one container = one port
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
} else {
  app.get('/', (_req, res) => res.send('VaaniConnect API is running. Build the client to see the app.'));
}

app.listen(config.port, () => {
  const e = engines();
  console.log(`VaaniConnect running on http://localhost:${config.port}`);
  console.log(`Speech: ${e.speech} | Understanding: ${e.understanding} | Wispr key: ${e.wispr ? 'set' : 'not set'} | AI key: ${e.ai ? 'set' : 'not set'}`);
});
