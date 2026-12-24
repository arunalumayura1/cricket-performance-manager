import express from 'express';
import { pool } from '../config/db.js';

const router = express.Router();
const SOURCE_BASE = (process.env.SCORE_BUG_API_BASE_URL || 'https://cricket-score-bug-cxh59h21.v0.build').replace(/\/+$/, '');
const SOURCE = 'cricket-score-bug';
const POLL_MS = Math.max(5000, Number(process.env.SCORE_BUG_POLL_INTERVAL_MS || 5000));
let workerTimer = null;
let syncInFlight = false;
let lastSync = { status: 'not_started', checkedAt: null, matchId: null, error: null, imported: null };

function sourceHeaders() {
  const username = process.env.SCORE_BUG_API_USERNAME;
  const password = process.env.SCORE_BUG_API_PASSWORD;
  if (!username || !password) throw new Error('Score Bug API credentials are not configured');
  return {
    Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
    Accept: 'application/json'
  };
}

async function fetchSourceLive() {
  const response = await fetch(`${SOURCE_BASE}/api/live`, {
    headers: sourceHeaders(),
    signal: AbortSignal.timeout(15000),
    cache: 'no-store'
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Score Bug API returned HTTP ${response.status}`);
  const data = await response.json();
  if (!data || typeof data.matchId !== 'string' || !Array.isArray(data.players) || !Array.isArray(data.innings)) {
    throw new Error('Score Bug API returned an unexpected live-feed structure');
  }
  return data;
}

const clean = value => typeof value === 'string' ? value.trim() : '';
const roleMap = role => ({
  batter: 'BATTER',
  bowler: 'BOWLER',
  'all-rounder': 'ALL_ROUNDER',
  'wk-batter': 'WICKET_KEEPER'
}[role] || 'ALL_ROUNDER');

function performanceRows(feed) {
  const byName = new Map();
  const key = (team, name) => `${clean(team).toLowerCase()}|${clean(name).toLowerCase()}`;
  const get = (team, name) => {
    const k = key(team, name);
    if (!byName.has(k)) byName.set(k, {
      team, name, runs_scored: 0, balls_faced: 0, fours: 0, sixes: 0,
      wickets_taken: 0, bowl_balls: 0, runs_conceded: 0,
      catches: 0, run_outs: 0, stumpings: 0
    });
    return byName.get(k);
  };

  for (const innings of feed.innings) {
    for (const batter of innings.batters || []) {
      const row = get(innings.batting, batter.name);
      row.runs_scored += Number(batter.runs || 0);
      row.balls_faced += Number(batter.balls || 0);
      row.fours += Number(batter.fours || 0);
      row.sixes += Number(batter.sixes || 0);
    }
    for (const bowler of innings.bowlers || []) {
      const row = get(innings.bowling, bowler.name);
      row.bowl_balls += Number(bowler.balls || 0);
      row.runs_conceded += Number(bowler.runs || 0);
      row.wickets_taken += Number(bowler.wickets || 0);
    }
    for (const delivery of innings.deliveries || []) {
      if (!delivery.fielder) continue;
      const row = get(innings.bowling, delivery.fielder);
      const dismissal = String(delivery.dismissal || '').toLowerCase();
      if (dismissal.includes('catch')) row.catches += 1;
      if (dismissal.includes('run out')) row.run_outs += 1;
      if (dismissal.includes('stump')) row.stumpings += 1;
    }
  }

  // Some feed versions expose the committed player performance ledger too.
  for (const record of feed.records || []) {
    const p = record.performance || {};
    const row = get(p.team || record.teamId, p.name || record.playerName);
    row.runs_scored = Math.max(row.runs_scored, Number(p.batRuns || 0));
    row.balls_faced = Math.max(row.balls_faced, Number(p.batBalls || 0));
    row.fours = Math.max(row.fours, Number(p.fours || 0));
    row.sixes = Math.max(row.sixes, Number(p.sixes || 0));
    row.wickets_taken = Math.max(row.wickets_taken, Number(p.bowlWickets || 0));
    row.runs_conceded = Math.max(row.runs_conceded, Number(p.bowlRuns || 0));
    row.bowl_balls = Math.max(row.bowl_balls, Number(p.bowlBalls || 0));
  }
  return [...byName.values()];
}

async function importFeed(feed) {
  const client = await pool.connect();
  const imported = { match: false, teams: 0, players: 0, performances: 0 };
  try {
    await client.query('BEGIN');

    const sourceMatchId = feed.matchId;
    const title = clean(feed.name) || `${feed.home || 'Home'} v ${feed.away || 'Away'}`;
    const maxOvers = Number(feed.maxOvers || 20);
    const format = maxOvers <= 10 ? 'T10' : maxOvers <= 20 ? 'T20' : maxOvers <= 50 ? 'ODI' : 'CUSTOM';
    const status = feed.status === 'finished' ? 'COMPLETED' : 'IN_PROGRESS';

    const matchResult = await client.query(
      `INSERT INTO matches (match_code, title, match_format, overs_per_innings, status, external_source, external_id, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
       ON CONFLICT (external_source, external_id)
       DO UPDATE SET title=EXCLUDED.title, match_format=EXCLUDED.match_format,
         overs_per_innings=EXCLUDED.overs_per_innings, status=EXCLUDED.status, updated_at=NOW()
       RETURNING id`,
      [sourceMatchId, title, format, maxOvers, status, SOURCE, sourceMatchId]
    );
    const matchId = matchResult.rows[0].id;
    imported.match = true;

    const teams = Array.isArray(feed.teams) ? feed.teams : [];
    const teamByCode = new Map();
    for (const team of teams) {
      const shortName = clean(team.shortName || team.short_name);
      if (!shortName) continue;
      const teamResult = await client.query(
        `INSERT INTO teams (name, short_name, is_active, external_source, external_id)
         VALUES ($1,$2,TRUE,$3,$4)
         ON CONFLICT (external_source, external_id)
         DO UPDATE SET name=EXCLUDED.name, short_name=EXCLUDED.short_name, is_active=TRUE
         RETURNING id`,
        [clean(team.name) || shortName, shortName, SOURCE, clean(team.id) || shortName]
      );
      teamByCode.set(shortName, teamResult.rows[0].id);
      imported.teams++;
    }

    const teamCodes = [clean(feed.home), clean(feed.away)];
    for (let i = 0; i < teamCodes.length; i++) {
      const teamId = teamByCode.get(teamCodes[i]);
      if (!teamId) continue;
      await client.query(
        `INSERT INTO match_teams (match_id, team_id, innings_order) VALUES ($1,$2,$3)
         ON CONFLICT (match_id, team_id) DO NOTHING`,
        [matchId, teamId, i + 1]
      );
    }

    const playerByName = new Map();
    for (const team of teams) {
      const shortName = clean(team.shortName || team.short_name);
      const teamId = teamByCode.get(shortName);
      for (const rosterPlayer of team.players || []) {
        const name = clean(rosterPlayer.name || rosterPlayer.full_name);
        if (!name) continue;
        const externalId = clean(rosterPlayer.id) || `${shortName}:${name.toLowerCase()}`;
        const playerResult = await client.query(
          `INSERT INTO players (player_code, full_name, primary_role, batting_style, bowling_style,
             profile_image_url, is_active, external_source, external_id)
           VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8)
           ON CONFLICT (external_source, external_id)
           DO UPDATE SET full_name=EXCLUDED.full_name,
             primary_role=EXCLUDED.primary_role,
             batting_style=COALESCE(EXCLUDED.batting_style, players.batting_style),
             bowling_style=COALESCE(EXCLUDED.bowling_style, players.bowling_style),
             profile_image_url=COALESCE(EXCLUDED.profile_image_url, players.profile_image_url),
             is_active=TRUE, updated_at=NOW()
           RETURNING id`,
          [null, name, roleMap(rosterPlayer.role),
            rosterPlayer.battingStyle || null, rosterPlayer.bowlingStyle || null,
            rosterPlayer.imageUrl || null, SOURCE, externalId]
        );
        const playerId = playerResult.rows[0].id;
        playerByName.set(`${shortName.toLowerCase()}|${name.toLowerCase()}`, playerId);
        imported.players++;
        if (teamId) {
          await client.query(
            `INSERT INTO team_members (team_id, player_id) VALUES ($1,$2)
             ON CONFLICT (team_id, player_id) WHERE left_at IS NULL DO NOTHING`,
            [teamId, playerId]
          );
        }
      }
    }

    // Ensure any player who appears in the match feed is represented even if
    // their profile was not present in the source team's saved squad.
    const participants = new Map();
    for (const p of feed.players || []) {
      const teamCode = clean(p.team);
      const name = clean(p.name);
      if (name) participants.set(`${teamCode.toLowerCase()}|${name.toLowerCase()}`, { ...p, teamCode, name });
    }
    for (const p of participants.values()) {
      const k = `${p.teamCode.toLowerCase()}|${p.name.toLowerCase()}`;
      if (!playerByName.has(k)) {
        const externalId = clean(p.playerId) || `${p.teamCode}:${p.name.toLowerCase()}`;
        const profile = p.profile || {};
        const result = await client.query(
          `INSERT INTO players (player_code, full_name, primary_role, batting_style, bowling_style,
             profile_image_url, is_active, external_source, external_id)
           VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8)
           ON CONFLICT (external_source, external_id)
           DO UPDATE SET full_name=EXCLUDED.full_name, is_active=TRUE, updated_at=NOW()
           RETURNING id`,
          [null, p.name, roleMap(profile.role), profile.battingStyle || null,
           profile.bowlingStyle || null, profile.imageUrl || null, SOURCE, externalId]
        );
        playerByName.set(k, result.rows[0].id);
        imported.players++;
      }
      const playerId = playerByName.get(k);
      const teamId = teamByCode.get(p.teamCode);
      if (teamId) {
        await client.query(
          `INSERT INTO match_squads (match_id, team_id, player_id, is_playing_xi)
           VALUES ($1,$2,$3,TRUE) ON CONFLICT (match_id, player_id) DO UPDATE SET team_id=EXCLUDED.team_id`,
          [matchId, teamId, playerId]
        );
      }
    }

    for (const perf of performanceRows(feed)) {
      const teamId = teamByCode.get(clean(perf.team));
      const playerId = playerByName.get(`${clean(perf.team).toLowerCase()}|${clean(perf.name).toLowerCase()}`);
      if (!playerId) continue;
      const oversBowled = Number((perf.bowl_balls / 6).toFixed(2));
      await client.query(
        `INSERT INTO manual_performances
          (match_id, player_id, team_id, runs_scored, balls_faced, fours, sixes,
           wickets_taken, overs_bowled, runs_conceded, catches, run_outs, stumpings,
           entered_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'cricket-score-bug')
         ON CONFLICT (match_id, player_id)
         DO UPDATE SET team_id=EXCLUDED.team_id, runs_scored=EXCLUDED.runs_scored,
           balls_faced=EXCLUDED.balls_faced, fours=EXCLUDED.fours, sixes=EXCLUDED.sixes,
           wickets_taken=EXCLUDED.wickets_taken, overs_bowled=EXCLUDED.overs_bowled,
           runs_conceded=EXCLUDED.runs_conceded, catches=EXCLUDED.catches,
           run_outs=EXCLUDED.run_outs, stumpings=EXCLUDED.stumpings,
           entered_by='cricket-score-bug'
         WHERE manual_performances.entered_by='cricket-score-bug'`,
        [matchId, playerId, teamId || null, perf.runs_scored, perf.balls_faced, perf.fours,
         perf.sixes, perf.wickets_taken, oversBowled, perf.runs_conceded,
         perf.catches, perf.run_outs, perf.stumpings]
      );
      imported.performances++;
    }

    await client.query(
      `INSERT INTO integration_events (source, external_event_id, event_type, payload, processing_status, processed_at)
       VALUES ($1,$2,'match_snapshot',$3::jsonb,'PROCESSED',NOW())
       ON CONFLICT (source, external_event_id)
       DO UPDATE SET payload=EXCLUDED.payload, processing_status='PROCESSED', processed_at=NOW()`,
      [SOURCE, `${sourceMatchId}:${feed.updatedAt || 'snapshot'}`, JSON.stringify({
        matchId: sourceMatchId, status: feed.status, updatedAt: feed.updatedAt,
        players: imported.players, performances: imported.performances
      })]
    );

    await client.query('COMMIT');
    return imported;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function syncOnce() {
  if (syncInFlight) return { skipped: true, reason: 'sync_in_progress' };
  syncInFlight = true;
  try {
    const feed = await fetchSourceLive();
    if (!feed) {
      lastSync = { status: 'no_match', checkedAt: new Date().toISOString(), matchId: null, error: null, imported: null };
      return lastSync;
    }
    const imported = await importFeed(feed);
    lastSync = { status: 'ok', checkedAt: new Date().toISOString(), matchId: feed.matchId, error: null, imported };
    return lastSync;
  } catch (error) {
    lastSync = { ...lastSync, status: 'error', checkedAt: new Date().toISOString(), error: error.message };
    throw error;
  } finally {
    syncInFlight = false;
  }
}

export function startLiveSyncWorker() {
  if (workerTimer || process.env.SCORE_BUG_AUTO_SYNC === 'false') return;
  if (!process.env.SCORE_BUG_API_USERNAME || !process.env.SCORE_BUG_API_PASSWORD) {
    console.warn('Score Bug auto-sync is disabled: configure SCORE_BUG_API_USERNAME and SCORE_BUG_API_PASSWORD.');
    return;
  }
  const run = () => syncOnce().catch(error => console.error('Score Bug sync failed:', error.message));
  run();
  workerTimer = setInterval(run, POLL_MS);
  workerTimer.unref?.();
  console.log(`Cricket Score Bug auto-sync enabled (poll interval: ${POLL_MS}ms).`);
}

router.get('/source', async (_req, res) => {
  try {
    const match = await fetchSourceLive();
    return res.json({ success: true, source: SOURCE, match });
  } catch (error) {
    return res.status(502).json({ success: false, error: error.message });
  }
});

router.get('/status', (_req, res) => {
  res.json({
    success: true,
    enabled: process.env.SCORE_BUG_AUTO_SYNC !== 'false',
    configured: Boolean(process.env.SCORE_BUG_API_USERNAME && process.env.SCORE_BUG_API_PASSWORD),
    pollIntervalMs: POLL_MS,
    syncing: syncInFlight,
    lastSync
  });
});

router.post('/sync', async (_req, res) => {
  try {
    const result = await syncOnce();
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(502).json({ success: false, error: error.message, lastSync });
  }
});

export default router;
