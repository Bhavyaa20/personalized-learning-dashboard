/**
 * Analytics Module
 * Connects API endpoints to Chart.js visualizations.
 */

// Keep track of active chart instances to prevent overlapping drawing issues
let weeklyDashboardChartInstance = null;
let weeklyAnalyticsChartInstance = null;
let categoryChartInstance = null;

export async function fetchAnalytics() {
    const response = await fetch('/api/analytics');
    if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to fetch analytics');
    }
    return await response.json();
}

export function renderDashboardChart(canvasId, labels, dataValues) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    if (weeklyDashboardChartInstance) {
        weeklyDashboardChartInstance.destroy();
    }

    weeklyDashboardChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Hours Studied',
                data: dataValues,
                backgroundColor: 'rgba(99, 102, 241, 0.65)',
                borderColor: '#6366f1',
                borderWidth: 2,
                borderRadius: 6,
                hoverBackgroundColor: '#6366f1'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    padding: 12,
                    backgroundColor: '#1e293b',
                    titleFont: { family: 'Outfit', size: 13 },
                    bodyFont: { family: 'Inter', size: 12 },
                    borderColor: 'rgba(255, 255, 255, 0.08)',
                    borderWidth: 1
                }
            },
            scales: {
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#9ca3af', font: { family: 'Inter', size: 11 } },
                    beginAtZero: true
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#9ca3af', font: { family: 'Inter', size: 11 } }
                }
            }
        }
    });
}

export function renderAnalyticsDetailCharts(weeklyCanvasId, categoryCanvasId, analyticsData) {
    const weeklyCtx = document.getElementById(weeklyCanvasId);
    const categoryCtx = document.getElementById(categoryCanvasId);

    // 1. Line chart for weekly history
    if (weeklyCtx && analyticsData.daily_hours_labels) {
        if (weeklyAnalyticsChartInstance) {
            weeklyAnalyticsChartInstance.destroy();
        }

        weeklyAnalyticsChartInstance = new Chart(weeklyCtx, {
            type: 'line',
            data: {
                labels: analyticsData.daily_hours_labels,
                datasets: [{
                    label: 'Daily Study Hours',
                    data: analyticsData.daily_hours_values,
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139, 92, 246, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.35,
                    pointBackgroundColor: '#8b5cf6',
                    pointBorderColor: '#fff',
                    pointHoverRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        padding: 12,
                        backgroundColor: '#1e293b',
                        borderColor: 'rgba(255, 255, 255, 0.08)',
                        borderWidth: 1
                    }
                },
                scales: {
                    y: {
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#9ca3af', font: { family: 'Inter', size: 11 } },
                        beginAtZero: true
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: '#9ca3af', font: { family: 'Inter', size: 11 } }
                    }
                }
            }
        });
    }

    // 2. Doughnut chart for Category Distribution
    if (categoryCtx && analyticsData.category_hours) {
        if (categoryChartInstance) {
            categoryChartInstance.destroy();
        }

        const catData = analyticsData.category_hours;
        const categories = Object.keys(catData);
        const hours = Object.values(catData);

        if (categories.length === 0) {
            // Draw empty state helper
            categories.push("No Logs Yet");
            hours.push(1);
        }

        const backgroundColors = [
            'rgba(99, 102, 241, 0.75)',  // Indigo
            'rgba(139, 92, 246, 0.75)',  // Violet
            'rgba(16, 185, 129, 0.75)',  // Emerald
            'rgba(245, 158, 11, 0.75)',  // Amber
            'rgba(244, 63, 94, 0.75)'    // Rose
        ];

        categoryChartInstance = new Chart(categoryCtx, {
            type: 'doughnut',
            data: {
                labels: categories,
                datasets: [{
                    data: hours,
                    backgroundColor: backgroundColors.slice(0, categories.length),
                    borderColor: 'rgba(15, 23, 42, 0.8)',
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            color: '#9ca3af',
                            font: { family: 'Inter', size: 12 },
                            padding: 15
                        }
                    },
                    tooltip: {
                        padding: 12,
                        backgroundColor: '#1e293b',
                        borderColor: 'rgba(255, 255, 255, 0.08)',
                        borderWidth: 1
                    }
                },
                cutout: '70%'
            }
        });
    }
}
