
import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

// GET /api/matches - Get all matches with their teams
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        m.id,
        m.match_code,
        m.title,
        m.match_format,
        m.scheduled_at,
        m.venue,
        m.overs_per_innings,
        m.status,
        m.created_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', t.id,
              'name', t.name,
              'short_name', t.short_name,
              'innings_order', mt.innings_order
            )
            ORDER BY mt.innings_order
          ) FILTER (WHERE t.id IS NOT NULL),
          '[]'::json
        ) AS teams
      FROM matches m
      LEFT JOIN match_teams mt ON mt.match_id = m.id
      LEFT JOIN teams t ON t.id = mt.team_id
      GROUP BY m.id
      ORDER BY m.scheduled_at DESC NULLS LAST, m.created_at DESC
    `);

    res.json({
      success: true,
      count: result.rowCount,
      matches: result.rows
    });

  } catch (error) {
    console.error('Get matches error:', error.message);

    res.status(500).json({
      error: 'Failed to retrieve matches'
    });
  }
});


// POST /api/matches - Create match with two teams
router.post('/', async (req, res) => {
  const {
    title,
    match_format,
    scheduled_at,
    venue,
    overs_per_innings,
    team_a_id,
    team_b_id
  } = req.body;

  // Validate match title
  if (!title || !String(title).trim()) {
    return res.status(400).json({
      error: 'Match title is required'
    });
  }

  // Validate team IDs
  if (!team_a_id || !team_b_id) {
    return res.status(400).json({
      error: 'Both team IDs are required'
    });
  }

  if (team_a_id === team_b_id) {
    return res.status(400).json({
      error: 'A match must have two different teams'
    });
  }

  // Validate match format
  const format = match_format || 'T20';

  const allowedFormats = [
    'T10',
    'T20',
    'ODI',
    'TEST',
    'CUSTOM'
  ];

  if (!allowedFormats.includes(format)) {
    return res.status(400).json({
      error: 'Invalid match format'
    });
  }

  // Validate overs
  const overs = Number(overs_per_innings ?? 20);

  if (!Number.isInteger(overs) || overs < 1 || overs > 100) {
    return res.status(400).json({
      error: 'Overs must be between 1 and 100'
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Check both teams
    const teamResult = await client.query(
      `SELECT id
       FROM teams
       WHERE id = ANY($1::uuid[])
       AND is_active = TRUE`,
      [[team_a_id, team_b_id]]
    );

    if (teamResult.rowCount !== 2) {
      await client.query('ROLLBACK');

      return res.status(404).json({
        error: 'One or both teams were not found or inactive'
      });
    }

    // Create match
    const matchResult = await client.query(
      `INSERT INTO matches (
        title,
        match_format,
        scheduled_at,
        venue,
        overs_per_innings,
        status
      )
      VALUES ($1, $2, $3, $4, $5, 'SCHEDULED')
      RETURNING *`,
      [
        String(title).trim(),
        format,
        scheduled_at || null,
        venue || null,
        overs
      ]
    );

    const match = matchResult.rows[0];

    // Assign both teams to the match
    await client.query(
      `INSERT INTO match_teams (
        match_id,
        team_id,
        innings_order
      )
      VALUES
        ($1, $2, 1),
        ($1, $3, 2)`,
      [
        match.id,
        team_a_id,
        team_b_id
      ]
    );

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Match created successfully',
      match
    });

  } catch (error) {
    await client.query('ROLLBACK');

    console.error('Create match error:', error.message);

    if (error.code === '23503') {
      return res.status(400).json({
        error: 'Invalid team ID'
      });
    }

    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Match team assignment conflict'
      });
    }

    res.status(500).json({
      error: 'Failed to create match'
    });

  } finally {
    client.release();
  }
});


// GET /api/matches/:id - Get one match with teams
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        m.id,
        m.match_code,
        m.title,
        m.match_format,
        m.scheduled_at,
        m.venue,
        m.overs_per_innings,
        m.status,
        m.created_at,
        m.updated_at,
        COALESCE(
          json_agg(
            json_build_object(
              'id', t.id,
              'name', t.name,
              'short_name', t.short_name,
              'innings_order', mt.innings_order
            )
            ORDER BY mt.innings_order
          ) FILTER (WHERE t.id IS NOT NULL),
          '[]'::json
        ) AS teams
      FROM matches m
      LEFT JOIN match_teams mt ON mt.match_id = m.id
      LEFT JOIN teams t ON t.id = mt.team_id
      WHERE m.id = $1
      GROUP BY m.id`,
      [req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Match not found'
      });
    }

    res.json({
      success: true,
      match: result.rows[0]
    });

  } catch (error) {
    console.error('Get match error:', error.message);

    res.status(500).json({
      error: 'Failed to retrieve match'
    });
  }
});



 // DELETE /api/matches/:id - Permanently delete a match
router.delete('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM matches
       WHERE id = $1
       RETURNING id, title`,
      [req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Match not found'
      });
    }

    res.json({
      success: true,
      message: 'Match deleted successfully',
      match: result.rows[0]
    });

  } catch (error) {
    console.error('Delete match error:', error.message);

    if (error.code === '23503') {
      return res.status(409).json({
        error: 'This match has linked records that prevent deletion. Related records must be handled first.'
      });
    }

    res.status(500).json({
      error: 'Failed to delete match'
    });
  }
});

export default router;
