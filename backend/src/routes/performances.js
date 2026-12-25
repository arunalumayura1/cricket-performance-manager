
import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

const performanceFields = [
  'runs_scored',
  'balls_faced',
  'fours',
  'sixes',
  'wickets_taken',
  'runs_conceded',
  'catches',
  'run_outs',
  'stumpings'
];

// Validate performance data
function validatePerformance(data) {
  for (const field of performanceFields) {
    if (data[field] !== undefined) {
      const value = Number(data[field]);

      if (!Number.isInteger(value) || value < 0) {
        return `${field} must be a non-negative integer`;
      }
    }
  }

  if (data.overs_bowled !== undefined) {
    const overs = String(data.overs_bowled);

    if (!/^\d+(\.[0-5])?$/.test(overs)) {
      return 'Invalid overs format. Use values such as 4.0 or 4.3';
    }
  }

  return null;
}

// POST /api/performances
router.post('/', async (req, res) => {
  const {
    match_id,
    player_id,
    team_id,
    runs_scored = 0,
    balls_faced = 0,
    fours = 0,
    sixes = 0,
    wickets_taken = 0,
    overs_bowled = 0,
    runs_conceded = 0,
    catches = 0,
    run_outs = 0,
    stumpings = 0,
    notes,
    entered_by
  } = req.body;

  if (!match_id || !player_id) {
    return res.status(400).json({
      error: 'Match ID and Player ID are required'
    });
  }

  const data = {
    runs_scored,
    balls_faced,
    fours,
    sixes,
    wickets_taken,
    overs_bowled,
    runs_conceded,
    catches,
    run_outs,
    stumpings
  };

  const validationError = validatePerformance(data);

  if (validationError) {
    return res.status(400).json({
      error: validationError
    });
  }

  let client;

  try {
    client = await pool.connect();

    // Diagnostic: identify the actual database used by this request
    const dbCheck = await client.query(`
      SELECT
        current_database() AS database_name,
        current_schema() AS schema_name,
        current_setting('search_path') AS search_path
    `);

    console.log('PERFORMANCE DB CHECK:', dbCheck.rows[0]);

    await client.query('BEGIN');

    // Check match exists
    const matchResult = await client.query(
      'SELECT id FROM public.matches WHERE id = $1',
      [match_id]
    );

    if (!matchResult.rowCount) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        error: 'Match not found'
      });
    }

    // Check player exists
    const playerResult = await client.query(
      'SELECT id FROM public.players WHERE id = $1',
      [player_id]
    );

    if (!playerResult.rowCount) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        error: 'Player not found'
      });
    }

    // Check team belongs to the match
    if (team_id) {
      const teamResult = await client.query(
        `SELECT team_id
         FROM public.match_teams
         WHERE match_id = $1 AND team_id = $2`,
        [match_id, team_id]
      );

      if (!teamResult.rowCount) {
        await client.query('ROLLBACK');

        return res.status(400).json({
          error: 'Selected team does not belong to this match'
        });
      }
    }

    // Insert performance record
    const result = await client.query(
      `INSERT INTO public.manual_performances (
        match_id,
        player_id,
        team_id,
        runs_scored,
        balls_faced,
        fours,
        sixes,
        wickets_taken,
        overs_bowled,
        runs_conceded,
        catches,
        run_outs,
        stumpings,
        notes,
        entered_by
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15
      )
      RETURNING *`,
      [
        match_id,
        player_id,
        team_id || null,
        runs_scored,
        balls_faced,
        fours,
        sixes,
        wickets_taken,
        overs_bowled,
        runs_conceded,
        catches,
        run_outs,
        stumpings,
        notes || null,
        entered_by || null
      ]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message: 'Performance saved successfully',
      performance: result.rows[0]
    });

  } catch (error) {
    console.error('Create performance error:', error);

    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Rollback error:', rollbackError);
      }
    }

    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Performance for this player in this match already exists'
      });
    }

    if (error.code === '22P02') {
      return res.status(400).json({
        error: 'Invalid ID format'
      });
    }

    // Temporary diagnostic response
    return res.status(500).json({
      error: 'Failed to save performance',
      detail: error.message,
      code: error.code,
      constraint: error.constraint,
      table: error.table,
      column: error.column
    });

  } finally {
    client?.release();
  }
});

// GET /api/performances/match/:matchId
router.get('/match/:matchId', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        mp.*,
        p.full_name,
        p.player_code,
        p.primary_role,
        t.name AS team_name
       FROM public.manual_performances mp
       JOIN public.players p ON p.id = mp.player_id
       LEFT JOIN public.teams t ON t.id = mp.team_id
       WHERE mp.match_id = $1
       ORDER BY p.full_name`,
      [req.params.matchId]
    );

    return res.json({
      success: true,
      count: result.rowCount,
      performances: result.rows
    });

  } catch (error) {
    console.error('Get match performances error:', error);

    return res.status(500).json({
      error: 'Failed to retrieve match performances',
      detail: error.message,
      code: error.code
    });
  }
});

// GET /api/performances/player/:playerId
router.get('/player/:playerId', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        mp.*,
        m.title AS match_title,
        m.match_format,
        m.scheduled_at,
        t.name AS team_name
       FROM public.manual_performances mp
       JOIN public.matches m ON m.id = mp.match_id
       LEFT JOIN public.teams t ON t.id = mp.team_id
       WHERE mp.player_id = $1
       ORDER BY m.scheduled_at DESC NULLS LAST,
                mp.entered_at DESC`,
      [req.params.playerId]
    );

    return res.json({
      success: true,
      count: result.rowCount,
      performances: result.rows
    });

  } catch (error) {
    console.error('Get player performances error:', error);

    return res.status(500).json({
      error: 'Failed to retrieve player performances',
      detail: error.message,
      code: error.code
    });
  }
});

