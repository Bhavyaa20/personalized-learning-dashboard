/**
 * Goals Module
 * Handles API integrations for CRUD on Goals, Tasks, and Progress logs.
 */

export async function fetchGoals() {
    const response = await fetch('/api/goals');
    if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to fetch goals');
    }
    return await response.json();
}

export async function createGoal(title, description, category, target_date) {
    const response = await fetch('/api/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, category, target_date })
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to create goal');
    }
    return data;
}

export async function updateGoal(id, title, description, category, status, target_date, progress) {
    const response = await fetch(`/api/goals/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, category, status, target_date, progress })
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to update goal');
    }
    return data;
}

export async function deleteGoal(id) {
    const response = await fetch(`/api/goals/${id}`, { method: 'DELETE' });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to delete goal');
    }
    return data;
}

export async function addTask(goalId, title) {
    const response = await fetch(`/api/goals/${goalId}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title })
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to add task');
    }
    return data;
}

export async function toggleTask(taskId, completed) {
    const response = await fetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed })
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to toggle task');
    }
    return data;
}

export async function deleteTask(taskId) {
    const response = await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to delete task');
    }
    return data;
}

export async function logProgress(goalId, hoursSpent, notes, activityDate) {
    const response = await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            goal_id: goalId ? parseInt(goalId, 10) : null,
            hours_spent: parseFloat(hoursSpent),
            notes,
            activity_date: activityDate
        })
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to log progress');
    }
    return data;
}

export async function fetchRecommendations() {
    const response = await fetch('/api/recommendations');
    if (!response.ok) {
        throw new Error('Failed to fetch recommendations');
    }
    return await response.json();
}
