import * as auth from './auth.js';
import * as goals from './goals.js';
import * as analytics from './analytics.js';

// Global Application State
let state = {
    user: null,
    profile: null,
    goals: []
};

// DOM Elements
const authPage = document.getElementById('auth-page');
const appContainer = document.getElementById('app-container');
const authForm = document.getElementById('auth-form');
const navItems = document.querySelectorAll('.nav-item');
const viewSections = document.querySelectorAll('.view-section');

// Startup Initialization
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupEventListeners();
});

async function initializeApp() {
    try {
        const sessionData = await auth.checkSession();
        if (sessionData.authenticated) {
            state.user = sessionData.user;
            state.profile = sessionData.profile;
            showApp();
        } else {
            showAuth();
        }
    } catch (err) {
        showAuth();
    }
}

function showAuth() {
    authPage.style.display = 'flex';
    appContainer.style.display = 'none';
    state.user = null;
    state.profile = null;
}

async function showApp() {
    authPage.style.display = 'none';
    appContainer.style.display = 'flex';
    
    // Update User Profile UI in Sidebar
    updateSidebarProfile();
    
    // Default View is Dashboard
    switchView('dashboard');
}

function updateSidebarProfile() {
    const nameEl = document.getElementById('sidebar-user-name');
    const focusEl = document.getElementById('sidebar-user-focus');
    const avatarEl = document.getElementById('sidebar-avatar-initials');
    
    if (state.profile) {
        nameEl.textContent = state.profile.full_name;
        focusEl.textContent = state.profile.learning_focus;
        
        // Use custom initials if set, else grab first letter of name
        const initials = state.profile.avatar_url || state.profile.full_name.charAt(0).toUpperCase();
        avatarEl.textContent = initials;
    }
}

// Client-Side View Router
async function switchView(viewName) {
    // 1. Update Navigation Links UI
    navItems.forEach(item => {
        if (item.dataset.view === viewName) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });

    // 2. Display the correct View Section
    viewSections.forEach(section => {
        if (section.id === `${viewName}-view`) {
            section.classList.add('active');
        } else {
            section.classList.remove('active');
        }
    });

    // 3. Load View Specific Data
    try {
        if (viewName === 'dashboard') {
            await loadDashboardView();
        } else if (viewName === 'goals') {
            await loadGoalsView();
        } else if (viewName === 'analytics') {
            await loadAnalyticsView();
        } else if (viewName === 'recommendations') {
            await loadRecommendationsView();
        } else if (viewName === 'profile') {
            loadProfileSettingsView();
        }
    } catch (err) {
        showToast(err.message, 'danger');
    }
}

// --- VIEW LOADERS & RENDERERS ---

async function loadDashboardView() {
    // Refresh goals list (needed for stat calculations and dropdowns)
    state.goals = await goals.fetchGoals();
    
    // Welcome header
    document.getElementById('welcome-message').textContent = `Welcome back, ${state.profile ? state.profile.full_name : 'Learner'}`;
    
    // Fetch stats
    const analyticsData = await analytics.fetchAnalytics();
    
    // Render Stats
    document.getElementById('stat-hours').textContent = `${analyticsData.total_hours.toFixed(1)}h`;
    
    // Calculate Goal Completion Rate
    const completed = analyticsData.goals_status.completed;
    const inProgress = analyticsData.goals_status.in_progress;
    const totalGoals = completed + inProgress;
    const completionRate = totalGoals > 0 ? Math.round((completed / totalGoals) * 100) : 0;
    document.getElementById('stat-goal-rate').textContent = `${completionRate}%`;
    
    // Weekly target hours tracker
    const target = analyticsData.weekly_target;
    // Calculate total hours logged in last 7 days
    const thisWeekHours = analyticsData.daily_hours_values.reduce((sum, h) => sum + h, 0);
    document.getElementById('stat-weekly-hours').textContent = `${thisWeekHours.toFixed(1)} / ${target}h`;
    
    // Populate Quick Log select dropdown
    populateGoalsDropdown('quick-log-goal');
    
    // Render Weekly hours chart
    analytics.renderDashboardChart('dashboard-weekly-chart', analyticsData.daily_hours_labels, analyticsData.daily_hours_values);
}

async function loadGoalsView() {
    state.goals = await goals.fetchGoals();
    renderGoalsList();
}

