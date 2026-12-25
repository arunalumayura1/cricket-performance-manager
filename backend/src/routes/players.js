 
import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

const allowedRoles = [
  'BATTER',
  'BOWLER',
  'ALL_ROUNDER',
  'WICKET_KEEPER'
];

// GET /api/players
router.get('/', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();

    const result = await pool.query(
      `SELECT *
       FROM players
       WHERE full_name ILIKE $1
       ORDER BY created_at DESC`,
      [`%${search}%`]
    );

    return res.json({
      success: true,
      count: result.rowCount,
      players: result.rows
    });

  } catch (error) {
    console.error('Get players error:', error.message);

    return res.status(500).json({
      error: 'Failed to retrieve players'
    });
  }
});


// POST /api/players
router.post('/', async (req, res) => {
  try {
    const {
      player_code,
      full_name,
      date_of_birth,
      batting_style,
      bowling_style,
      primary_role,
      profile_image_url,
      notes
    } = req.body;

    if (!full_name || !String(full_name).trim()) {
      return res.status(400).json({
        error: 'Player name is required'
      });
    }

    const role = primary_role || 'ALL_ROUNDER';

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        error: 'Invalid player role'
      });
    }

    const result = await pool.query(
      `INSERT INTO players (
        player_code,
        full_name,
        date_of_birth,
        batting_style,
        bowling_style,
        primary_role,
        profile_image_url,
        notes
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING *`,
      [
        player_code || null,
        String(full_name).trim(),
        date_of_birth || null,
        batting_style || null,
        bowling_style || null,
        role,
        profile_image_url || null,
        notes || null
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Player created successfully',
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Create player error:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Player code already exists'
      });
    }

    return res.status(500).json({
      error: 'Failed to create player'
    });
  }
});


// GET /api/players/:id
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM players WHERE id = $1',
      [req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Player not found'
      });
    }

    return res.json({
      success: true,
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Get player error:', error.message);

    return res.status(500).json({
      error: 'Failed to retrieve player'
    });
  }
});


// PATCH /api/players/:id — update only fields supplied by the editor.
router.patch('/:id', async (req, res) => {
  try {
    const allowed = ['player_code','full_name','date_of_birth','batting_style','bowling_style','primary_role','profile_image_url','notes','is_active','country','batting_hand','bowling_arm','bowling_type','bowling_action','jersey_number','career_matches_played','career_total_runs','career_total_balls_faced','career_strike_rate','career_total_fours','career_total_sixes','career_total_wickets','career_total_runs_conceded','career_total_catches','career_total_run_outs','career_total_stumpings'];
    const updates = [], values = [];
    for (const key of allowed) {
      if (!Object.prototype.hasOwnProperty.call(req.body, key)) continue;
      let value = req.body[key] === '' ? null : req.body[key];
      if (key === 'full_name' && !String(value ?? '').trim()) return res.status(400).json({error:'Player name cannot be empty'});
      if (key === 'primary_role' && value && !allowedRoles.includes(value)) return res.status(400).json({error:'Invalid player role'});
      if (key === 'is_active' && typeof value !== 'boolean') return res.status(400).json({error:'is_active must be true or false'});
      if (key === 'full_name') value = String(value).trim();
      if (key.startsWith('career_') && value !== null) {
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric < 0) return res.status(400).json({error:key+' must be a non-negative number'});
        if (key !== 'career_strike_rate' && !Number.isInteger(numeric)) return res.status(400).json({error:key+' must be a whole number'});
        value = numeric;
      }
      values.push(value); updates.push(key + ' = $' + values.length);
    }
    if (!updates.length) return res.status(400).json({error:'No editable fields supplied'});
    updates.push('updated_at = NOW()'); values.push(req.params.id);
    const result = await pool.query('UPDATE players SET '+updates.join(', ')+' WHERE id = $'+values.length+' RETURNING *', values);
    if (!result.rowCount) return res.status(404).json({error:'Player not found'});
    return res.json({success:true,message:'Player updated successfully',player:result.rows[0]});
  } catch (error) {
    console.error('Update player error:', error);
    if (error.code === '23505') return res.status(409).json({error:'Player code already exists'});
    if (error.code === '22P02' || error.code === '22007') return res.status(400).json({error:'One or more fields have an invalid value'});
    return res.status(500).json({error:'Failed to update player'});
  }
});


// DELETE /api/players/:id/permanent
// Permanently removes the player and all database records that depend on them.
// WARNING: deliveries involving this player and their dependent scoring details are deleted.
// This operation is atomic: any failure rolls back all deletions.
router.delete('/:id/permanent', async (req, res) => {
  let client;

  try {
    const playerId = req.params.id;
    client = await pool.connect();
    await client.query('BEGIN');

    const playerResult = await client.query(
      `SELECT id, full_name FROM players WHERE id = $1 FOR UPDATE`,
      [playerId]
    );

    if (!playerResult.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, error: 'Player not found' });
    }

    // Deleting a delivery also removes its extras and attached wicket rows.
    const deliveryResult = await client.query(
      `DELETE FROM deliveries
       WHERE striker_id = $1 OR non_striker_id = $1 OR bowler_id = $1`,
      [playerId]
    );

    // Remove wicket events on remaining deliveries where this player is involved.
    const wicketResult = await client.query(
      `DELETE FROM wickets WHERE player_out_id = $1 OR fielder_id = $1`,
      [playerId]
    );

    const squadResult = await client.query(
      'DELETE FROM match_squads WHERE player_id = $1',
      [playerId]
    );
    const performanceResult = await client.query(
      'DELETE FROM manual_performances WHERE player_id = $1',
      [playerId]
    );
    const membershipResult = await client.query(
      'DELETE FROM team_members WHERE player_id = $1',
      [playerId]
    );

    const deleteResult = await client.query(
      'DELETE FROM players WHERE id = $1 RETURNING id, full_name',
      [playerId]
    );

    if (!deleteResult.rowCount) throw new Error('Player deletion did not complete');

    await client.query('COMMIT');
    return res.json({
      success: true,
      message: 'Player permanently deleted. Linked match records involving this player were also removed.',
      player: deleteResult.rows[0],
      removedRecords: {
        deliveries: deliveryResult.rowCount,
        wicketEvents: wicketResult.rowCount,
        matchSquads: squadResult.rowCount,
        manualPerformances: performanceResult.rowCount,
        teamMemberships: membershipResult.rowCount
      }
    });
  } catch (error) {
    if (client) {
      try { await client.query('ROLLBACK'); }
      catch (rollbackError) { console.error('Player delete rollback error:', rollbackError); }
    }

    console.error('Permanent player delete error:', error);
    if (error.code === '23503' || error.code === '23001') {
      return res.status(409).json({
        success: false,
        error: 'The player is still referenced by another database record not covered by the permanent-delete cleanup.',
        diagnostic: {
          code: error.code,
          constraint: error.constraint || null,
          detail: error.detail || null
        }
      });
    }
    return res.status(500).json({ success: false, error: 'Failed to permanently delete player' });
  } finally {
    if (client) client.release();
  }
});


// DELETE /api/players/:id
// Deactivate player without deleting historical records.
router.delete('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE players
       SET is_active = FALSE,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, full_name, is_active`,
      [req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Player not found'
      });
    }

    return res.json({
      success: true,
      message: 'Player deactivated successfully',
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Deactivate player error:', error);

    return res.status(500).json({
      error: 'Failed to deactivate player'
    });
  }
});

export default router;
