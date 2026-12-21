import { Router } from 'express';
import { checkDatabase } from '../config/db.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'Cricket Performance Manager API' });
});

router.get('/database', async (_req, res) => {
  try {
    const database = await checkDatabase();
    res.json({ status: 'connected', database: database.database_name, databaseTime: database.database_time });
  } catch (error) {
    console.error('Database health check failed:', error.message);
    res.status(503).json({ status: 'disconnected', message: 'Database connection failed' });
  }
});

export default router;
