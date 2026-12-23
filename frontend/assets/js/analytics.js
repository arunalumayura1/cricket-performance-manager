
const API_BASE = "https://cricket-performance-manager.vercel.app/api";

let performanceChart = null;
let boundaryChart = null;

document.addEventListener("DOMContentLoaded", () => {
    loadAnalytics();

    document
        .getElementById("refreshAnalytics")
        ?.addEventListener("click", loadAnalytics);
});

async function loadAnalytics() {
    const button = document.getElementById("refreshAnalytics");

    try {
        if (button) {
            button.disabled = true;
            button.textContent = "Loading...";
        }

        const response = await fetch(`${API_BASE}/analytics`);

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const result = await response.json();

        if (!result.success) {
            throw new Error(result.error || "Analytics loading failed");
        }

        const overview = result.overview || {};

        setText("totalPlayers", overview.total_players ?? 0);
        setText("totalMatches", overview.total_matches ?? 0);
        setText("totalRuns", overview.total_runs ?? 0);
        setText("totalWickets", overview.total_wickets ?? 0);

        renderTopRunScorers(result.topRunScorers || []);
        renderTopWicketTakers(result.topWicketTakers || []);
        renderTopFielders(result.topFielders || []);

        renderCharts(overview);

    } catch (error) {
        console.error("Analytics Error:", error);
        showError(error.message);

    } finally {
        if (button) {
            button.disabled = false;
            button.innerHTML =
                '<i class="fas fa-sync-alt"></i> Refresh Data';
        }
    }
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function renderTopRunScorers(players) {
    const tbody = document.getElementById("topRunScorers");
    if (!tbody) return;

    if (!players.length) {
        tbody.innerHTML =
            '<tr><td colspan="3">No batting data available</td></tr>';
        return;
    }

    tbody.innerHTML = players.map((player, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(player.player_name)}</td>
            <td>${player.runs ?? 0}</td>
        </tr>
    `).join("");
}

function renderTopWicketTakers(players) {
    const tbody = document.getElementById("topWicketTakers");
    if (!tbody) return;

    if (!players.length) {
        tbody.innerHTML =
            '<tr><td colspan="3">No bowling data available</td></tr>';
        return;
    }

    tbody.innerHTML = players.map((player, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(player.player_name)}</td>
            <td>${player.wickets ?? 0}</td>
        </tr>
    `).join("");
}

function renderTopFielders(players) {
    const tbody = document.getElementById("topFielders");
    if (!tbody) return;

    if (!players.length) {
        tbody.innerHTML =
            '<tr><td colspan="5">No fielding data available</td></tr>';
        return;
    }

    tbody.innerHTML = players.map((player, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escapeHTML(player.player_name)}</td>
            <td>${player.catches ?? 0}</td>
            <td>${player.run_outs ?? 0}</td>
            <td>${player.stumpings ?? 0}</td>
        </tr>
    `).join("");
}

function renderCharts(overview) {
    if (typeof Chart === "undefined") {
        console.error("Chart.js is not loaded.");
        return;
    }

    const performanceCanvas =
        document.getElementById("performanceChart");

    const boundaryCanvas =
        document.getElementById("boundaryChart");

    if (performanceChart) {
        performanceChart.destroy();
        performanceChart = null;
    }

    if (boundaryChart) {
        boundaryChart.destroy();
        boundaryChart = null;
    }

    if (performanceCanvas) {
        performanceChart = new Chart(performanceCanvas, {
            type: "bar",
            data: {
                labels: ["Runs", "Wickets"],
                datasets: [{
                    label: "Total Performance",
                    data: [
                        overview.total_runs ?? 0,
                        overview.total_wickets ?? 0
                    ],
                    backgroundColor: ["#1677ff", "#00b8ff"],
                    borderRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true
                    }
                }
            }
        });
    }

    if (boundaryCanvas) {
        boundaryChart = new Chart(boundaryCanvas, {
            type: "doughnut",
            data: {
                labels: ["Fours", "Sixes"],
                datasets: [{
                    data: [
                        overview.total_fours ?? 0,
                        overview.total_sixes ?? 0
                    ],
                    backgroundColor: ["#1677ff", "#00b8ff"],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    }
}

function showError(message) {
    let errorElement = document.getElementById("analyticsError");

    if (!errorElement) {
        errorElement = document.createElement("div");
        errorElement.id = "analyticsError";
        errorElement.style.cssText =
            "padding:14px;margin:15px 0;border:1px solid #dc3545;" +
            "border-radius:10px;color:#dc3545;";

        const container = document.querySelector("main") ||
                          document.querySelector(".main-content") ||
                          document.body;

        container.prepend(errorElement);
    }

    errorElement.textContent = `Analytics Error: ${message}`;
}
