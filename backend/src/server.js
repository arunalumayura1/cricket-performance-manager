
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';

import matchRoutes from './routes/matches.js';
import teamRoutes from './routes/teams.js';
import performanceRoutes from './routes/performances.js';
import healthRoutes from './routes/health.js';
import playerRoutes from './routes/players.js';
import analyticsRoutes from './routes/analytics.js';
import overviewRoutes from './routes/overview.js';
import liveSyncRoutes, { startLiveSyncWorker } from './routes/live-sync.js';

const app = express();
const port = Number(process.env.PORT || 4000);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.use(express.static(path.resolve(__dirname, '../../frontend')));

app.get('/', (_req, res) => {
    res.sendFile(
        path.resolve(__dirname, '../../frontend/index.html')
    );
});

app.use('/api/health', healthRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/performances', performanceRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/overview', overviewRoutes);
app.use('/api/live-sync', liveSyncRoutes);

app.use((req, res) => {
    res.status(404).json({
        error: 'Route not found'
    });
});

app.listen(port, () => {
    startLiveSyncWorker();
    console.log(
        `Cricket Performance Manager running at http://localhost:${port}`
    );
});
