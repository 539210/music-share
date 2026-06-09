 """
 PostgreSQL migration guide:
 
 For production, replace SQLite with PostgreSQL:
 
 pip install psycopg2-binary
 
 Then update app.py:
 - Replace sqlite3.connect with psycopg2.connect
 - Add DATABASE_URL env variable support
 - For existing SQLite data, use `pgloader` to migrate
 
 Or use this minimal PostgreSQL adapter:
 """
 
 import os
 import psycopg2
 import psycopg2.extras
 
 def get_pg_db():
     url = os.environ.get('DATABASE_URL')
     if not url:
         return None
     conn = psycopg2.connect(url)
     conn.autocommit = True
     return conn
 
 def init_pg_db(conn):
     cur = conn.cursor()
     cur.execute(open('schema.sql').read())  # Create schema
     cur.close()
