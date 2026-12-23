
document.addEventListener('DOMContentLoaded', loadOverview);

async function loadOverview() {
    const status = document.getElementById('overviewStatus');

    const elements = {
        players: document.getElementById('totalPlayers'),
        teams: document.getElementById('activeTeams'),
        matches: document.getElementById('totalMatches'),
        performances: document.getElementById('totalPerformances')
    };

    try {
        const response = await fetch(
            `${window.APP_CONFIG.API_BASE_URL}/overview`
        );

        if (!response.ok) {
            throw new Error(`API error: ${response.status}`);
        }

        const data = await response.json();

        if (!data.success || !data.overview) {
            throw new Error('Invalid overview response');
        }

        const stats = data.overview;

        elements.players.textContent = stats.total_players ?? 0;
        elements.teams.textContent = stats.active_teams ?? 0;
        elements.matches.textContent = stats.total_matches ?? 0;
        elements.performances.textContent =
            stats.total_performances ?? 0;

        if (status) {
            status.textContent = 'Live database statistics';
        }

    } catch (error) {
        console.error('Overview loading failed:', error);

        Object.values(elements).forEach(element => {
            if (element) element.textContent = '—';
        });

        if (status) {
            status.textContent = 'Unable to load database statistics';
        }
    }
}