// GET /api/performances/player/:playerId/stats
// Career values use manual profile overrides when set; otherwise aggregate match records.
router.get('/player/:playerId/stats', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        COALESCE(p.career_matches_played, a.matches_played)::INTEGER AS matches_played,
        COALESCE(p.career_total_runs, a.total_runs)::INTEGER AS total_runs,
        COALESCE(p.career_total_balls_faced, a.total_balls_faced)::INTEGER AS total_balls_faced,
        COALESCE(p.career_total_fours, a.total_fours)::INTEGER AS total_fours,
        COALESCE(p.career_total_sixes, a.total_sixes)::INTEGER AS total_sixes,
        COALESCE(p.career_total_wickets, a.total_wickets)::INTEGER AS total_wickets,
        COALESCE(p.career_total_runs_conceded, a.total_runs_conceded)::INTEGER AS total_runs_conceded,
        COALESCE(p.career_total_catches, a.total_catches)::INTEGER AS total_catches,
        COALESCE(p.career_total_run_outs, a.total_run_outs)::INTEGER AS total_run_outs,
        COALESCE(p.career_total_stumpings, a.total_stumpings)::INTEGER AS total_stumpings,
        COALESCE(p.career_strike_rate, a.strike_rate)::NUMERIC AS strike_rate
       FROM players p
       CROSS JOIN LATERAL (
         SELECT
           COUNT(*)::INTEGER AS matches_played,
           COALESCE(SUM(runs_scored), 0)::INTEGER AS total_runs,
           COALESCE(SUM(balls_faced), 0)::INTEGER AS total_balls_faced,
           COALESCE(SUM(fours), 0)::INTEGER AS total_fours,
           COALESCE(SUM(sixes), 0)::INTEGER AS total_sixes,
           COALESCE(SUM(wickets_taken), 0)::INTEGER AS total_wickets,
           COALESCE(SUM(runs_conceded), 0)::INTEGER AS total_runs_conceded,
           COALESCE(SUM(catches), 0)::INTEGER AS total_catches,
           COALESCE(SUM(run_outs), 0)::INTEGER AS total_run_outs,
           COALESCE(SUM(stumpings), 0)::INTEGER AS total_stumpings,
           CASE WHEN COALESCE(SUM(balls_faced),0)>0
             THEN ROUND(SUM(runs_scored)::NUMERIC*100/SUM(balls_faced),2) ELSE 0 END AS strike_rate
         FROM manual_performances WHERE player_id = p.id
       ) a
       WHERE p.id = $1`,
      [req.params.playerId]
    );
    if (!result.rowCount) return res.status(404).json({error:'Player not found'});
    return res.json({success:true,stats:result.rows[0]});
  } catch (error) {
    console.error('Get career stats error:', error);
    return res.status(500).json({error:'Failed to calculate career statistics'});
  }
});

// PATCH /api/performances/:id
router.patch('/:id', async (req, res) => {
  const allowedFields = [
    'runs_scored',
    'balls_faced',
    'fours',
    'sixes',
    'wickets_taken',
    'overs_bowled',
    'runs_conceded',
    'catches',
    'run_outs',
    'stumpings',
    'notes'
  ];

  const updates = {};

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({
      error: 'No valid fields provided for update'
    });
  }

  const validationError = validatePerformance(updates);

  if (validationError) {
    return res.status(400).json({
      error: validationError
    });
  }

  try {
    const fields = Object.keys(updates);
    const values = fields.map(field => updates[field]);

    const setClause = fields
      .map((field, index) => `${field} = $${index + 1}`)
      .join(', ');

    values.push(req.params.id);

    const result = await pool.query(
      `UPDATE public.manual_performances
       SET ${setClause}
       WHERE id = $${values.length}
       RETURNING *`,
      values
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Performance not found'
      });
    }

    return res.json({
      success: true,
      message: 'Performance updated successfully',
      performance: result.rows[0]
    });

  } catch (error) {
    console.error('Update performance error:', error);

    return res.status(500).json({
      error: 'Failed to update performance',
      detail: error.message,
      code: error.code
    });
  }
});

// DELETE /api/performances/:id
router.delete('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM public.manual_performances
       WHERE id = $1
       RETURNING id`,
      [req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Performance not found'
      });
    }

    return res.json({
      success: true,
      message: 'Performance deleted successfully'
    });

  } catch (error) {
    console.error('Delete performance error:', error);

    return res.status(500).json({
      error: 'Failed to delete performance',
      detail: error.message,
      code: error.code
    });
  }
});

export default router;
