import os, sqlite3, uuid, hashlib
from datetime import datetime
from flask import Flask, request, jsonify, send_from_directory, session, g
from flask_cors import CORS
from functools import wraps

app = Flask(__name__, static_folder='static', static_url_path='/static')
app.secret_key = os.environ.get('SECRET_KEY', 'music-share-dev-key')
app.config['UPLOAD_FOLDER'] = os.path.join(os.path.dirname(__file__), 'uploads')
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024

CORS(app, supports_credentials=True)
DB_PATH = os.path.join(os.path.dirname(__file__), 'music.db')
ALLOWED_AUDIO = {'mp3','wav','ogg','flac','m4a','aac'}
ALLOWED_IMAGES = {'jpg','jpeg','png','gif','webp'}
GENRES = ['Pop','Rock','Hip Hop','R&B','Electronic','Jazz','Classical','Folk','Country','Blues','Metal','Indie','Latin','Reggae','Soul','Funk','Punk','Alternative','K-pop','Ambient','Lo-fi','Other']

def get_db():
  if 'db' not in g:
      g.db = sqlite3.connect(DB_PATH)
      g.db.row_factory = sqlite3.Row
      g.db.execute("PRAGMA journal_mode=WAL")
      g.db.execute("PRAGMA foreign_keys=ON")
  return g.db

@app.teardown_appcontext
def close_db(e):
  db = g.pop('db', None)
  if db: db.close()

def init_db():
  db = get_db()
  db.executescript("""
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'listener',avatar_url TEXT DEFAULT '',created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS songs (id TEXT PRIMARY KEY,title TEXT NOT NULL,artist TEXT NOT NULL,album TEXT DEFAULT '',genre TEXT NOT NULL,file_path TEXT NOT NULL,file_size INTEGER DEFAULT 0,duration REAL DEFAULT 0,cover_path TEXT DEFAULT '',uploader_id TEXT NOT NULL,plays INTEGER DEFAULT 0,downloads INTEGER DEFAULT 0,is_active INTEGER DEFAULT 1,created_at TEXT NOT NULL,FOREIGN KEY (uploader_id) REFERENCES users(id));
      CREATE TABLE IF NOT EXISTS likes (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,song_id TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,song_id),FOREIGN KEY (user_id) REFERENCES users(id),FOREIGN KEY (song_id) REFERENCES songs(id));
      CREATE TABLE IF NOT EXISTS favorites (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,song_id TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,song_id),FOREIGN KEY (user_id) REFERENCES users(id),FOREIGN KEY (song_id) REFERENCES songs(id));
      CREATE TABLE IF NOT EXISTS play_history (id TEXT PRIMARY KEY,user_id TEXT,song_id TEXT NOT NULL,played_at TEXT NOT NULL,FOREIGN KEY (song_id) REFERENCES songs(id));
  """)
  db.commit()

def make_id(): return uuid.uuid4().hex[:12]
def hash_password(p): s=uuid.uuid4().hex[:8]; return s+':'+hashlib.sha256((s+p).encode()).hexdigest()
def check_password(p,h): s,v=h.split(':',1); return v==hashlib.sha256((s+p).encode()).hexdigest()

def login_required(f):
  @wraps(f)
  def d(*a,**k):
      if 'user_id' not in session: return jsonify({'error':'Please login first'}),401
      return f(*a,**k)
  return d

def creator_required(f):
  @wraps(f)
  def d(*a,**k):
      if 'user_id' not in session: return jsonify({'error':'Please login first'}),401
      db=get_db(); u=db.execute('SELECT role FROM users WHERE id=?',(session['user_id'],)).fetchone()
      if not u or u['role']!='creator': return jsonify({'error':'Creator access required'}),403
      return f(*a,**k)
  return d

def song_to_dict(s,u=None):
  if s is None: return None
  d=dict(s); d['liked']=d['favorited']=False
  if u:
      db=get_db()
      d['liked']=db.execute('SELECT 1 FROM likes WHERE user_id=? AND song_id=?',(u,d['id'])).fetchone() is not None
      d['favorited']=db.execute('SELECT 1 FROM favorites WHERE user_id=? AND song_id=?',(u,d['id'])).fetchone() is not None
  return d