async function loadAnalyticsView() {
    const analyticsData = await analytics.fetchAnalytics();
    
    // Set analytic numbers
    document.getElementById('analytics-stat-total-hours').textContent = `${analyticsData.total_hours.toFixed(1)}h`;
    document.getElementById('analytics-stat-completed').textContent = analyticsData.goals_status.completed;
    document.getElementById('analytics-stat-pending').textContent = analyticsData.goals_status.in_progress;
    
    // Draw visual charts
    analytics.renderAnalyticsDetailCharts('analytics-weekly-chart', 'analytics-category-chart', analyticsData);
}

async function loadRecommendationsView() {
    const recs = await goals.fetchRecommendations();
    const container = document.getElementById('recommendations-container');
    const badge = document.getElementById('recs-focus-badge');
    
    badge.textContent = state.profile ? state.profile.learning_focus : 'General';
    container.innerHTML = '';
    
    if (recs.length === 0) {
        container.innerHTML = `<p style="color: var(--text-secondary); text-align: center; padding: 2rem;">No recommendations matching your focus yet. Add a learning focus in Profile Settings!</p>`;
        return;
    }
    
    recs.forEach(rec => {
        const item = document.createElement('div');
        item.className = 'rec-item';
        
        const tagsHtml = rec.tags.map(t => `<span class="rec-tag">${t}</span>`).join('');
        
        item.innerHTML = `
            <div class="rec-item-header">
                <span class="rec-type-badge">${rec.type}</span>
                <span class="rec-meta">${rec.duration} • ${rec.level}</span>
            </div>
            <h3 class="rec-title">${rec.title}</h3>
            <p class="rec-desc">${rec.description}</p>
            <div class="rec-footer">
                <div class="rec-tags">${tagsHtml}</div>
                <a href="${rec.url}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="padding: 4px 10px;">
                    Start Learning <i class="bi bi-box-arrow-up-right"></i>
                </a>
            </div>
        `;
        container.appendChild(item);
    });
}

function loadProfileSettingsView() {
    if (state.profile) {
        document.getElementById('profile-name').value = state.profile.full_name;
        document.getElementById('profile-focus').value = state.profile.learning_focus || 'General';
        document.getElementById('profile-weekly').value = state.profile.weekly_goal_hours;
        document.getElementById('profile-avatar').value = state.profile.avatar_url || '';
    }
}

// Helpers
function populateGoalsDropdown(selectId) {
    const select = document.getElementById(selectId);
    if (!select) return;
    
    // Save current selection value
    const val = select.value;
    
    select.innerHTML = '<option value="">General (No specific goal)</option>';
    state.goals.forEach(goal => {
        if (goal.status !== 'completed') {
            const opt = document.createElement('option');
            opt.value = goal.id;
            opt.textContent = goal.title;
            select.appendChild(opt);
        }
    });
    
    select.value = val;
}

