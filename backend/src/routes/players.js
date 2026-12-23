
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

    res.json({
      success: true,
      count: result.rowCount,
      players: result.rows
    });

  } catch (error) {
    console.error('Get players error:', error.message);
    res.status(500).json({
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

    res.status(201).json({
      success: true,
      message: 'Player created successfully',
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Create player error:', error.message);

    if (error.code === '23505') {
      return res.status(409).json({
        error: 'Player code already exists'
      });
    }

    res.status(500).json({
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

    res.json({
      success: true,
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Get player error:', error.message);

    res.status(500).json({
      error: 'Failed to retrieve player'
    });
  }
});


// PATCH /api/players/:id/photo
router.patch('/:id/photo', async (req, res) => {
  try {
    const { imageData } = req.body;

    if (typeof imageData !== 'string') {
      return res.status(400).json({
        error: 'Photo image data is required'
      });
    }

    const validImage =
      /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/i;

    if (!validImage.test(imageData)) {
      return res.status(400).json({
        error: 'Only JPG, PNG and WEBP images are allowed'
      });
    }

    const base64Content = imageData.split(',')[1];
    const estimatedSize = Math.floor(
      base64Content.length * 3 / 4
    );

    if (estimatedSize > 1024 * 1024) {
      return res.status(413).json({
        error: 'Photo must be smaller than 1 MB'
      });
    }

    const result = await pool.query(
      `UPDATE players
       SET profile_image_url = $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING id, full_name, profile_image_url`,
      [imageData, req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Player not found'
      });
    }

    res.json({
      success: true,
      message: 'Player photo updated successfully',
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Update player photo error:', error.message);

    res.status(500).json({
      error: 'Failed to update player photo'
    });
  }
});


// PATCH /api/players/:id
router.patch('/:id', async (req, res) => {
  try {
    const {
      player_code,
      full_name,
      date_of_birth,
      batting_style,
      bowling_style,
      primary_role,
      profile_image_url,
      notes,
      is_active
    } = req.body;

    if (primary_role && !allowedRoles.includes(primary_role)) {
      return res.status(400).json({
        error: 'Invalid player role'
      });
    }

    if (full_name !== undefined && !String(full_name).trim()) {
      return res.status(400).json({
        error: 'Player name cannot be empty'
      });
    }

    const result = await pool.query(
      `UPDATE players SET
        player_code = COALESCE($1, player_code),
        full_name = COALESCE($2, full_name),
        date_of_birth = $3,
        batting_style = $4,
        bowling_style = $5,
        primary_role = COALESCE($6, primary_role),
        profile_image_url = $7,
        notes = $8,
        is_active = COALESCE($9, is_active),
        updated_at = NOW()
       WHERE id = $10
       RETURNING *`,
      [
        player_code ?? null,
        full_name === undefined
          ? null
          : String(full_name).trim(),
        date_of_birth ?? null,
        batting_style ?? null,
        bowling_style ?? null,
        primary_role ?? null,
        profile_image_url ?? null,
        notes ?? null,
        typeof is_active === 'boolean' ? is_active : null,
        req.params.id
      ]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Player not found'
      });
    }

    res.json({
      success: true,
      message: 'Player updated successfully',
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Update player error:', error.message);

    res.status(500).json({
      error: 'Failed to update player'
    });
  }
});


// DELETE /api/players/:id/permanent
router.delete('/:id/permanent', async (req, res) => {
  try {
    const result = await pool.query(
      `DELETE FROM players
       WHERE id = $1
       RETURNING id, full_name`,
      [req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        error: 'Player not found'
      });
    }

    res.json({
      success: true,
      message: 'Player permanently deleted',
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Permanent player delete error:', error);

    return res.status(500).json({
      error: 'Failed to permanently delete player',
      diagnostic: {
        code: error.code || null,
        constraint: error.constraint || null,
        detail: error.detail || null
      }
    });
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

    res.json({
      success: true,
      message: 'Player deactivated successfully',
      player: result.rows[0]
    });

  } catch (error) {
    console.error('Deactivate player error:', error.message);

    res.status(500).json({
      error: 'Failed to deactivate player'
    });
  }
});

export default router;
