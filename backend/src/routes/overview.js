
import express from 'express';
import { pool } from '../config/db.js';

const router = express.Router();

router.get('/', async (_req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                (SELECT COUNT(*)::INTEGER
                 FROM players
                 WHERE is_active = TRUE) AS total_players,

                (SELECT COUNT(*)::INTEGER
                 FROM teams) AS active_teams,

                (SELECT COUNT(*)::INTEGER
                 FROM matches) AS total_matches,

                (SELECT COUNT(*)::INTEGER
                 FROM manual_performances) AS total_performances
        `);

        return res.json({
            success: true,
            overview: result.rows[0]
        });

    } catch (error) {
        console.error('Overview statistics error:', error);

        return res.status(500).json({
            success: false,
            error: 'Failed to load overview statistics'
        });
    }
});

export default router;
