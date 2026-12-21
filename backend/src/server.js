import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import healthRoutes from './routes/health.js';

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN?.split(',') || false }));
app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => res.json({ message: 'Cricket Performance Manager API' }));
app.use('/api/health', healthRoutes);

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

app.listen(port, () => {
  console.log(`Cricket Performance Manager API listening on port ${port}`);
});
