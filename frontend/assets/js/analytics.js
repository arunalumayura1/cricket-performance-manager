
const API_BASE = "https://cricket-performance-manager.vercel.app/api";

let performanceChart = null;
let boundaryChart = null;

document.addEventListener("DOMContentLoaded", () => {
    loadAnalytics();

    document.getElementById("refreshAnalytics")
        ?.addEventListener("click", loadAnalytics);
});

async function fetchAnalytics(endpoint) {
    const response = await fetch(`${API_BASE}${endpoint}`);

    if (!response.ok) {
        throw new Error(`API request failed: ${response.status}`);
    }

    return response.json();
}

async function loadAnalytics() {
    const refreshButton = document.getElementById("refreshAnalytics");

    try {
        if (refreshButton) {
            refreshButton.disabled = true;
            refreshButton.innerHTML =
                '<i class="fas fa-spinner fa-spin"></i> Loading...';
        }

        const [players, matches, performances] = await Promise.all([
            fetchAnalytics("/players"),
            fetchAnalytics("/matches"),
            fetchAnalytics("/performances")
        ]);

        const playerList = Array.isArray(players)
            ? players
            : players.data || players.players || [];

        const matchList = Array.isArray(matches)
            ? matches
            : matches.data || matches.matches || [];

        const performanceList = Array.isArray(performances)
            ? performances
            : performances.data || performances.performances || [];

        renderOverview(playerList, matchList, performanceList);
        renderTopRunScorers(performanceList);
        renderTopWicketTakers(performanceList);
        renderTopFielders(performanceList);
        renderCharts(performanceList);

    } catch (error) {
        console.error("Analytics loading error:", error);

        showMessage(
            "Analytics data could not be loaded. Please check the API connection."
        );

    } finally {
        if (refreshButton) {
            refreshButton.disabled = false;
            refreshButton.innerHTML =
                '<i class="fas fa-sync-alt"></i> Refresh Data';
        }
    }
}

function getNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function getPlayerName(performance) {
    return performance.player_name ||
        performance.full_name ||
        performance.player?.full_name ||
        "Unknown Player";
}

function getMatchesCount(performance) {
    return getNumber(performance.matches_played);
}

function renderOverview(players, matches, performances) {
    const totalRuns = performances.reduce(
        (sum, p) => sum + getNumber(p.runs_scored), 0
    );

    const totalWickets = performances.reduce(
        (sum, p) => sum + getNumber(p.wickets_taken), 0
    );

    setText("totalPlayers", players.length);
    setText("totalMatches", matches.length);
    setText("totalRuns", totalRuns);
    setText("totalWickets", totalWickets);
}

function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
}

function renderTopRunScorers(performances) {
    const totals = {};

    performances.forEach(p => {
        const name = getPlayerName(p);

        if (!totals[name]) {
            totals[name] = {
                name,
                runs: 0,
                matches: 0
            };
        }

        totals[name].runs += getNumber(p.runs_scored);
        totals[name].matches += getMatchesCount(p);
    });

    const sorted = Object.values(totals)
        .sort((a, b) => b.runs - a.runs)
        .slice(0, 5);

    renderTable(
        "topRunScorers",
        sorted,
        item => `
            <tr>
                <td>${escapeHTML(item.name)}</td>
                <td>${item.runs}</td>
                <td>${item.matches}</td>
            </tr>
        `,
        3
    );
}

function renderTopWicketTakers(performances) {
    const totals = {};

    performances.forEach(p => {
        const name = getPlayerName(p);

        if (!totals[name]) {
            totals[name] = {
                name,
                wickets: 0,
                matches: 0
            };
        }

        totals[name].wickets += getNumber(p.wickets_taken);
        totals[name].matches += getMatchesCount(p);
    });

    const sorted = Object.values(totals)
        .sort((a, b) => b.wickets - a.wickets)
        .slice(0, 5);

    renderTable(
        "topWicketTakers",
        sorted,
        item => `
            <tr>
                <td>${escapeHTML(item.name)}</td>
                <td>${item.wickets}</td>
                <td>${item.matches}</td>
            </tr>
        `,
        3
    );
}

function renderTopFielders(performances) {
    const totals = {};

    performances.forEach(p => {
        const name = getPlayerName(p);

        if (!totals[name]) {
            totals[name] = {
                name,
                catches: 0,
                runOuts: 0,
                stumpings: 0
            };
        }

        totals[name].catches += getNumber(p.catches);
        totals[name].runOuts += getNumber(p.run_outs);
        totals[name].stumpings += getNumber(p.stumpings);
    });

    const sorted = Object.values(totals)
        .sort((a, b) =>
            (b.catches + b.runOuts + b.stumpings) -
            (a.catches + a.runOuts + a.stumpings)
        )
        .slice(0, 5);

    renderTable(
        "topFielders",
        sorted,
        item => `
            <tr>
                <td>${escapeHTML(item.name)}</td>
                <td>${item.catches}</td>
                <td>${item.runOuts}</td>
                <td>${item.stumpings}</td>
            </tr>
        `,
        4
    );
}

function renderTable(id, items, template, columns) {
    const tbody = document.getElementById(id);
    if (!tbody) return;

    if (!items.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="${columns}">No data available</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = items.map(template).join("");
}

function renderCharts(performances) {
    const totalRuns = performances.reduce(
        (sum, p) => sum + getNumber(p.runs_scored), 0
    );

    const totalWickets = performances.reduce(
        (sum, p) => sum + getNumber(p.wickets_taken), 0
    );

    const totalFours = performances.reduce(
        (sum, p) => sum + getNumber(p.fours), 0
    );

    const totalSixes = performances.reduce(
        (sum, p) => sum + getNumber(p.sixes), 0
    );

    const performanceCanvas =
        document.getElementById("performanceChart");

    if (performanceCanvas) {
        performanceChart?.destroy();

        performanceChart = new Chart(performanceCanvas, {
            type: "bar",
            data: {
                labels: ["Runs", "Wickets"],
                datasets: [{
                    label: "Total Performance",
                    data: [totalRuns, totalWickets],
                    backgroundColor: ["#3988ff", "#21b98b"],
                    borderRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }

    const boundaryCanvas =
        document.getElementById("boundaryChart");

    if (boundaryCanvas) {
        boundaryChart?.destroy();

        boundaryChart = new Chart(boundaryCanvas, {
            type: "doughnut",
            data: {
                labels: ["Fours", "Sixes"],
                datasets: [{
                    data: [totalFours, totalSixes],
                    backgroundColor: ["#3988ff", "#f5a623"],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: {
                        position: "bottom"
                    }
                }
            }
        });
    }
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function showMessage(message) {
    console.error(message);

    const container = document.querySelector(".main-content");

    if (container && !document.getElementById("analyticsError")) {
        const alert = document.createElement("div");
        alert.id = "analyticsError";
        alert.className = "alert alert-danger";
        alert.textContent = message;
        container.prepend(alert);
    }
}