function renderGoalsList() {
    const container = document.getElementById('goals-cards-container');
    container.innerHTML = '';
    
    if (state.goals.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 4rem 2rem; color: var(--text-secondary);">
                <i class="bi bi-clipboard2-plus" style="font-size: 3rem; color: var(--text-muted); display: block; margin-bottom: 1rem;"></i>
                <h3>No Learning Goals Found</h3>
                <p style="margin-bottom: 1.5rem;">Create a goal to start breaking it down into actionable tasks.</p>
                <button class="btn btn-primary" onclick="openGoalModal()">Create Your First Goal</button>
            </div>
        `;
        return;
    }
    
    state.goals.forEach(goal => {
        const card = document.createElement('article');
        card.className = `card goal-card ${goal.status}`;
        card.id = `goal-card-${goal.id}`;
        
        // Calculate goal categories accent styles
        let catColor = 'var(--primary-color)';
        if (goal.category === 'Data Science') catColor = '#8b5cf6';
        if (goal.category === 'Design') catColor = '#10b981';
        if (goal.category === 'Programming') catColor = '#f59e0b';
        
        // Target Date representation
        let dateStr = 'No deadline';
        if (goal.target_date) {
            const dateObj = new Date(goal.target_date);
            dateStr = dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        }
        
        // Tasks check items HTML list mapping
        let tasksHtml = '';
        if (goal.tasks && goal.tasks.length > 0) {
            tasksHtml = goal.tasks.map(task => `
                <li class="task-item ${task.completed ? 'completed' : ''}" data-task-id="${task.id}">
                    <div class="custom-checkbox" onclick="handleTaskCheck(${task.id}, ${task.completed ? 0 : 1})"></div>
                    <span class="task-title-text">${escapeHtml(task.title)}</span>
                    <button class="task-delete-btn" onclick="handleTaskDelete(${task.id})" title="Delete subtask" aria-label="Delete subtask">
                        <i class="bi bi-trash-fill"></i>
                    </button>
                </li>
            `).join('');
        } else {
            tasksHtml = `<li style="font-size: 0.75rem; color: var(--text-muted); text-align: center; padding: 4px;">No tasks. Add one below.</li>`;
        }
        
        card.innerHTML = `
            <div class="goal-card-header">
                <h3 class="goal-title">${escapeHtml(goal.title)}</h3>
                <span class="category-tag" style="background: ${catColor}">${goal.category}</span>
            </div>
            
            <p class="goal-desc">${escapeHtml(goal.description || 'No description provided.')}</p>
            
            <div class="goal-meta">
                <span><i class="bi bi-calendar-event"></i> ${dateStr}</span>
                <span>${goal.status === 'completed' ? '🏆 Completed' : '⚡ Active'}</span>
            </div>
            
            <div class="progress-container">
                <div class="progress-text-row">
                    <span>Overall Progress</span>
                    <span>${goal.progress}%</span>
                </div>
                <div class="progress-bar-bg">
                    <div class="progress-bar-fill" style="width: ${goal.progress}%; background: ${goal.status === 'completed' ? 'var(--success-gradient)' : 'var(--primary-gradient)'}"></div>
                </div>
            </div>
            
            <div class="tasks-widget">
                <div class="tasks-header">
                    <span>Task Milestones</span>
                    <span>${goal.tasks ? goal.tasks.filter(t => t.completed).length : 0}/${goal.tasks ? goal.tasks.length : 0}</span>
                </div>
                <ul class="tasks-list">
                    ${tasksHtml}
                </ul>
                <form class="quick-task-form" onsubmit="handleQuickTaskAdd(event, ${goal.id})">
                    <input type="text" class="quick-task-input" placeholder="Add milestone..." required>
                    <button type="submit" class="quick-task-btn" title="Add task"><i class="bi bi-plus-lg"></i></button>
                </form>
            </div>
            
            <div class="goal-card-actions">
                <button class="btn btn-secondary btn-sm" onclick="handleGoalEditTrigger(${goal.id})" title="Edit Goal Details">
                    <i class="bi bi-pencil-fill"></i> Edit
                </button>
                <button class="btn btn-danger btn-sm" onclick="handleGoalDeleteTrigger(${goal.id})" title="Delete Goal">
                    <i class="bi bi-trash-fill"></i> Delete
                </button>
            </div>
        `;
        container.appendChild(card);
    });
}

// Escape html helper to block scripts injection
function escapeHtml(text) {
    if (!text) return '';
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

// Make event handlers window properties so they're accessible from inline HTML actions
window.handleTaskCheck = async (taskId, completed) => {
    try {
        await goals.toggleTask(taskId, completed);
        await loadGoalsView(); // Refresh layout
        showToast('Milestone status updated.');
    } catch (err) {
        showToast(err.message, 'danger');
    }
};

window.handleTaskDelete = async (taskId) => {
    try {
        if (confirm('Delete this task milestone?')) {
            await goals.deleteTask(taskId);
            await loadGoalsView();
            showToast('Milestone deleted.');
        }
    } catch (err) {
        showToast(err.message, 'danger');
    }
};

window.handleQuickTaskAdd = async (e, goalId) => {
    e.preventDefault();
    const input = e.target.querySelector('.quick-task-input');
    const title = input.value.strip ? input.value.strip() : input.value.trim();
    if (!title) return;
    
    try {
        await goals.addTask(goalId, title);
        input.value = '';
        await loadGoalsView();
        showToast('New task milestone added!');
    } catch (err) {
        showToast(err.message, 'danger');
    }
};

window.handleGoalEditTrigger = (goalId) => {
    const goal = state.goals.find(g => g.id === goalId);
    if (goal) {
        openGoalModal(goal);
    }
};

window.handleGoalDeleteTrigger = async (goalId) => {
    try {
        if (confirm('Are you sure you want to delete this goal? This action deletes all subtasks and is irreversible.')) {
            await goals.deleteGoal(goalId);
            await loadGoalsView();
            showToast('Goal deleted successfully.');
        }
    } catch (err) {
        showToast(err.message, 'danger');
    }
};


// --- EVENT LISTENERS ---

function setupEventListeners() {
    // 1. Navigation Sidebar Clicks
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const viewName = item.dataset.view;
            switchView(viewName);
        });
    });

    // 2. Auth Logout Click
    document.getElementById('sidebar-logout').addEventListener('click', async () => {
        try {
            await auth.logout();
            showToast('Logged out successfully.');
            showAuth();
        } catch (err) {
            showToast(err.message, 'danger');
        }
    });

    // 3. Login / Signup Form Submission
    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const isLogin = document.getElementById('tab-login').classList.contains('active');
        const email = document.getElementById('auth-email').value.trim();
        const password = document.getElementById('auth-password').value;
        
        if (!email || !password) {
            showToast('Please fill in all fields', 'danger');
            return;
        }

        try {
            if (isLogin) {
                const res = await auth.login(email, password);
                state.user = res.user;
                state.profile = res.profile;
                showToast('Welcome back!');
            } else {
                const fullName = document.getElementById('auth-fullname').value.trim();
                const focus = document.getElementById('auth-focus').value;
                const weekly = document.getElementById('auth-weekly').value;
                
                if (!fullName) {
                    showToast('Full name is required for signup.', 'danger');
                    return;
                }
                const res = await auth.signup(email, password, fullName, focus, weekly);
                state.user = res.user;
                state.profile = res.profile;
                showToast('Registration successful! Welcome.');
            }
            showApp();
        } catch (err) {
            showToast(err.message, 'danger');
        }
    });

    // 4. Quick Log Progress Widget Form
    document.getElementById('quick-log-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const goalId = document.getElementById('quick-log-goal').value;
        const hours = document.getElementById('quick-log-hours').value;
        const notes = document.getElementById('quick-log-notes').value.trim();
        
        try {
            await goals.logProgress(goalId, hours, notes, null);
            document.getElementById('quick-log-hours').value = '';
            document.getElementById('quick-log-notes').value = '';
            await loadDashboardView();
            showToast('Study progress logged successfully!');
        } catch (err) {
            showToast(err.message, 'danger');
        }
    });

    // 5. Modal Log Progress Form
    document.getElementById('modal-log-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const goalId = document.getElementById('modal-log-goal').value;
        const hours = document.getElementById('modal-log-hours').value;
        const notes = document.getElementById('modal-log-notes').value.trim();
        const date = document.getElementById('modal-log-date').value;
        
        try {
            await goals.logProgress(goalId, hours, notes, date);
            closeLogHoursModal();
            // Refresh view
            const activeView = document.querySelector('.nav-item.active').dataset.view;
            if (activeView === 'dashboard') await loadDashboardView();
            else if (activeView === 'analytics') await loadAnalyticsView();
            
            showToast('Study hours logged successfully!');
        } catch (err) {
            showToast(err.message, 'danger');
        }
    });

    // 6. Create / Edit Goal Modal Form
    document.getElementById('goal-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('goal-form-id').value;
        const title = document.getElementById('goal-form-title').value.trim();
        const desc = document.getElementById('goal-form-desc').value.trim();
        const cat = document.getElementById('goal-form-category').value;
        const date = document.getElementById('goal-form-date').value;

        try {
            if (id) {
                // Update
                const existing = state.goals.find(g => g.id === parseInt(id, 10));
                await goals.updateGoal(id, title, desc, cat, existing.status, date, existing.progress);
                showToast('Goal updated successfully.');
            } else {
                // Create
                await goals.createGoal(title, desc, cat, date);
                showToast('New goal created!');
            }
            closeGoalModal();
            await loadGoalsView();
        } catch (err) {
            showToast(err.message, 'danger');
        }
    });

    // 7. Profile Update Settings Form
    document.getElementById('profile-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('profile-name').value.trim();
        const focus = document.getElementById('profile-focus').value;
        const weekly = document.getElementById('profile-weekly').value;
        const avatar = document.getElementById('profile-avatar').value.trim().toUpperCase();

        try {
            await auth.updateProfile(name, focus, weekly, avatar);
            // Refresh state profile cache
            state.profile = await auth.getProfile();
            updateSidebarProfile();
            showToast('Settings saved successfully.');
        } catch (err) {
            showToast(err.message, 'danger');
        }
    });
    
    // Hook up modal dropdown loaders when log modal opens
    document.querySelector('[onclick="openLogHoursModal()"]').addEventListener('click', () => {
        populateGoalsDropdown('modal-log-goal');
    });
}

// --- TOAST NOTIFICATIONS TRIGGER ---

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toast-message');
    const toastIcon = document.getElementById('toast-icon');

    // Clean classes
    toast.className = 'toast';
    toast.classList.add(type);
    
    // Icon mapping
    toastIcon.className = 'bi';
    if (type === 'success') {
        toastIcon.classList.add('bi-check-circle-fill');
    } else if (type === 'danger') {
        toastIcon.classList.add('bi-exclamation-triangle-fill');
    } else {
        toastIcon.classList.add('bi-info-circle-fill');
    }

    toastMessage.textContent = message;
    
    // Show toast
    toast.classList.add('show');
    
    // Auto hide
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3500);
}
