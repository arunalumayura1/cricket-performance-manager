
import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

// GET /api/teams
// Get all teams with their assigned players
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        t.id,
        t.name,
        t.short_name,
        t.description,
        t.is_active,
        COUNT(p.id)::int AS player_count,
        COALESCE(
          json_agg(
            json_build_object(
              'id', p.id,
              'full_name', p.full_name,
              'player_code', p.player_code,
              'primary_role', p.primary_role,
              'batting_style', p.batting_style
            )
          ) FILTER (WHERE p.id IS NOT NULL),
          '[]'::json
        ) AS players
      FROM teams t
      LEFT JOIN team_members tm ON tm.team_id = t.id
      LEFT JOIN players p
        ON p.id = tm.player_id
        AND p.is_active = TRUE
      GROUP BY t.id
      ORDER BY t.created_at ASC
    `);

    res.json({
      success: true,
      count: result.rowCount,
      teams: result.rows
    });

  } catch (error) {
    console.error('Get teams error:', error.message);
    res.status(500).json({ error: 'Failed to retrieve teams' });
  }
});

// POST /api/teams/:teamId/players
// Assign a player to a team
router.post('/:teamId/players', async (req, res) => {
  try {
    const { teamId } = req.params;
    const { player_id } = req.body;

    if (!player_id) {
      return res.status(400).json({
        error: 'Player ID is required'
      });
    }

    const team = await pool.query(
      'SELECT id FROM teams WHERE id = $1 AND is_active = TRUE',
      [teamId]
    );

    if (!team.rowCount) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const player = await pool.query(
      'SELECT id FROM players WHERE id = $1 AND is_active = TRUE',
      [player_id]
    );

    if (!player.rowCount) {
      return res.status(404).json({ error: 'Active player not found' });
    }

    const result = await pool.query(
      `INSERT INTO team_members (team_id, player_id)
       VALUES ($1, $2)
       RETURNING *`,
      [teamId, player_id]
    );

    res.status(201).json({
      success: true,
      message: 'Player assigned successfully',
      membership: result.rows[0]
    });

  } catch (error) {
    console.error('Assign player error:', error.message);

    if (error.code === '23505') {
      return res.status(409).json({
        error: 'This player is already assigned to a team'
      });
    }

    if (error.code === '23503') {
      return res.status(400).json({
        error: 'Invalid team or player ID'
      });
    }

    res.status(500).json({ error: 'Failed to assign player' });
  }
});

// GET /api/teams/smart-generator/players
// Get active players with their overall career performance
router.get('/smart-generator/players', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.id,
        p.full_name,
        p.player_code,
        p.primary_role,
        p.batting_style,
        p.bowling_style,

        COUNT(mp.id)::INTEGER AS matches_played,

        COALESCE(SUM(mp.runs_scored), 0)::INTEGER AS total_runs,
        COALESCE(SUM(mp.balls_faced), 0)::INTEGER AS total_balls_faced,
        COALESCE(SUM(mp.fours), 0)::INTEGER AS total_fours,
        COALESCE(SUM(mp.sixes), 0)::INTEGER AS total_sixes,

        COALESCE(SUM(mp.wickets_taken), 0)::INTEGER AS total_wickets,
        COALESCE(SUM(mp.runs_conceded), 0)::INTEGER AS total_runs_conceded,
        COALESCE(SUM(mp.overs_bowled), 0)::NUMERIC AS total_overs_bowled,

        COALESCE(SUM(mp.catches), 0)::INTEGER AS total_catches,
        COALESCE(SUM(mp.run_outs), 0)::INTEGER AS total_run_outs,
        COALESCE(SUM(mp.stumpings), 0)::INTEGER AS total_stumpings,

        CASE
          WHEN COALESCE(SUM(mp.balls_faced), 0) > 0
          THEN ROUND(
            SUM(mp.runs_scored)::NUMERIC * 100 /
            SUM(mp.balls_faced), 2
          )
          ELSE 0
        END AS strike_rate,

        CASE
          WHEN COALESCE(SUM(mp.overs_bowled), 0) > 0
          THEN ROUND(
            SUM(mp.runs_conceded)::NUMERIC /
            SUM(mp.overs_bowled), 2
          )
          ELSE 0
        END AS bowling_economy

      FROM public.players p

      LEFT JOIN public.manual_performances mp
        ON mp.player_id = p.id

      WHERE p.is_active = TRUE

      GROUP BY
        p.id,
        p.full_name,
        p.player_code,
        p.primary_role,
        p.batting_style,
        p.bowling_style

      ORDER BY p.full_name ASC
    `);

    res.json({
      success: true,
      count: result.rowCount,
      players: result.rows
    });

  } catch (error) {
    console.error('Smart generator players error:', error.message);

    res.status(500).json({
      error: 'Failed to retrieve player performance data'
    });
  }
});


// DELETE /api/teams/:teamId/players/:playerId
// Remove a player from a team
router.delete('/:teamId/players/:playerId', async (req, res) => {
  try {
    const { teamId, playerId } = req.params;

    const result = await pool.query(
      `DELETE FROM team_members
       WHERE team_id = $1 AND player_id = $2
       RETURNING *`,
      [teamId, playerId]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Player assignment not found'
      });
    }

    res.json({
      success: true,
      message: 'Player removed from team successfully'
    });

  } catch (error) {
    console.error('Remove player error:', error.message);
    res.status(500).json({
      error: 'Failed to remove player from team'
    });
  }
});

export default router;
