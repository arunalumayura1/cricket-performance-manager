
const API_BASE = window.APP_CONFIG.API_BASE_URL;

const teamsGrid = document.getElementById('teamsGrid');
const teamStatus = document.getElementById('teamStatus');
const generateTeamsBtn = document.getElementById('generateTeamsBtn');
const generatedTeams = document.getElementById('generatedTeams');
const generatorStatus = document.getElementById('generatorStatus');

let teams = [];
let players = [];
let performancePlayers = [];
let generatedResult = null;

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[char]);
}

async function loadTeams() {
  try {
    const [teamResponse, playerResponse] = await Promise.all([
      fetch(`${API_BASE}/teams`),
      fetch(`${API_BASE}/players`)
    ]);

    if (!teamResponse.ok || !playerResponse.ok) {
      throw new Error('Could not retrieve data from API');
    }

    const teamData = await teamResponse.json();
    const playerData = await playerResponse.json();

    teams = teamData.teams || [];
    players = (playerData.players || []).filter(
      player => player.is_active
    );

    renderTeams();

  } catch (error) {
    console.error('Load teams error:', error);

    teamsGrid.innerHTML = `
      <p class="empty-team">
        Could not load teams. Check the API server.
      </p>
    `;
  }
}

function renderTeams() {
  teamsGrid.innerHTML = '';

  const assignedPlayerIds = teams.flatMap(team =>
    (team.players || []).map(player => player.id)
  );

  teams.forEach(team => {
    const teamPlayers = team.players || [];

    const availablePlayers = players.filter(player =>
      !assignedPlayerIds.includes(player.id)
    );

    const card = document.createElement('div');
    card.className = 'team-card';

    card.innerHTML = `
      <div class="team-header">
        <div>
          <span class="eyebrow">CRICKET SQUAD</span>
          <h2>${escapeHTML(team.name)}</h2>
        </div>
        <span class="team-count">
          ${teamPlayers.length} Players
        </span>
      </div>

      <div class="assign-controls">
        <select class="player-select">
          <option value="">Select a player</option>
          ${availablePlayers.map(player => `
            <option value="${escapeHTML(player.id)}">
              ${escapeHTML(player.full_name)}
            </option>
          `).join('')}
        </select>

        <button class="primary-btn assign-btn">
          + Assign
        </button>
      </div>

      <div class="team-player-list">
        ${
          teamPlayers.length
            ? teamPlayers.map(player => `
              <div class="team-player">
                <div>
                  <strong>${escapeHTML(player.full_name)}</strong>
                  <small>
                    ${escapeHTML(player.primary_role || 'Player')}
                  </small>
                </div>

                <button
                  class="remove-btn"
                  data-player-id="${escapeHTML(player.id)}"
                >
                  Remove
                </button>
              </div>
            `).join('')
            : '<div class="empty-team">No players assigned yet.</div>'
        }
      </div>
    `;

    const select = card.querySelector('.player-select');
    const assignButton = card.querySelector('.assign-btn');

    assignButton.addEventListener('click', () => {
      assignPlayer(team.id, select.value);
    });

    card.querySelectorAll('.remove-btn').forEach(button => {
      button.addEventListener('click', () => {
        removePlayer(team.id, button.dataset.playerId);
      });
    });

    teamsGrid.appendChild(card);
  });
}

async function assignPlayer(teamId, playerId) {
  if (!playerId) {
    showStatus('Please select a player.', true);
    return;
  }

  try {
    const response = await fetch(
      `${API_BASE}/teams/${teamId}/players`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ player_id: playerId })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Assignment failed');
    }

    showStatus('Player assigned successfully!');
    await loadTeams();

  } catch (error) {
    showStatus(error.message, true);
  }
}

async function removePlayer(teamId, playerId) {
  if (!confirm('Remove this player from the team?')) return;

  try {
    const response = await fetch(
      `${API_BASE}/teams/${teamId}/players/${playerId}`,
      { method: 'DELETE' }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Could not remove player');
    }

    showStatus('Player removed successfully!');
    await loadTeams();

  } catch (error) {
    showStatus(error.message, true);
  }
}

