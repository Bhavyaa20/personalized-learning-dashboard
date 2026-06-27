import os
import hashlib
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, session, g
from backend.db import get_db_connection, init_db

app = Flask(__name__, static_folder='static', static_url_path='')
app.secret_key = 'super-secret-key-personalized-learning-dashboard'

# Password hashing utilities using standard library hashlib
def hash_password(password: str) -> str:
    salt = os.urandom(16)
    pw_hash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
    return salt.hex() + ":" + pw_hash.hex()

def verify_password(stored_password_hash: str, password: str) -> bool:
    try:
        salt_hex, hash_hex = stored_password_hash.split(":")
        salt = bytes.fromhex(salt_hex)
        pw_hash = hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, 100000)
        return pw_hash.hex() == hash_hex
    except Exception:
        return False

# Middleware to secure routes
def login_required(f):
    from functools import wraps
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({'error': 'Unauthorized. Please login.'}), 401
        g.user_id = session['user_id']
        return f(*args, **kwargs)
    return decorated_function

# Serve static frontend
@app.route('/')
def index():
    return app.send_static_file('index.html')

# --- AUTHENTICATION ENDPOINTS ---

@app.route('/api/auth/signup', methods=['POST'])
def signup():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    full_name = data.get('full_name', '').strip()
    learning_focus = data.get('learning_focus', '').strip() or 'General'
    weekly_goal_hours = data.get('weekly_goal_hours', 10)

    if not email or not password or not full_name:
        return jsonify({'error': 'Email, password, and full name are required.'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM users WHERE email = ?", (email,))
        if cursor.fetchone():
            return jsonify({'error': 'An account with this email already exists.'}), 400

        pw_hash = hash_password(password)
        cursor.execute("INSERT INTO users (email, password_hash) VALUES (?, ?)", (email, pw_hash))
        user_id = cursor.lastrowid

        cursor.execute(
            "INSERT INTO profiles (user_id, full_name, learning_focus, weekly_goal_hours) VALUES (?, ?, ?, ?)",
            (user_id, full_name, learning_focus, weekly_goal_hours)
        )
        conn.commit()

        session['user_id'] = user_id
        return jsonify({
            'success': True,
            'user': {'id': user_id, 'email': email},
            'profile': {
                'full_name': full_name,
                'learning_focus': learning_focus,
                'weekly_goal_hours': weekly_goal_hours
            }
        }), 201
    except Exception as e:
        conn.rollback()
        return jsonify({'error': f'Database error: {str(e)}'}), 500
    finally:
        conn.close()

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not email or not password:
        return jsonify({'error': 'Email and password are required.'}), 400

    conn = get_db_connection()
    try:
        user = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not user or not verify_password(user['password_hash'], password):
            return jsonify({'error': 'Invalid email or password.'}), 401

        profile = conn.execute("SELECT * FROM profiles WHERE user_id = ?", (user['id'],)).fetchone()
        session['user_id'] = user['id']

        return jsonify({
            'success': True,
            'user': {'id': user['id'], 'email': user['email']},
            'profile': {
                'full_name': profile['full_name'],
                'learning_focus': profile['learning_focus'],
                'weekly_goal_hours': profile['weekly_goal_hours'],
                'avatar_url': profile['avatar_url']
            }
        })
    except Exception as e:
        return jsonify({'error': f'Database error: {str(e)}'}), 500
    finally:
        conn.close()

@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True, 'message': 'Logged out successfully.'})

