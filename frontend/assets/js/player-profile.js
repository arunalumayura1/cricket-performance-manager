
const API_BASE = window.APP_CONFIG.API_BASE_URL.replace(/\/$/, '');

const params = new URLSearchParams(window.location.search);
const playerId = params.get('id');

const $ = id => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[char]);
}

function number(value) {
  return Number(value || 0);
}

function setText(id, value) {
  $(id).textContent = value ?? '—';
}

async function fetchJSON(url) {
  const response = await fetch(url);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'API request failed');
  }

  return data;
}

async function loadPlayerProfile() {
  if (!playerId) {
    throw new Error('Player ID is missing. Open the profile from the Players page.');
  }

  // Load player information using the existing players list endpoint.
  const playersData = await fetchJSON(`${API_BASE}/players`);
  const players = Array.isArray(playersData)
    ? playersData
    : (playersData.players || []);

  const player = players.find(item => String(item.id) === playerId);

  if (!player) {
    throw new Error('Player not found.');
  }

  renderPlayer(player);

  // Load career statistics and all saved match performances.
  const [statsData, historyData] = await Promise.all([
    fetchJSON(`${API_BASE}/performances/player/${encodeURIComponent(playerId)}/stats`),
    fetchJSON(`${API_BASE}/performances/player/${encodeURIComponent(playerId)}`)
  ]);

  const stats = statsData.stats || statsData;
  const history = Array.isArray(historyData)
    ? historyData
    : (historyData.performances || []);

  renderStats(stats);
  renderHistory(history);
}

function renderPlayer(player) {
  setText('playerName', player.full_name);
  setText('playerCode', `Player Code: ${player.player_code || '—'}`);
  setText('playerRole', `Role: ${(player.primary_role || '—').replaceAll('_', ' ')}`);
  setText('playerBatting', `Batting: ${(player.batting_style || '—').replaceAll('_', ' ')}`);
  setText('playerBowling', `Bowling: ${player.bowling_style || '—'}`);
  setText('playerStatus', `Status: ${player.is_active ? 'Active' : 'Inactive'}`);

  const photo = $('playerPhoto');

  if (player.profile_image_url) {
    photo.src = player.profile_image_url;
  } else {
    photo.src = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">
        <rect width="100%" height="100%" fill="#172b43"/>
        <text x="50%" y="55%" text-anchor="middle"
          font-size="48" fill="#72aaff" font-family="Arial">♟</text>
      </svg>
    `);
  }

  photo.onerror = () => {
    photo.removeAttribute('src');
    photo.style.background = '#172b43';
  };
}

function renderStats(stats) {
  const fields = {
    matchesPlayed: 'matches_played',
    totalRuns: 'total_runs',
    totalBalls: 'total_balls_faced',
    strikeRate: 'strike_rate',
    totalFours: 'total_fours',
    totalSixes: 'total_sixes',
    totalWickets: 'total_wickets',
    runsConceded: 'total_runs_conceded',
    totalCatches: 'total_catches',
    totalRunOuts: 'total_run_outs',
    totalStumpings: 'total_stumpings'
  };

  Object.entries(fields).forEach(([elementId, field]) => {
    const value = stats[field];
    $(elementId).textContent =
      value === null || value === undefined ? '0' : value;
  });
}

function renderHistory(records) {
  const body = $('historyBody');

  if (!records.length) {
    body.innerHTML = `
      <tr>
        <td colspan="13" class="message">
          No performance records found for this player yet.
        </td>
      </tr>
    `;
    return;
  }

  body.innerHTML = records.map(record => `
    <tr>
      <td>${escapeHTML(record.match_title || 'Match')}</td>
      <td>${escapeHTML(record.team_name || '—')}</td>
      <td>${number(record.runs_scored)}</td>
      <td>${number(record.balls_faced)}</td>
      <td>${number(record.fours)}</td>
      <td>${number(record.sixes)}</td>
      <td>${number(record.wickets_taken)}</td>
      <td>${number(record.overs_bowled).toFixed(1)}</td>
      <td>${number(record.runs_conceded)}</td>
      <td>${number(record.catches)}</td>
      <td>${number(record.run_outs)}</td>
      <td>${number(record.stumpings)}</td>
      <td>${escapeHTML(record.notes || '—')}</td>
    </tr>
  `).join('');
}

async function init() {
  try {
    await loadPlayerProfile();
  } catch (error) {
    $('playerName').textContent = 'Unable to load player';
    $('historyBody').innerHTML = `
      <tr>
        <td colspan="13" class="message">
          ${escapeHTML(error.message)}
        </td>
      </tr>
    `;
    $('pageStatus').textContent = error.message;
    $('pageStatus').style.color = '#ff8585';
  }
}

init();