function showStatus(message, isError = false) {
  teamStatus.textContent = message;
  teamStatus.style.color = isError ? '#ff8585' : '#72e0bb';
}

// ------------------------------------
// SMART TEAM GENERATOR
// ------------------------------------

async function loadPerformancePlayers() {
  const response = await fetch(
    `${API_BASE}/teams/smart-generator/players`
  );

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || 'Could not load player performances');
  }

  performancePlayers = data.players || [];
}

function number(value) {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
}


function calculatePlayerStrength(player, maxValues) {
  const matches = number(player.matches_played);

  const runs = number(player.total_runs);
  const wickets = number(player.total_wickets);
  const catches = number(player.total_catches);
  const runOuts = number(player.total_run_outs);
  const stumpings = number(player.total_stumpings);

  const strikeRate = number(player.strike_rate);
  const economy = number(player.bowling_economy);

  const battingScore =
    (runs / maxValues.runs) * 65 +
    (Math.min(strikeRate, 200) / 200) * 35;

  const bowlingScore =
    (wickets / maxValues.wickets) * 75 +
    (economy > 0
      ? Math.max(0, (15 - Math.min(economy, 15)) / 15) * 25
      : 0);

  const fieldingScore =
    ((catches + runOuts + stumpings) /
      maxValues.fielding) * 100;

  const role = String(player.primary_role || '').toUpperCase();

  let performanceScore;

  if (role === 'BATTER') {
    performanceScore = battingScore;
  } else if (role === 'BOWLER') {
    performanceScore = bowlingScore;
  } else if (role === 'ALL_ROUNDER') {
    performanceScore = (battingScore + bowlingScore) / 2;
  } else if (role === 'WICKET_KEEPER') {
    performanceScore =
      battingScore * 0.65 + fieldingScore * 0.35;
  } else {
    performanceScore =
      (battingScore + bowlingScore + fieldingScore) / 3;
  }

  // Unknown players receive a neutral provisional rating.
  const baselineRating = 50;

  // One match should not determine a player's entire rating.
  const confidence = matches / (matches + 4);

  const finalScore =
    baselineRating * (1 - confidence) +
    performanceScore * confidence;

  return Math.round(
    Math.max(10, Math.min(100, finalScore))
  );
}


function preparePlayerRatings(list) {
  const maxValues = {
    runs: Math.max(1, ...list.map(p => number(p.total_runs))),
    wickets: Math.max(1, ...list.map(p => number(p.total_wickets))),
    fielding: Math.max(
      1,
      ...list.map(p =>
        number(p.total_catches) +
        number(p.total_run_outs) +
        number(p.total_stumpings)
      )
    )
  };

  return list.map(player => ({
    ...player,
    strength: calculatePlayerStrength(player, maxValues)
  }));
}