@app.route('/api/auth/check', methods=['GET'])
def check_auth():
    if 'user_id' not in session:
        return jsonify({'authenticated': False}), 401
    
    conn = get_db_connection()
    try:
        user = conn.execute("SELECT id, email FROM users WHERE id = ?", (session['user_id'],)).fetchone()
        if not user:
            session.clear()
            return jsonify({'authenticated': False}), 401
            
        profile = conn.execute("SELECT * FROM profiles WHERE user_id = ?", (user['id'],)).fetchone()
        return jsonify({
            'authenticated': True,
            'user': {'id': user['id'], 'email': user['email']},
            'profile': {
                'full_name': profile['full_name'],
                'learning_focus': profile['learning_focus'],
                'weekly_goal_hours': profile['weekly_goal_hours'],
                'avatar_url': profile['avatar_url']
            }
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# --- PROFILE ENDPOINTS ---

@app.route('/api/profile', methods=['GET'])
@login_required
def get_profile():
    conn = get_db_connection()
    try:
        profile = conn.execute("SELECT * FROM profiles WHERE user_id = ?", (g.user_id,)).fetchone()
        if not profile:
            return jsonify({'error': 'Profile not found.'}), 404
        return jsonify(dict(profile))
    finally:
        conn.close()

@app.route('/api/profile', methods=['PUT'])
@login_required
def update_profile():
    data = request.get_json() or {}
    full_name = data.get('full_name', '').strip()
    learning_focus = data.get('learning_focus', '').strip()
    weekly_goal_hours = data.get('weekly_goal_hours', 10)
    avatar_url = data.get('avatar_url', '').strip()

    if not full_name:
        return jsonify({'error': 'Full name is required.'}), 400

    conn = get_db_connection()
    try:
        conn.execute(
            "UPDATE profiles SET full_name = ?, learning_focus = ?, weekly_goal_hours = ?, avatar_url = ? WHERE user_id = ?",
            (full_name, learning_focus, weekly_goal_hours, avatar_url, g.user_id)
        )
        conn.commit()
        return jsonify({'success': True, 'message': 'Profile updated successfully.'})
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# --- GOAL ENDPOINTS ---

def update_goal_progress_logic(conn, goal_id):
    """Utility to recalculate a goal's progress based on its tasks."""
    tasks = conn.execute("SELECT completed FROM tasks WHERE goal_id = ?", (goal_id,)).fetchall()
    if not tasks:
        return  # Keep existing progress if no tasks

    total = len(tasks)
    completed = sum(1 for t in tasks if t['completed'])
    progress = int((completed / total) * 100)
    
    # Auto-update status if 100% completed
    status = 'completed' if progress == 100 else 'in_progress'
    
    conn.execute("UPDATE goals SET progress = ?, status = ? WHERE id = ?", (progress, status, goal_id))

@app.route('/api/goals', methods=['GET'])
@login_required
def get_goals():
    conn = get_db_connection()
    try:
        goals = conn.execute("SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC", (g.user_id,)).fetchall()
        result = []
        for goal in goals:
            goal_dict = dict(goal)
            # Fetch tasks
            tasks = conn.execute("SELECT * FROM tasks WHERE goal_id = ? ORDER BY created_at ASC", (goal['id'],)).fetchall()
            goal_dict['tasks'] = [dict(t) for t in tasks]
            
            # Recalculate progress to ensure consistency
            if tasks:
                total = len(tasks)
                completed = sum(1 for t in tasks if t['completed'])
                progress = int((completed / total) * 100)
                if progress != goal_dict['progress']:
                    conn.execute("UPDATE goals SET progress = ? WHERE id = ?", (progress, goal['id']))
                    goal_dict['progress'] = progress
            result.append(goal_dict)
        conn.commit()
        return jsonify(result)
    finally:
        conn.close()

@app.route('/api/goals', methods=['POST'])
@login_required
def create_goal():
    data = request.get_json() or {}
    title = data.get('title', '').strip()
    description = data.get('description', '').strip()
    category = data.get('category', '').strip() or 'General'
    target_date = data.get('target_date', None)

    if not title:
        return jsonify({'error': 'Goal title is required.'}), 400

    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO goals (user_id, title, description, category, target_date, progress) VALUES (?, ?, ?, ?, ?, 0)",
            (g.user_id, title, description, category, target_date)
        )
        goal_id = cursor.lastrowid
        conn.commit()
        
        goal = conn.execute("SELECT * FROM goals WHERE id = ?", (goal_id,)).fetchone()
        goal_dict = dict(goal)
        goal_dict['tasks'] = []
        return jsonify(goal_dict), 201
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/goals/<int:goal_id>', methods=['PUT'])
@login_required
def update_goal(goal_id):
    data = request.get_json() or {}
    title = data.get('title', '').strip()
    description = data.get('description', '').strip()
    category = data.get('category', '').strip()
    status = data.get('status', 'in_progress')
    target_date = data.get('target_date', None)
    progress = data.get('progress', 0)

    if not title:
        return jsonify({'error': 'Goal title is required.'}), 400

    conn = get_db_connection()
    try:
        # Check ownership
        goal = conn.execute("SELECT user_id FROM goals WHERE id = ?", (goal_id,)).fetchone()
        if not goal or goal['user_id'] != g.user_id:
            return jsonify({'error': 'Goal not found or access denied.'}), 404

        conn.execute(
            "UPDATE goals SET title = ?, description = ?, category = ?, status = ?, target_date = ?, progress = ? WHERE id = ?",
            (title, description, category, status, target_date, progress, goal_id)
        )
        conn.commit()
        return jsonify({'success': True, 'message': 'Goal updated successfully.'})
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/goals/<int:goal_id>', methods=['DELETE'])
@login_required
def delete_goal(goal_id):
    conn = get_db_connection()
    try:
        # Check ownership
        goal = conn.execute("SELECT user_id FROM goals WHERE id = ?", (goal_id,)).fetchone()
        if not goal or goal['user_id'] != g.user_id:
            return jsonify({'error': 'Goal not found or access denied.'}), 404

        conn.execute("DELETE FROM goals WHERE id = ?", (goal_id,))
        conn.commit()
        return jsonify({'success': True, 'message': 'Goal deleted successfully.'})
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# --- TASK ENDPOINTS ---

@app.route('/api/goals/<int:goal_id>/tasks', methods=['POST'])
@login_required
def add_task(goal_id):
    data = request.get_json() or {}
    title = data.get('title', '').strip()

    if not title:
        return jsonify({'error': 'Task title is required.'}), 400

    conn = get_db_connection()
    try:
        # Check goal ownership
        goal = conn.execute("SELECT user_id FROM goals WHERE id = ?", (goal_id,)).fetchone()
        if not goal or goal['user_id'] != g.user_id:
            return jsonify({'error': 'Goal not found or access denied.'}), 404

        cursor = conn.cursor()
        cursor.execute("INSERT INTO tasks (goal_id, title, completed) VALUES (?, ?, 0)", (goal_id, title))
        task_id = cursor.lastrowid
        
        # Update goal progress
        update_goal_progress_logic(conn, goal_id)
        
        conn.commit()
        task = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        return jsonify(dict(task)), 201
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/tasks/<int:task_id>', methods=['PUT'])
@login_required
def toggle_task(task_id):
    data = request.get_json() or {}
    completed = data.get('completed', 0)

    conn = get_db_connection()
    try:
        # Verify task goal ownership
        task = conn.execute(
            "SELECT t.*, g.user_id FROM tasks t JOIN goals g ON t.goal_id = g.id WHERE t.id = ?", 
            (task_id,)
        ).fetchone()
        
        if not task or task['user_id'] != g.user_id:
            return jsonify({'error': 'Task not found or access denied.'}), 404

        conn.execute("UPDATE tasks SET completed = ? WHERE id = ?", (1 if completed else 0, task_id))
        
        # Recalculate goal progress
        update_goal_progress_logic(conn, task['goal_id'])
        
        conn.commit()
        return jsonify({'success': True, 'message': 'Task updated successfully.'})
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/api/tasks/<int:task_id>', methods=['DELETE'])
@login_required
def delete_task(task_id):
    conn = get_db_connection()
    try:
        # Verify task goal ownership
        task = conn.execute(
            "SELECT t.*, g.user_id FROM tasks t JOIN goals g ON t.goal_id = g.id WHERE t.id = ?", 
            (task_id,)
        ).fetchone()
        
        if not task or task['user_id'] != g.user_id:
            return jsonify({'error': 'Task not found or access denied.'}), 404

        conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        
        # Recalculate goal progress
        update_goal_progress_logic(conn, task['goal_id'])
        
        conn.commit()
        return jsonify({'success': True, 'message': 'Task deleted successfully.'})
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# --- PROGRESS LOG ENDPOINTS ---

@app.route('/api/progress', methods=['POST'])
@login_required
def log_progress():
    data = request.get_json() or {}
    goal_id = data.get('goal_id')
    hours_spent = data.get('hours_spent')
    notes = data.get('notes', '').strip()
    activity_date = data.get('activity_date', datetime.utcnow().strftime('%Y-%m-%d'))

    try:
        hours_spent = float(hours_spent)
        if hours_spent <= 0:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({'error': 'Hours spent must be a positive number.'}), 400

    conn = get_db_connection()
    try:
        # Check goal ownership if goal_id is provided
        if goal_id:
            goal = conn.execute("SELECT user_id FROM goals WHERE id = ?", (goal_id,)).fetchone()
            if not goal or goal['user_id'] != g.user_id:
                return jsonify({'error': 'Goal not found or access denied.'}), 404

        conn.execute(
            "INSERT INTO progress_logs (user_id, goal_id, hours_spent, activity_date, notes) VALUES (?, ?, ?, ?, ?)",
            (g.user_id, goal_id, hours_spent, activity_date, notes)
        )
        conn.commit()
        return jsonify({'success': True, 'message': 'Progress logged successfully.'}), 201
    except Exception as e:
        conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# --- ANALYTICS ENDPOINT ---

@app.route('/api/analytics', methods=['GET'])
@login_required
def get_analytics():
    conn = get_db_connection()
    try:
        # 1. Total hours spent
        total_hours_row = conn.execute(
            "SELECT SUM(hours_spent) as total FROM progress_logs WHERE user_id = ?", 
            (g.user_id,)
        ).fetchone()
        total_hours = total_hours_row['total'] or 0.0

        # 2. Weekly goal target vs actual (this week, Mon-Sun)
        profile = conn.execute("SELECT weekly_goal_hours FROM profiles WHERE user_id = ?", (g.user_id,)).fetchone()
        weekly_target = profile['weekly_goal_hours'] if profile else 10

        # Get logs for the last 7 days (including today)
        today = datetime.now().date()
        date_list = [today - timedelta(days=i) for i in range(6, -1, -1)]  # Last 7 days chronologically
        date_str_list = [d.strftime('%Y-%m-%d') for d in date_list]
        
        daily_hours = {d_str: 0.0 for d_str in date_str_list}
        logs = conn.execute(
            "SELECT activity_date, SUM(hours_spent) as sum_hours FROM progress_logs "
            "WHERE user_id = ? AND activity_date BETWEEN ? AND ? GROUP BY activity_date",
            (g.user_id, date_str_list[0], date_str_list[-1])
        ).fetchall()
        
        for log in logs:
            if log['activity_date'] in daily_hours:
                daily_hours[log['activity_date']] = log['sum_hours']

        # 3. Goals distribution
        goals = conn.execute("SELECT status, COUNT(*) as cnt FROM goals WHERE user_id = ? GROUP BY status", (g.user_id,)).fetchall()
        goals_status = {'completed': 0, 'in_progress': 0}
        for g_row in goals:
            if g_row['status'] == 'completed':
                goals_status['completed'] = g_row['cnt']
            elif g_row['status'] == 'in_progress':
                goals_status['in_progress'] = g_row['cnt']

        # 4. Hourly breakdown by Goal/Category
        categories_hours = {}
        cat_logs = conn.execute(
            "SELECT g.category, SUM(pl.hours_spent) as sum_hours "
            "FROM progress_logs pl "
            "LEFT JOIN goals g ON pl.goal_id = g.id "
            "WHERE pl.user_id = ? "
            "GROUP BY g.category", (g.user_id,)
        ).fetchall()
        for c_log in cat_logs:
            cat = c_log['category'] or 'General'
            categories_hours[cat] = c_log['sum_hours']

        return jsonify({
            'total_hours': total_hours,
            'weekly_target': weekly_target,
            'daily_hours_labels': [d.strftime('%a') for d in date_list],
            'daily_hours_values': [daily_hours[d] for d in date_str_list],
            'goals_status': goals_status,
            'category_hours': categories_hours
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# --- MOCK RECOMMENDATION ENDPOINT ---

MOCK_RESOURCES = [
    {
        'title': 'Interactive Python Fundamentals',
        'type': 'Course',
        'duration': '8 hours',
        'level': 'Beginner',
        'url': 'https://docs.python.org/3/tutorial/index.html',
        'tags': ['Python', 'Programming'],
        'description': 'Master the core structures of Python, loops, functions, and list comprehensions.'
    },
    {
        'title': 'Mastering modern CSS Layouts (Grid & Flexbox)',
        'type': 'Article',
        'duration': '15 min read',
        'level': 'Intermediate',
        'url': 'https://css-tricks.com',
        'tags': ['Design', 'Web Development', 'CSS'],
        'description': 'Deep dive into responsive modern grid patterns, subgrids, and flexible centering tricks.'
    },
    {
        'title': 'Deep Learning with PyTorch',
        'type': 'Video Series',
        'duration': '12 hours',
        'level': 'Advanced',
        'url': 'https://pytorch.org/tutorials/',
        'tags': ['Data Science', 'Programming', 'Machine Learning'],
        'description': 'Implement deep feedforward network layers, tensor logic, and optimization strategies.'
    },
    {
        'title': 'UX Principles for Technical Products',
        'type': 'Course',
        'duration': '3 hours',
        'level': 'Beginner',
        'url': 'https://www.nngroup.com/articles/',
        'tags': ['Design', 'UX'],
        'description': 'Learn how to architect clean visual models, layouts, and forms for dashboards and toolsets.'
    },
    {
        'title': 'Advanced SQL Queries & Analytics Functions',
        'type': 'Article',
        'duration': '25 min read',
        'level': 'Intermediate',
        'url': 'https://mode.com/sql-tutorial/',
        'tags': ['Data Science', 'Database', 'Programming'],
        'description': 'Understand SQL window functions, partition operations, and analytical query structures.'
    },
    {
        'title': 'Asynchronous Javascript & Event Loop',
        'type': 'Video',
        'duration': '45 mins',
        'level': 'Intermediate',
        'url': 'https://developer.mozilla.org/en-US/docs/Web/JavaScript',
        'tags': ['Web Development', 'Programming', 'Javascript'],
        'description': 'Unravel how the call stack, microtask queue, and browser APIs coordinate execution flow.'
    }
]

@app.route('/api/recommendations', methods=['GET'])
@login_required
def get_recommendations():
    conn = get_db_connection()
    try:
        profile = conn.execute("SELECT learning_focus FROM profiles WHERE user_id = ?", (g.user_id,)).fetchone()
        focus = profile['learning_focus'].lower() if (profile and profile['learning_focus']) else ''
        
        if not focus or focus == 'general':
            # Return general mixture
            return jsonify(MOCK_RESOURCES[:4])
            
        # Filter resources by matches on tags/description
        matched = []
        for r in MOCK_RESOURCES:
            matches_focus = False
            for tag in r['tags']:
                if tag.lower() in focus or focus in tag.lower():
                    matches_focus = True
            if focus in r['description'].lower() or focus in r['title'].lower():
                matches_focus = True
            if matches_focus:
                matched.append(r)
                
        # If no strict matches, return first 4 as fallback
        if not matched:
            matched = MOCK_RESOURCES[:4]
        return jsonify(matched)
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

if __name__ == '__main__':
    # Initialize DB schemas on start
    init_db()
    # Run server
    app.run(debug=True, port=5000)
