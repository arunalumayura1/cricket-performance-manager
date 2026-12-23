
const API = window.APP_CONFIG.API_BASE_URL;

const matchSelect = document.getElementById('matchSelect');
const playerSelect = document.getElementById('playerSelect');
const performanceSection = document.getElementById('performanceSection');
const selectedMatchInfo = document.getElementById('selectedMatchInfo');
const performanceRecords = document.getElementById('performanceRecords');
const formMessage = document.getElementById('formMessage');

let selectedMatch = null;
let matchPlayers = [];

async function apiRequest(url, options = {}) {
  const response = await fetch(`${API}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}

function showMessage(message, isError = false) {
  formMessage.textContent = message;
  formMessage.style.color = isError ? 'red' : 'green';
}

function resetForm() {
  [
    'runs', 'balls', 'fours', 'sixes',
    'wickets', 'overs', 'conceded',
    'catches', 'runOuts', 'stumpings'
  ].forEach(id => {
    document.getElementById(id).value = 0;
  });

  document.getElementById('notes').value = '';
}

// Load all matches
async function loadMatches() {
  try {
    const data = await apiRequest('/matches');

    matchSelect.innerHTML = '<option value="">Select a match</option>';

    data.matches.forEach(match => {
      const option = document.createElement('option');
      option.value = match.id;
      option.textContent = match.title;
      matchSelect.appendChild(option);
    });

    if (!data.matches.length) {
      matchSelect.innerHTML =
        '<option value="">No matches available</option>';
    }

  } catch (error) {
    matchSelect.innerHTML =
      '<option value="">Failed to load matches</option>';
    console.error(error);
  }
}

// Load players belonging to selected match teams
async function loadMatchPlayers() {
  const matchId = matchSelect.value;

  if (!matchId) {
    alert('Please select a match first.');
    return;
  }

  try {
    const [matchData, teamsData] = await Promise.all([
      apiRequest(`/matches/${matchId}`),
      apiRequest('/teams')
    ]);

    selectedMatch = matchData.match;

    const teamIds = selectedMatch.teams.map(team => team.id);

    matchPlayers = teamsData.teams
      .filter(team => teamIds.includes(team.id))
      .flatMap(team =>
        team.players.map(player => ({
          ...player,
          team_id: team.id,
          team_name: team.name
        }))
      );

    playerSelect.innerHTML =
      '<option value="">Select a player</option>';

    matchPlayers.forEach(player => {
      const option = document.createElement('option');
      option.value = player.id;
      option.textContent =
        `${player.full_name} (${player.team_name})`;
      playerSelect.appendChild(option);
    });

    selectedMatchInfo.textContent =
      `${selectedMatch.title} — ${
        selectedMatch.teams.map(t => t.name).join(' vs ')
      }`;

    performanceSection.hidden = false;

    await loadPerformanceRecords();

    if (!matchPlayers.length) {
      alert('No players are assigned to the teams in this match.');
    }

  } catch (error) {
    alert(error.message);
    console.error(error);
  }
}

// Load existing performance records
async function loadPerformanceRecords() {
  if (!selectedMatch) return;

  try {
    const data = await apiRequest(
      `/performances/match/${selectedMatch.id}`
    );

    if (!data.performances.length) {
      performanceRecords.textContent =
        'No performance records yet.';
      return;
    }

    const table = document.createElement('table');

    table.innerHTML = `
      <thead>
        <tr>
          <th>Player</th>

          <th>Runs</th>
          <th>Balls</th>
          <th>4s</th>
          <th>6s</th>

          <th>Wickets</th>
          <th>Overs</th>
          <th>Runs Conceded</th>

          <th>Catches</th>
          <th>Run Outs</th>
          <th>Stumpings</th>

          <th>Notes</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;

    const tbody = table.querySelector('tbody');

    data.performances.forEach(record => {
      const row = document.createElement('tr');

      const values = [
        record.full_name,
        record.runs_scored,
        record.balls_faced,
        record.fours,
        record.sixes,
        record.wickets_taken,
        record.overs_bowled,
        record.runs_conceded,
        record.catches,
        record.run_outs,
        record.stumpings,
        record.notes || '-'
      ];

      values.forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value ?? 0;
        row.appendChild(cell);
      });

      const actionCell = document.createElement('td');
      const deleteButton = document.createElement('button');

      deleteButton.textContent = 'Delete';
      deleteButton.type = 'button';

      deleteButton.addEventListener('click', async () => {
        if (!confirm('Delete this performance record?')) return;

        try {
          await apiRequest(`/performances/${record.id}`, {
            method: 'DELETE'
          });

          await loadPerformanceRecords();
          showMessage('Performance deleted successfully.');

        } catch (error) {
          showMessage(error.message, true);
        }
      });

      actionCell.appendChild(deleteButton);
      row.appendChild(actionCell);

      tbody.appendChild(row);
    });

    performanceRecords.replaceChildren(table);

  } catch (error) {
    performanceRecords.textContent = error.message;
    console.error(error);
  }
}

// Save one player's performance
async function savePerformance() {
  const playerId = playerSelect.value;

  if (!selectedMatch || !playerId) {
    showMessage('Select a match and player first.', true);
    return;
  }

  const player = matchPlayers.find(p => p.id === playerId);

  const payload = {
    match_id: selectedMatch.id,
    player_id: playerId,
    team_id: player.team_id,

    runs_scored: Number(document.getElementById('runs').value),
    balls_faced: Number(document.getElementById('balls').value),
    fours: Number(document.getElementById('fours').value),
    sixes: Number(document.getElementById('sixes').value),

    wickets_taken: Number(document.getElementById('wickets').value),
    overs_bowled: Number(document.getElementById('overs').value),
    runs_conceded: Number(document.getElementById('conceded').value),

    catches: Number(document.getElementById('catches').value),
    run_outs: Number(document.getElementById('runOuts').value),
    stumpings: Number(document.getElementById('stumpings').value),

    notes: document.getElementById('notes').value
  };

  try {
    await apiRequest('/performances', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    showMessage(
      `${player.full_name}'s performance saved successfully!`
    );

    resetForm();
    playerSelect.value = '';

    await loadPerformanceRecords();

  } catch (error) {
    showMessage(error.message, true);
  }
}

document
  .getElementById('loadPlayersBtn')
  .addEventListener('click', loadMatchPlayers);

document
  .getElementById('savePerformanceBtn')
  .addEventListener('click', savePerformance);

loadMatches();
