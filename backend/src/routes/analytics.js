
import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

// GET /api/analytics
router.get('/', async (req, res) => {
    try {
        const [
            overviewResult,
            topRunScorersResult,
            topWicketTakersResult,
            topFieldersResult
        ] = await Promise.all([

            // Overall statistics
            pool.query(`
                SELECT
                    (SELECT COUNT(*)::INTEGER
                     FROM public.players) AS total_players,

                    (SELECT COUNT(*)::INTEGER
                     FROM public.matches) AS total_matches,

                    COALESCE(SUM(mp.runs_scored), 0)::INTEGER
                        AS total_runs,

                    COALESCE(SUM(mp.wickets_taken), 0)::INTEGER
                        AS total_wickets,

                    COALESCE(SUM(mp.fours), 0)::INTEGER
                        AS total_fours,

                    COALESCE(SUM(mp.sixes), 0)::INTEGER
                        AS total_sixes

                FROM public.manual_performances mp
            `),

            // Top 5 run scorers
            pool.query(`
                SELECT
                    p.id AS player_id,
                    p.full_name AS player_name,
                    COALESCE(SUM(mp.runs_scored), 0)::INTEGER AS runs,
                    COUNT(DISTINCT mp.match_id)::INTEGER AS matches
                FROM public.players p
                JOIN public.manual_performances mp
                    ON mp.player_id = p.id
                GROUP BY p.id, p.full_name
                ORDER BY runs DESC, p.full_name ASC
                LIMIT 5
            `),

            // Top 5 wicket takers
            pool.query(`
                SELECT
                    p.id AS player_id,
                    p.full_name AS player_name,
                    COALESCE(SUM(mp.wickets_taken), 0)::INTEGER AS wickets,
                    COUNT(DISTINCT mp.match_id)::INTEGER AS matches
                FROM public.players p
                JOIN public.manual_performances mp
                    ON mp.player_id = p.id
                GROUP BY p.id, p.full_name
                ORDER BY wickets DESC, p.full_name ASC
                LIMIT 5
            `),

            // Top 5 fielders
            pool.query(`
                SELECT
                    p.id AS player_id,
                    p.full_name AS player_name,
                    COALESCE(SUM(mp.catches), 0)::INTEGER AS catches,
                    COALESCE(SUM(mp.run_outs), 0)::INTEGER AS run_outs,
                    COALESCE(SUM(mp.stumpings), 0)::INTEGER AS stumpings,
                    (
                        COALESCE(SUM(mp.catches), 0) +
                        COALESCE(SUM(mp.run_outs), 0) +
                        COALESCE(SUM(mp.stumpings), 0)
                    )::INTEGER AS total_dismissals
                FROM public.players p
                JOIN public.manual_performances mp
                    ON mp.player_id = p.id
                GROUP BY p.id, p.full_name
                HAVING (
                    COALESCE(SUM(mp.catches), 0) +
                    COALESCE(SUM(mp.run_outs), 0) +
                    COALESCE(SUM(mp.stumpings), 0)
                ) > 0
                ORDER BY total_dismissals DESC, p.full_name ASC
                LIMIT 5
            `)
        ]);

        return res.json({
            success: true,

            overview: overviewResult.rows[0],

            topRunScorers: topRunScorersResult.rows,

            topWicketTakers: topWicketTakersResult.rows,

            topFielders: topFieldersResult.rows
        });

    } catch (error) {
        console.error('Analytics error:', error);

        return res.status(500).json({
            success: false,
            error: 'Failed to load analytics',
            detail: error.message
        });
    }
});

export default router;
