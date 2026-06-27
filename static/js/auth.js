/**
 * Auth Module
 * Handles session checks, login, signup, logout, and profile settings.
 */

export async function checkSession() {
    try {
        const response = await fetch('/api/auth/check');
        if (response.ok) {
            return await response.json();
        }
        return { authenticated: False };
    } catch (err) {
        console.error('Session check failed:', err);
        return { authenticated: false };
    }
}

export async function login(email, password) {
    const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Login failed');
    }
    return data;
}

export async function signup(email, password, full_name, learning_focus, weekly_goal_hours) {
    const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email,
            password,
            full_name,
            learning_focus,
            weekly_goal_hours: parseInt(weekly_goal_hours, 10)
        })
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Signup failed');
    }
    return data;
}

export async function logout() {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Logout failed');
    }
    return data;
}

export async function updateProfile(full_name, learning_focus, weekly_goal_hours, avatar_url) {
    const response = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            full_name,
            learning_focus,
            weekly_goal_hours: parseInt(weekly_goal_hours, 10),
            avatar_url
        })
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to update profile');
    }
    return data;
}

export async function getProfile() {
    const response = await fetch('/api/profile');
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error || 'Failed to load profile');
    }
    return data;
}
