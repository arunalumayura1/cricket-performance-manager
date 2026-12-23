
const API = window.APP_CONFIG.API_BASE_URL;

const matchForm = document.getElementById('matchForm');
const teamASelect = document.getElementById('teamA');
const teamBSelect = document.getElementById('teamB');
const matchesList = document.getElementById('matchesList');
const matchMessage = document.getElementById('matchMessage');
const createMatchBtn = document.getElementById('createMatchBtn');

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

function showMatchMessage(message, isError = false) {
  matchMessage.textContent = message;
  matchMessage.style.color = isError ? '#ff9292' : '#72e0bb';
}

// Load available teams
async function loadTeams() {
  try {
    const data = await apiRequest('/teams');
    const teams = data.teams || [];

    [teamASelect, teamBSelect].forEach(select => {
      select.innerHTML = '<option value="">Select a team</option>';

      teams.forEach(team => {
        const option = document.createElement('option');
        option.value = team.id;
        option.textContent = team.name;
        select.appendChild(option);
      });
    });

    if (teams.length < 2) {
      showMatchMessage(
        'At least two active teams are required to create a match.',
        true
      );
    }

  } catch (error) {
    teamASelect.innerHTML = '<option value="">Failed to load teams</option>';
    teamBSelect.innerHTML = '<option value="">Failed to load teams</option>';
    showMatchMessage(error.message, true);
  }
}

// Load all matches
async function loadMatches() {
  matchesList.textContent = 'Loading matches...';

  try {
    const data = await apiRequest('/matches');

    if (!data.matches || data.matches.length === 0) {
      matchesList.innerHTML = `
        <div class="match-empty">
          <div style="font-size:35px;margin-bottom:10px">🏏</div>
          <strong>No matches created yet.</strong>
          <p>Create your first match using the form above.</p>
        </div>
      `;
      return;
    }

    const table = document.createElement('table');

    table.innerHTML = `
      <thead>
        <tr>
          <th>Match</th>
          <th>Teams</th>
          <th>Format</th>
          <th>Date</th>
          <th>Venue</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;

    const tbody = table.querySelector('tbody');

    data.matches.forEach(match => {
      const row = document.createElement('tr');

      const titleCell = document.createElement('td');
      titleCell.textContent = match.title;

      const teamsCell = document.createElement('td');

      (match.teams || []).forEach(team => {
        const badge = document.createElement('span');
        badge.className = 'match-team-badge';
        badge.textContent = team.short_name || team.name;
        teamsCell.appendChild(badge);
      });

      const formatCell = document.createElement('td');
      formatCell.textContent =
        `${match.match_format} (${match.overs_per_innings} overs)`;

      const dateCell = document.createElement('td');
      dateCell.textContent = match.scheduled_at
        ? new Date(match.scheduled_at).toLocaleString()
        : 'Not scheduled';

      const venueCell = document.createElement('td');
      venueCell.textContent = match.venue || 'Not specified';

      const statusCell = document.createElement('td');
      const status = document.createElement('span');
      status.className = 'match-status';
      status.textContent = match.status;
      statusCell.appendChild(status);

      // Delete action
      const actionsCell = document.createElement('td');

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'secondary-btn';
      deleteButton.textContent = 'Delete';

      deleteButton.style.borderColor = '#713b48';
      deleteButton.style.color = '#ff8585';
      deleteButton.style.fontWeight = '700';

      deleteButton.addEventListener('click', async () => {
        const confirmed = confirm(
          `Are you sure you want to permanently delete "${match.title}"?\n\nThis action cannot be undone.`
        );

        if (!confirmed) return;

        deleteButton.disabled = true;
        deleteButton.textContent = 'Deleting...';

        try {
          const result = await apiRequest(
            `/matches/${encodeURIComponent(match.id)}`,
            {
              method: 'DELETE'
            }
          );

          showMatchMessage(
            result.message || 'Match deleted successfully!'
          );

          await loadMatches();

        } catch (error) {
          showMatchMessage(error.message, true);

          deleteButton.disabled = false;
          deleteButton.textContent = 'Delete';
        }
      });

      actionsCell.appendChild(deleteButton);

      [
        titleCell,
        teamsCell,
        formatCell,
        dateCell,
        venueCell,
        statusCell,
        actionsCell
      ].forEach(cell => row.appendChild(cell));

      tbody.appendChild(row);
    });

    matchesList.replaceChildren(table);

  } catch (error) {
    matchesList.textContent = error.message;
  }
}

// Create new match
matchForm.addEventListener('submit', async event => {
  event.preventDefault();

  const teamA = teamASelect.value;
  const teamB = teamBSelect.value;

  if (!teamA || !teamB) {
    showMatchMessage('Please select both teams.', true);
    return;
  }

  if (teamA === teamB) {
    showMatchMessage('Please select two different teams.', true);
    return;
  }

  const scheduledValue = document.getElementById('matchDate').value;

  const payload = {
    title: document.getElementById('matchTitle').value.trim(),
    match_format: document.getElementById('matchFormat').value,
    scheduled_at: scheduledValue
      ? new Date(scheduledValue).toISOString()
      : null,
    venue: document.getElementById('venue').value.trim() || null,
    overs_per_innings: Number(document.getElementById('overs').value),
    team_a_id: teamA,
    team_b_id: teamB
  };

  createMatchBtn.disabled = true;
  createMatchBtn.textContent = 'Creating...';

  try {
    const data = await apiRequest('/matches', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    showMatchMessage(data.message || 'Match created successfully!');

    matchForm.reset();

    document.getElementById('matchFormat').value = 'T20';
    document.getElementById('overs').value = 20;

    await loadMatches();

  } catch (error) {
    showMatchMessage(error.message, true);

  } finally {
    createMatchBtn.disabled = false;
    createMatchBtn.textContent = '+ Create Match';
  }
});

document
  .getElementById('refreshMatchesBtn')
  .addEventListener('click', loadMatches);

// Initialize page
loadTeams();
loadMatches();
