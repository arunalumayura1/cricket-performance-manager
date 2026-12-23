
const API_URL = `${window.APP_CONFIG.API_BASE_URL}/players`;

const tableBody = document.getElementById('playersTableBody');
const playerSearch = document.getElementById('playerSearch');
const playerModal = document.getElementById('playerModal');
const playerForm = document.getElementById('playerForm');
const playerStatus = document.getElementById('playerStatus');

const openModalBtn = document.getElementById('openPlayerModal');
const closeModalBtn = document.getElementById('closePlayerModal');

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[char]);
}

function formatRole(role) {
  return (role || '').replaceAll('_', ' ');
}

function showStatus(message, isError = false) {
  playerStatus.textContent = message;
  playerStatus.style.color = isError ? '#ff8585' : '#72e0bb';
}

async function loadPlayers(search = '') {
  tableBody.innerHTML = `
    <tr>
      <td colspan="6" class="empty-state">Loading players...</td>
    </tr>
  `;

  try {
    const response = await fetch(
      `${API_URL}?search=${encodeURIComponent(search)}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to load players');
    }

    renderPlayers(data.players || []);

  } catch (error) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">
          Could not load players. Check that the API server is running.
        </td>
      </tr>
    `;
    showStatus(error.message, true);
  }
}

function renderPlayers(players) {
  if (!players.length) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">
          No players found. Add your first player!
        </td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = players.map(player => `
    <tr>
      <td>
  <a href="player-profile.html?id=${encodeURIComponent(player.id)}"
     style="color:#72aaff;text-decoration:none;font-weight:700;">
    ${escapeHTML(player.full_name)}
  </a>
</td>
      <td>${escapeHTML(player.player_code || '—')}</td>
      <td>${escapeHTML(formatRole(player.primary_role))}</td>
      <td>${escapeHTML(player.batting_style || '—')}</td>
      <td>
        <span style="color:${player.is_active ? '#72e0bb' : '#ff8585'}">
          ${player.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>
      <td>
        ${
          player.is_active
            ? `<button class="secondary-btn" data-deactivate="${escapeHTML(player.id)}">
                 Deactivate
               </button>`
            : '—'
        }
      </td>
    </tr>
  `).join('');
}

openModalBtn.addEventListener('click', () => {
  playerForm.reset();
  playerModal.classList.add('open');
});

closeModalBtn.addEventListener('click', () => {
  playerModal.classList.remove('open');
});

playerModal.addEventListener('click', event => {
  if (event.target === playerModal) {
    playerModal.classList.remove('open');
  }
});

playerForm.addEventListener('submit', async event => {
  event.preventDefault();

  const submitButton = playerForm.querySelector(
    'button[type="submit"]'
  );

  const formData = new FormData(playerForm);
  const player = Object.fromEntries(formData.entries());

  Object.keys(player).forEach(key => {
    if (typeof player[key] === 'string') {
      player[key] = player[key].trim();
    }
  });

  submitButton.disabled = true;
  submitButton.textContent = 'Saving...';

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(player)
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to save player');
    }

    playerModal.classList.remove('open');
    playerForm.reset();

    showStatus('Player created successfully!');
    await loadPlayers(playerSearch.value.trim());

  } catch (error) {
    showStatus(error.message, true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Save Player';
  }
});

playerSearch.addEventListener('input', () => {
  loadPlayers(playerSearch.value.trim());
});

tableBody.addEventListener('click', async event => {
  const button = event.target.closest('[data-deactivate]');

  if (!button) return;

  const playerId = button.dataset.deactivate;

  if (!confirm('Are you sure you want to deactivate this player?')) {
    return;
  }

  button.disabled = true;

  try {
    const response = await fetch(`${API_URL}/${playerId}`, {
      method: 'DELETE'
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to deactivate player');
    }

    showStatus('Player deactivated successfully!');
    await loadPlayers(playerSearch.value.trim());

  } catch (error) {
    showStatus(error.message, true);
    button.disabled = false;
  }
});

// Initial database load
loadPlayers();
