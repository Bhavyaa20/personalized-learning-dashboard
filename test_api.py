import os
import unittest
import json
import sqlite3
import tempfile
from app import app
import backend.db as db

class LearningDashboardTestCase(unittest.TestCase):
    def setUp(self):
        # Create a temporary file for the SQLite database
        self.db_fd, self.temp_db_path = tempfile.mkstemp()
        db.DATABASE_PATH = self.temp_db_path
        
        # Configure app for testing
        app.config['TESTING'] = True
        app.config['SECRET_KEY'] = 'test-secret'
        self.client = app.test_client()
        
        # Initialize tables in temp database
        db.init_db()

    def tearDown(self):
        # Close file descriptor and delete temporary database file
        os.close(self.db_fd)
        os.unlink(self.temp_db_path)

    def test_auth_and_profile_flow(self):
        # 1. Try to fetch profile without log in (should fail with 401)
        res = self.client.get('/api/profile')
        self.assertEqual(res.status_code, 401)

        # 2. Sign up a new user
        signup_data = {
            'email': 'student@example.com',
            'password': 'Password123!',
            'full_name': 'Alice Student',
            'learning_focus': 'Web Development',
            'weekly_goal_hours': 15
        }
        res = self.client.post('/api/auth/signup', 
                               data=json.dumps(signup_data),
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)
        res_data = json.loads(res.data)
        self.assertTrue(res_data['success'])
        self.assertEqual(res_data['profile']['full_name'], 'Alice Student')

        # 3. Test check auth endpoint (should return authenticated)
        res = self.client.get('/api/auth/check')
        self.assertEqual(res.status_code, 200)
        res_data = json.loads(res.data)
        self.assertTrue(res_data['authenticated'])
        self.assertEqual(res_data['profile']['learning_focus'], 'Web Development')

        # 4. Update profile info
        update_data = {
            'full_name': 'Alice Updated',
            'learning_focus': 'Data Science',
            'weekly_goal_hours': 20,
            'avatar_url': 'http://example.com/avatar.png'
        }
        res = self.client.put('/api/profile',
                              data=json.dumps(update_data),
                              content_type='application/json')
        self.assertEqual(res.status_code, 200)
        res_data = json.loads(res.data)
        self.assertTrue(res_data['success'])

        # 5. Verify updated profile details
        res = self.client.get('/api/profile')
        self.assertEqual(res.status_code, 200)
        profile = json.loads(res.data)
        self.assertEqual(profile['full_name'], 'Alice Updated')
        self.assertEqual(profile['learning_focus'], 'Data Science')
        self.assertEqual(profile['weekly_goal_hours'], 20)

    def test_goals_tasks_and_progress_flow(self):
        # 1. Sign up user
        signup_data = {
            'email': 'bob@example.com',
            'password': 'SecurePassword!',
            'full_name': 'Bob Learner'
        }
        self.client.post('/api/auth/signup', 
                         data=json.dumps(signup_data),
                         content_type='application/json')

        # 2. Create learning goal
        goal_data = {
            'title': 'Learn Javascript ES6',
            'description': 'Master promises, async-await, arrays, and scopes',
            'category': 'Web Development',
            'target_date': '2026-08-30'
        }
        res = self.client.post('/api/goals',
                               data=json.dumps(goal_data),
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)
        goal = json.loads(res.data)
        self.assertEqual(goal['title'], 'Learn Javascript ES6')
        self.assertEqual(goal['progress'], 0)
        goal_id = goal['id']

        # 3. Add tasks to goal
        task_data = {'title': 'Read MDN Promises doc'}
        res = self.client.post(f'/api/goals/{goal_id}/tasks',
                               data=json.dumps(task_data),
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)
        task1 = json.loads(res.data)
        self.assertEqual(task1['title'], 'Read MDN Promises doc')
        self.assertEqual(task1['completed'], 0)

        task_data2 = {'title': 'Write async await script'}
        res = self.client.post(f'/api/goals/{goal_id}/tasks',
                               data=json.dumps(task_data2),
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)
        task2 = json.loads(res.data)

        # 4. Verify goal lists task & calculated progress is still 0
        res = self.client.get('/api/goals')
        goals = json.loads(res.data)
        self.assertEqual(len(goals), 1)
        self.assertEqual(len(goals[0]['tasks']), 2)
        self.assertEqual(goals[0]['progress'], 0)

        # 5. Toggle task 1 completed (progress should go to 50%)
        res = self.client.put(f"/api/tasks/{task1['id']}",
                              data=json.dumps({'completed': 1}),
                              content_type='application/json')
        self.assertEqual(res.status_code, 200)

        res = self.client.get('/api/goals')
        goals = json.loads(res.data)
        self.assertEqual(goals[0]['progress'], 50)
        self.assertEqual(goals[0]['status'], 'in_progress')

        # 6. Toggle task 2 completed (progress should go to 100%, status completed)
        res = self.client.put(f"/api/tasks/{task2['id']}",
                              data=json.dumps({'completed': 1}),
                              content_type='application/json')
        self.assertEqual(res.status_code, 200)

        res = self.client.get('/api/goals')
        goals = json.loads(res.data)
        self.assertEqual(goals[0]['progress'], 100)
        self.assertEqual(goals[0]['status'], 'completed')

        # 7. Log hours spent on that goal
        progress_data = {
            'goal_id': goal_id,
            'hours_spent': 4.5,
            'notes': 'Learned promises and async functions. Wrote sandbox tests.'
        }
        res = self.client.post('/api/progress',
                               data=json.dumps(progress_data),
                               content_type='application/json')
        self.assertEqual(res.status_code, 201)

        # 8. Query analytics
        res = self.client.get('/api/analytics')
        self.assertEqual(res.status_code, 200)
        analytics = json.loads(res.data)
        self.assertEqual(analytics['total_hours'], 4.5)
        self.assertEqual(analytics['goals_status']['completed'], 1)
        self.assertEqual(analytics['goals_status']['in_progress'], 0)
        self.assertEqual(analytics['category_hours']['Web Development'], 4.5)

if __name__ == '__main__':
    unittest.main()