@app.route('/api/auth/register',methods=['POST'])
def register():
  d=request.get_json(); u=d.get('username','').strip(); p=d.get('password',''); dn=d.get('display_name','').strip() or u; r=d.get('role','listener')
  if len(u)<2: return jsonify({'error':'Username too short'}),400
  if len(p)<4: return jsonify({'error':'Password too short'}),400
  if r not in ('listener','creator'): r='listener'
  db=get_db()
  if db.execute('SELECT 1 FROM users WHERE username=?',(u,)).fetchone(): return jsonify({'error':'Username exists'}),400
  uid=make_id()
  db.execute('INSERT INTO users(id,username,password_hash,display_name,role,created_at) VALUES(?,?,?,?,?,?)',(uid,u,hash_password(p),dn,r,datetime.now().isoformat()))
  db.commit(); session['user_id']=uid
  return jsonify({'message':'Registered','user':{'id':uid,'username':u,'display_name':dn,'role':r}})

@app.route('/api/auth/login',methods=['POST'])
def login():
  d=request.get_json(); u=d.get('username','').strip(); p=d.get('password','')
  db=get_db(); usr=db.execute('SELECT * FROM users WHERE username=?',(u,)).fetchone()
  if not usr or not check_password(p,usr['password_hash']): return jsonify({'error':'Invalid credentials'}),401
  session['user_id']=usr['id']
  return jsonify({'message':'Logged in','user':{'id':usr['id'],'username':usr['username'],'display_name':usr['display_name'],'role':usr['role'],'avatar_url':usr['avatar_url']}})

@app.route('/api/auth/logout',methods=['POST'])
def logout(): session.pop('user_id',None); return jsonify({'message':'Logged out'})

@app.route('/api/auth/me')
def get_me():
  if 'user_id' not in session: return jsonify({'user':None})
  db=get_db(); u=db.execute('SELECT id,username,display_name,role,avatar_url,created_at FROM users WHERE id=?',(session['user_id'],)).fetchone()
  return jsonify({'user':dict(u) if u else None})