function generateBalancedTeams() {
  if (performancePlayers.length < 2) {
    throw new Error('At least two active players are required.');
  }

  const ratedPlayers = preparePlayerRatings(performancePlayers);

  const roles = [
    'BATTER',
    'BOWLER',
    'ALL_ROUNDER',
    'WICKET_KEEPER'
  ];

  // Fisher-Yates shuffle
  function shuffle(list) {
    const result = [...list];

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
  }

  // Evaluate how balanced two squads are.
  function calculateCost(teamAPlayers, teamBPlayers) {
    const strengthA = teamAPlayers.reduce(
      (sum, player) => sum + player.strength, 0
    );

    const strengthB = teamBPlayers.reduce(
      (sum, player) => sum + player.strength, 0
    );

    const totalStrength = Math.max(1, strengthA + strengthB);

    // Overall performance difference as a percentage.
    const strengthDifference =
      (Math.abs(strengthA - strengthB) / totalStrength) * 100;

    // Compare player-role distribution.
    let rolePenalty = 0;

    for (const role of roles) {
      const countA = teamAPlayers.filter(
        player => player.primary_role === role
      ).length;

      const countB = teamBPlayers.filter(
        player => player.primary_role === role
      ).length;

      rolePenalty += Math.abs(countA - countB) * 3;
    }

    // Compare role diversity.
    const diversityA = roles.filter(role =>
      teamAPlayers.some(player => player.primary_role === role)
    ).length;

    const diversityB = roles.filter(role =>
      teamBPlayers.some(player => player.primary_role === role)
    ).length;

    const diversityPenalty =
      Math.abs(diversityA - diversityB) * 2;

    return {
      cost: strengthDifference + rolePenalty + diversityPenalty,
      strengthA,
      strengthB
    };
  }

  const teamSizeA = Math.ceil(ratedPlayers.length / 2);
  const totalIterations = 4000;

  let bestCandidates = [];
  let bestCost = Infinity;

  // Search many possible team combinations.
  for (let iteration = 0; iteration < totalIterations; iteration++) {
    const shuffled = shuffle(ratedPlayers);

    const candidateA = shuffled.slice(0, teamSizeA);
    const candidateB = shuffled.slice(teamSizeA);

    const result = calculateCost(candidateA, candidateB);

    if (result.cost < bestCost - 0.0001) {
      bestCost = result.cost;
      bestCandidates = [{
        teamA: candidateA,
        teamB: candidateB,
        ...result
      }];
    } else if (Math.abs(result.cost - bestCost) < 0.0001) {
      bestCandidates.push({
        teamA: candidateA,
        teamB: candidateB,
        ...result
      });
    }
  }

  // Randomly select between equally balanced combinations.
  const selected = bestCandidates[
    Math.floor(Math.random() * bestCandidates.length)
  ];

  return {
    teamA: {
      info: { name: 'Team A' },
      players: selected.teamA,
      strength: selected.strengthA
    },

    teamB: {
      info: { name: 'Team B' },
      players: selected.teamB,
      strength: selected.strengthB
    }
  };
}


function renderGeneratedTeams(result) {
  const { teamA, teamB } = result;

  const difference = Math.abs(teamA.strength - teamB.strength);
  const totalA = teamA.players.length;
  const totalB = teamB.players.length;

  function renderCard(team) {
    const average = team.players.length
      ? Math.round(team.strength / team.players.length)
      : 0;

    return `
      <div class="generated-team-card">
        <div class="team-header">
          <div>
            <span class="eyebrow">GENERATED SQUAD</span>
            <h3>${escapeHTML(team.info.name)}</h3>
          </div>
          <span class="generated-team-score">
            Strength ${average}/100
          </span>
        </div>

        <p class="muted">
          ${team.players.length} players
        </p>

        ${team.players.map(player => `
          <div class="generated-player">
            <div>
              <strong>${escapeHTML(player.full_name)}</strong>
              <small>
                ${escapeHTML(player.primary_role || 'Player')}
                · ${number(player.matches_played)} matches
              </small>
            </div>
            <span class="player-rating">
              ${player.strength}/100
            </span>
          </div>
        `).join('')}
      </div>
    `;
  }

  generatedTeams.innerHTML = `
    ${renderCard(teamA)}
    ${renderCard(teamB)}

    <div class="balance-summary" style="grid-column:1/-1">
      <strong>Team Balance Analysis</strong>
      <p>
        ${escapeHTML(teamA.info.name)}: ${totalA} players ·
        ${escapeHTML(teamB.info.name)}: ${totalB} players
      </p>
      <p>
        Total strength difference: ${difference} points
      </p>
      <p>
        This is a performance-based suggestion, not a guaranteed
        prediction of match results.
      </p>
    </div>
  `;
}

async function handleGenerateTeams() {
  generateTeamsBtn.disabled = true;
  generateTeamsBtn.textContent = 'Analyzing performances...';

  generatorStatus.textContent = 'Loading player performance data...';
  generatedTeams.innerHTML = '';

  try {
    await loadPerformancePlayers();

    generatedResult = generateBalancedTeams();

    renderGeneratedTeams(generatedResult);

    generatorStatus.textContent =
      `Successfully analyzed ${performancePlayers.length} active players.`;

  } catch (error) {
    console.error('Smart generator error:', error);
    generatorStatus.textContent = error.message;
    generatedTeams.innerHTML = '';
  } finally {
    generateTeamsBtn.disabled = false;
    generateTeamsBtn.textContent = '✦ Generate Balanced Teams';
  }
}

generateTeamsBtn.addEventListener('click', handleGenerateTeams);

loadTeams();
