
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

      <td style="white-space:nowrap;">
        <button
          type="button"
          class="secondary-btn"
          data-delete="${escapeHTML(player.id)}"
          style="border-color:#713b48;color:#ff8585;margin-right:6px;">
          Delete
        </button>

        ${
          player.is_active
            ? `<button
                 type="button"
                 class="secondary-btn"
                 data-deactivate="${escapeHTML(player.id)}">
                 Deactivate
               </button>`
            : ''
        }
      </td>
    </tr>
  `).join('');
}

// Open Add Player modal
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

// Create player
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

// Search players
playerSearch.addEventListener('input', () => {
  loadPlayers(playerSearch.value.trim());
});

// Delete and Deactivate actions
tableBody.addEventListener('click', async event => {
  const deleteButton = event.target.closest('[data-delete]');
  const deactivateButton = event.target.closest('[data-deactivate]');

  // Permanent Delete
  if (deleteButton) {
    const playerId = deleteButton.dataset.delete;

    const confirmed = confirm(
      'Permanently delete this player?\n\nThis action cannot be undone.'
    );

    if (!confirmed) return;

    deleteButton.disabled = true;
    deleteButton.textContent = 'Deleting...';

    try {
      const response = await fetch(
        `${API_URL}/${encodeURIComponent(playerId)}/permanent`,
        {
          method: 'DELETE'
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete player');
      }

      showStatus('Player permanently deleted!');
      await loadPlayers(playerSearch.value.trim());

    } catch (error) {
      showStatus(error.message, true);
      deleteButton.disabled = false;
      deleteButton.textContent = 'Delete';
    }

    return;
  }

  // Deactivate
  if (deactivateButton) {
    const playerId = deactivateButton.dataset.deactivate;

    if (!confirm('Are you sure you want to deactivate this player?')) {
      return;
    }

    deactivateButton.disabled = true;
    deactivateButton.textContent = 'Deactivating...';

    try {
      const response = await fetch(
        `${API_URL}/${encodeURIComponent(playerId)}`,
        {
          method: 'DELETE'
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to deactivate player');
      }

      showStatus('Player deactivated successfully!');
      await loadPlayers(playerSearch.value.trim());

    } catch (error) {
      showStatus(error.message, true);
      deactivateButton.disabled = false;
      deactivateButton.textContent = 'Deactivate';
    }
  }
});

// Initial database load
loadPlayers();