@app.route('/api/songs',methods=['GET'])
def list_songs():
  db=get_db(); g=request.args.get('genre',''); s=request.args.get('sort','newest'); q=request.args.get('search','').strip(); p=int(request.args.get('page',1))
  pp=20; o=(p-1)*pp
  cond=['s.is_active=1']; param=[]
  if g and g in GENRES: cond.append('s.genre=?'); param.append(g)
  if q: cond.append('(s.title LIKE ? OR s.artist LIKE ?)'); param.extend([f'%{q}%',f'%{q}%'])
  wh=' AND '.join(cond); ord='s.created_at DESC'
  if s=='plays': ord='s.plays DESC'
  elif s=='downloads': ord='s.downloads DESC'
  elif s=='oldest': ord='s.created_at ASC'
  total=db.execute(f'SELECT COUNT(*) FROM songs s WHERE {wh}',param).fetchone()[0]
  songs=db.execute(f'SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id WHERE {wh} ORDER BY {ord} LIMIT ? OFFSET ?',param+[pp,o]).fetchall()
  uid=session.get('user_id')
  return jsonify({'songs':[song_to_dict(s,uid) for s in songs],'total':total,'page':p,'per_page':pp,'pages':(total+pp-1)//pp})

@app.route('/api/songs/<sid>')
def get_song(sid):
  db=get_db(); s=db.execute('SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id WHERE s.id=?',(sid,)).fetchone()
  if not s: return jsonify({'error':'Not found'}),404
  return jsonify({'song':song_to_dict(s,session.get('user_id'))})

@app.route('/api/songs',methods=['POST'])
@creator_required
def upload_song():
  t=request.form.get('title','').strip(); a=request.form.get('artist','').strip(); g=request.form.get('genre','').strip(); al=request.form.get('album','').strip()
  if not t: return jsonify({'error':'Title required'}),400
  if not a: return jsonify({'error':'Artist required'}),400
  if g not in GENRES: return jsonify({'error':'Invalid genre'}),400
  if 'audio_file' not in request.files: return jsonify({'error':'Audio file required'}),400
  af=request.files['audio_file']
  if af.filename=='': return jsonify({'error':'Select a file'}),400
  ext=af.filename.rsplit('.',1)[-1].lower() if '.' in af.filename else ''
  if ext not in ALLOWED_AUDIO: return jsonify({'error':f'Format not supported: {ext}'}),400
  sid=make_id(); afn=f'{sid}.{ext}'; ap=os.path.join(app.config['UPLOAD_FOLDER'],'music',afn); af.save(ap)
  cp=''
  if 'cover_image' in request.files:
      cv=request.files['cover_image']
      if cv.filename:
          ce=cv.filename.rsplit('.',1)[-1].lower() if '.' in cv.filename else ''
          if ce in ALLOWED_IMAGES: cfn=f'{sid}_cover.{ce}'; cp=f'uploads/covers/{cfn}'; cv.save(os.path.join(app.config['UPLOAD_FOLDER'],'covers',cfn))
  fs=os.path.getsize(ap)
  db=get_db()
  db.execute('INSERT INTO songs(id,title,artist,album,genre,file_path,file_size,cover_path,uploader_id,plays,downloads,created_at) VALUES(?,?,?,?,?,?,?,?,?,0,0,?)',(sid,t,a,al,g,f'uploads/music/{afn}',fs,cp,session['user_id'],datetime.now().isoformat()))
  db.commit()
  return jsonify({'message':'Uploaded','song_id':sid})

@app.route('/api/songs/<sid>',methods=['DELETE'])
@creator_required
def delete_song(sid):
  db=get_db(); s=db.execute('SELECT * FROM songs WHERE id=? AND uploader_id=?',(sid,session['user_id'])).fetchone()
  if not s: return jsonify({'error':'Not found'}),404
  db.execute('UPDATE songs SET is_active=0 WHERE id=?',(sid,)); db.commit()
  return jsonify({'message':'Removed'})

@app.route('/api/songs/<sid>/play',methods=['POST'])
def record_play(sid):
  db=get_db(); db.execute('UPDATE songs SET plays=plays+1 WHERE id=?',(sid,))
  db.execute('INSERT INTO play_history(id,user_id,song_id,played_at) VALUES(?,?,?,?)',(make_id(),session.get('user_id'),sid,datetime.now().isoformat()))
  db.commit(); s=db.execute('SELECT plays FROM songs WHERE id=?',(sid,)).fetchone()
  return jsonify({'plays':s['plays'] if s else 0})

@app.route('/api/songs/<sid>/like',methods=['POST'])
@login_required
def toggle_like(sid):
  db=get_db(); e=db.execute('SELECT id FROM likes WHERE user_id=? AND song_id=?',(session['user_id'],sid)).fetchone()
  if e: db.execute('DELETE FROM likes WHERE id=?',(e['id'],)); db.commit(); return jsonify({'liked':False,'message':'Unliked'})
  db.execute('INSERT INTO likes(id,user_id,song_id,created_at) VALUES(?,?,?,?)',(make_id(),session['user_id'],sid,datetime.now().isoformat())); db.commit()
  return jsonify({'liked':True,'message':'Liked'})

@app.route('/api/songs/<sid>/favorite',methods=['POST'])
@login_required
def toggle_favorite(sid):
  db=get_db(); e=db.execute('SELECT id FROM favorites WHERE user_id=? AND song_id=?',(session['user_id'],sid)).fetchone()
  if e: db.execute('DELETE FROM favorites WHERE id=?',(e['id'],)); db.commit(); return jsonify({'favorited':False,'message':'Unfavorited'})
  db.execute('INSERT INTO favorites(id,user_id,song_id,created_at) VALUES(?,?,?,?)',(make_id(),session['user_id'],sid,datetime.now().isoformat())); db.commit()
  return jsonify({'favorited':True,'message':'Favorited'})

@app.route('/api/songs/<sid>/download')
def download_song(sid):
  db=get_db(); s=db.execute('SELECT * FROM songs WHERE id=? AND is_active=1',(sid,)).fetchone()
  if not s: return jsonify({'error':'Not found'}),404
  db.execute('UPDATE songs SET downloads=downloads+1 WHERE id=?',(sid,)); db.commit()
  fp=os.path.join(os.path.dirname(__file__),s['file_path']); fn=f"{s['artist']} - {s['title']}.{s['file_path'].rsplit('.',1)[-1]}"
  return send_from_directory(os.path.dirname(fp),os.path.basename(fp),as_attachment=True,download_name=fn)

@app.route('/uploads/<path:fn>')
def serve_upload(fn): return send_from_directory(app.config['UPLOAD_FOLDER'],fn)

@app.route('/api/users/<uid>/likes')
def get_user_likes(uid):
  db=get_db()
  songs=db.execute('SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id JOIN likes l ON l.song_id=s.id WHERE l.user_id=? AND s.is_active=1 ORDER BY l.created_at DESC',(uid,)).fetchall()
  return jsonify({'songs':[song_to_dict(s,session.get('user_id')) for s in songs]})

@app.route('/api/users/<uid>/favorites')
def get_user_favorites(uid):
  db=get_db()
  songs=db.execute('SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id JOIN favorites f ON f.song_id=s.id WHERE f.user_id=? AND s.is_active=1 ORDER BY f.created_at DESC',(uid,)).fetchall()
  return jsonify({'songs':[song_to_dict(s,session.get('user_id')) for s in songs]})

@app.route('/api/users/<uid>/stats')
def get_user_stats(uid):
  db=get_db()
  return jsonify({
      'total_plays':db.execute('SELECT COALESCE(SUM(plays),0) FROM songs WHERE uploader_id=?',(uid,)).fetchone()[0],
      'total_songs':db.execute('SELECT COUNT(*) FROM songs WHERE uploader_id=? AND is_active=1',(uid,)).fetchone()[0],
      'total_likes':db.execute('SELECT COUNT(*) FROM likes l JOIN songs s ON l.song_id=s.id WHERE s.uploader_id=?',(uid,)).fetchone()[0]
  })

@app.route('/api/users/<uid>/songs')
def get_user_songs(uid):
  db=get_db()
  songs=db.execute('SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id WHERE s.uploader_id=? AND s.is_active=1 ORDER BY s.created_at DESC',(uid,)).fetchall()
  return jsonify({'songs':[song_to_dict(s,session.get('user_id')) for s in songs]})

@app.route('/api/leaderboard')
def get_leaderboard():
  db=get_db(); g=request.args.get('genre',''); l=int(request.args.get('limit',20))
  cond=['s.is_active=1']; param=[]
  if g and g in GENRES: cond.append('s.genre=?'); param.append(g)
  wh=' AND '.join(cond)
  songs=db.execute(f'SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id WHERE {wh} ORDER BY s.plays DESC LIMIT ?',param+[l]).fetchall()
  return jsonify({'songs':[song_to_dict(s,session.get('user_id')) for s in songs]})

@app.route('/api/recommendations')
@login_required
def get_recommendations():
  db=get_db(); uid=session['user_id']
  lg=db.execute('SELECT s.genre,COUNT(*) cnt FROM likes l JOIN songs s ON l.song_id=s.id WHERE l.user_id=? GROUP BY s.genre ORDER BY cnt DESC LIMIT 3',(uid,)).fetchall()
  if not lg:
      lg2=db.execute('SELECT s.genre,COUNT(*) cnt FROM play_history ph JOIN songs s ON ph.song_id=s.id WHERE ph.user_id=? GROUP BY s.genre ORDER BY cnt DESC LIMIT 3',(uid,)).fetchall()
      if not lg2:
          songs=db.execute('SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id WHERE s.is_active=1 ORDER BY s.plays DESC LIMIT 20').fetchall()
          return jsonify({'songs':[song_to_dict(s,uid) for s in songs],'reason':'popular'})
      lg=lg2
  gl=[g['genre'] for g in lg]; ph=','.join(['?']*len(gl))
  lids=db.execute('SELECT song_id FROM likes WHERE user_id=?',(uid,)).fetchall(); li=[s['song_id'] for s in lids]
  ex=''; ep=[]
  if li: ex=f'AND s.id NOT IN ({",".join(["?"]*len(li))})'; ep=li
  songs=db.execute(f'SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id WHERE s.genre IN ({ph}) AND s.is_active=1 {ex} ORDER BY s.plays DESC LIMIT 20',gl+ep).fetchall()
  if not songs: songs=db.execute('SELECT s.*,u.display_name uploader_name FROM songs s JOIN users u ON s.uploader_id=u.id WHERE s.is_active=1 ORDER BY s.plays DESC LIMIT 20').fetchall()
  return jsonify({'songs':[song_to_dict(s,uid) for s in songs],'genres':gl,'reason':'personalized'})

@app.route('/api/genres')
def get_genres(): return jsonify({'genres':GENRES})

@app.route('/',defaults={'path':''})
@app.route('/<path:path>')
def serve_frontend(path):
  if path=='' or not any(path.startswith(p) for p in ('api/','static/','uploads/')):
      return app.send_static_file('index.html')
  return jsonify({'error':'Not Found'}),404

@app.route('/api/health')
def health():
    return jsonify({'status':'ok','time':datetime.now().isoformat()})

if __name__=='__main__':
    with app.app_context(): init_db()
    import os
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_ENV') == 'development'
    if not debug:
        from waitress import serve
        print(f'Music Share Server (production) running on http://0.0.0.0:{port}')
        serve(app, host='0.0.0.0', port=port)
    else:
        print(f'Music Share Server (development) running on http://localhost:{port}')
        app.run(debug=True, host='0.0.0.0', port=port)
