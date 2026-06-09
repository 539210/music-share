// ========== App State ==========
let currentUser = null;
let allGenres = [];
let currentPage = 'home';

// ========== Toast ==========
function showToast(msg, type = '') {
  const container = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateX(20px)'; el.style.transition = 'all 0.3s'; setTimeout(() => el.remove(), 300); }, 3000);
}

// ========== Router ==========
function navigate(path, pushState = true) {
  if (pushState) history.pushState({ path }, '', path);
  renderPage(path);
}

window.addEventListener('popstate', (e) => {
  renderPage(location.pathname);
});

document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-nav]');
  if (link) {
    e.preventDefault();
    navigate(link.getAttribute('href'));
  }
});

// ========== Page Renderer ==========
async function renderPage(path) {
  const container = document.getElementById('pageContainer');
  
  // Exit animation
  container.classList.add('page-exit');
  await new Promise(r => setTimeout(r, 200));
  container.classList.remove('page-exit');
  container.innerHTML = '<div class="spinner"></div>';
  container.classList.remove('page-transition');
  void container.offsetWidth;
  container.classList.add('page-transition');

  // Parse path
  const parts = path.split('/').filter(Boolean);
  const base = parts[0] || 'home';
  currentPage = base;

  // Update nav
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  const activeLink = document.querySelector(`.nav-link[href="/${base}"]`);
  if (activeLink) activeLink.classList.add('active');

  let html = '';
  try {
    switch (base) {
      case 'home': html = await renderHome(); break;
      case 'browse': html = await renderBrowse(parts[1]); break;
      case 'song': html = await renderSongDetail(parts[1]); break;
      case 'login': html = renderLogin(); break;
      case 'register': html = renderRegister(); break;
      case 'creator': html = await renderCreator(); break;
      case 'likes': html = await renderLikes(); break;
      case 'favorites': html = await renderFavorites(); break;
      case 'leaderboard': html = await renderLeaderboard(); break;
      case 'recommend': html = await renderRecommend(); break;
      case 'me': html = await renderProfile(); break;
      default: html = await renderHome(); break;
    }
  } catch (err) {
    html = `<div class="page-container"><div class="empty-state"><div class="empty-state-icon">!</div><div class="empty-state-title">出错了</div><div class="empty-state-desc">${err.message}</div></div></div>`;
  }

  container.innerHTML = html;
}

// ========== Auth ==========
async function checkAuth() {
  try {
    const data = await API.getMe();
    currentUser = data.user;
    updateAuthUI();
  } catch { currentUser = null; updateAuthUI(); }
}

function updateAuthUI() {
  const guest = document.getElementById('guestInfo');
  const logged = document.getElementById('userInfo');
  const creatorLink = document.getElementById('creatorNavLink');
  const avatar = document.getElementById('userAvatar');

  if (currentUser) {
    guest.style.display = 'none';
    logged.style.display = 'flex';
    avatar.textContent = currentUser.display_name.charAt(0).toUpperCase();
    creatorLink.style.display = currentUser.role === 'creator' ? '' : 'none';
  } else {
    guest.style.display = 'flex';
    logged.style.display = 'none';
    creatorLink.style.display = 'none';
  }
}

document.getElementById('logoutBtn').addEventListener('click', async () => {
  await API.logout();
  currentUser = null;
  updateAuthUI();
  navigate('/');
  showToast('已退出登录');
});

// ========== Utils ==========
function formatPlays(n) {
  if (n >= 10000) return (n / 10000).toFixed(1) + '万';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return n.toString();
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return bytes + 'B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + 'KB';
  return (bytes / 1048576).toFixed(1) + 'MB';
}

function getCoverHTML(song) {
  if (song.cover_path) return `<img src="/api/uploads/${song.cover_path}" alt="${song.title}">`;
  return `<div class="song-card-cover-placeholder">♪</div>`;
}

function getCoverImg(song) {
  if (song.cover_path) return `<img src="/api/uploads/${song.cover_path}" alt="${song.title}">`;
  return '♪';
}

function createSongCard(song, index) {
  return `
    <div class="song-card" data-song-id="${song.id}" onclick="playSongFromCard('${song.id}')">
      <div class="song-card-cover">
        ${getCoverHTML(song)}
        <div class="song-card-play">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        </div>
      </div>
      <div class="song-card-title" title="${song.title}">${song.title}</div>
      <div class="song-card-artist" title="${song.artist}">${song.artist}</div>
      <div class="song-card-meta">
        <span class="genre-tag">${song.genre}</span>
        <span>♥ ${formatPlays(song.plays)}</span>
      </div>
      <div class="song-card-actions">
        <button class="song-action-btn ${song.liked ? 'liked' : ''}" onclick="event.stopPropagation();toggleLike('${song.id}', this)" title="${song.liked ? '取消喜欢' : '喜欢'}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="${song.liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
        <button class="song-action-btn ${song.favorited ? 'favorited' : ''}" onclick="event.stopPropagation();toggleFavorite('${song.id}', this)" title="${song.favorited ? '取消收藏' : '收藏'}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="${song.favorited ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
        </button>
        <a href="/api/songs/${song.id}/download" class="song-action-btn" title="下载" onclick="event.stopPropagation()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        </a>
      </div>
    </div>
  `;
}

function createSongListItem(song, index) {
  return `
    <div class="song-list-item" onclick="playSongFromList('${song.id}')">
      <div class="song-list-index">${index}</div>
      <div class="song-list-cover">${getCoverImg(song)}</div>
      <div class="song-list-info">
        <div class="song-list-title">${song.title}</div>
        <div class="song-list-artist">${song.artist}</div>
      </div>
      <div class="song-list-genre">${song.genre}</div>
      <div class="song-list-plays">♥ ${formatPlays(song.plays)}</div>
      <div class="song-list-duration">${song.duration ? formatTime(song.duration) : '--:--'}</div>
      <div class="song-list-actions">
        <button class="song-action-btn ${song.liked ? 'liked' : ''}" onclick="event.stopPropagation();toggleLike('${song.id}', this)" title="${song.liked ? '取消喜欢' : '喜欢'}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="${song.liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>
        <button class="song-action-btn ${song.favorited ? 'favorited' : ''}" onclick="event.stopPropagation();toggleFavorite('${song.id}', this)" title="${song.favorited ? '取消收藏' : '收藏'}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="${song.favorited ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
        </button>
      </div>
    </div>
  `;
}

function formatTime(s) {
  if (!s || !isFinite(s)) return '--:--';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function renderSongGrid(songs) {
  if (!songs || songs.length === 0) {
    return `<div class="empty-state"><div class="empty-state-icon">🎵</div><div class="empty-state-title">暂无歌曲</div><div class="empty-state-desc">还没有歌曲，先去逛逛吧</div></div>`;
  }
  return `<div class="song-grid">${songs.map((s, i) => createSongCard(s, i + 1)).join('')}</div>`;
}

// ========== Page Actions ==========
async function playSongFromCard(songId) {
  const container = document.getElementById('pageContainer');
  const cards = container.querySelectorAll('.song-card');
  const songs = [];
  cards.forEach(c => {
    const sid = c.dataset.songId;
    if (sid) songs.push(sid);
  });
  try {
    const data = await API.getSong(songId);
    if (data.song) {
      player.play(data.song);
    }
  } catch { }
}

async function playSongFromList(songId) {
  try {
    const data = await API.getSong(songId);
    if (data.song) {
      player.play(data.song);
    }
  } catch { }
}

async function toggleLike(songId, btn) {
  if (!currentUser) { showToast('请先登录', 'error'); return; }
  try {
    const data = await API.toggleLike(songId);
    btn.classList.toggle('liked', data.liked);
    const svg = btn.querySelector('svg');
    svg.setAttribute('fill', data.liked ? 'currentColor' : 'none');
    showToast(data.liked ? '已添加喜欢' : '已取消喜欢');
  } catch (err) { showToast(err.message, 'error'); }
}

async function toggleFavorite(songId, btn) {
  if (!currentUser) { showToast('请先登录', 'error'); return; }
  try {
    const data = await API.toggleFavorite(songId);
    btn.classList.toggle('favorited', data.favorited);
    const svg = btn.querySelector('svg');
    svg.setAttribute('fill', data.favorited ? 'currentColor' : 'none');
    showToast(data.favorited ? '已添加收藏' : '已取消收藏');
  } catch (err) { showToast(err.message, 'error'); }
}

// ========== Page Renderers ==========
async function renderHome() {
  const [leaderboard, newest] = await Promise.all([
    API.getLeaderboard({ limit: 8 }),
    API.getSongs({ sort: 'newest', per_page: 8 })
  ]);

  return `
    <div class="hero-section">
      <div class="hero-bg"></div>
      <div class="hero-content" style="padding: 0 24px;">
        <h1 class="hero-title">
          发现你的<span>音乐之旅</span>
        </h1>
        <p class="hero-desc">在这里，创作者分享音乐，听众发现美好。探索各种类型的音乐，收藏你喜爱的旋律。</p>
        <div class="hero-actions">
          <a href="/browse" class="hero-btn hero-btn-primary" data-nav>开始探索</a>
          ${!currentUser ? `<a href="/register" class="hero-btn hero-btn-secondary" data-nav>加入我们</a>` : ''}
          ${currentUser?.role === 'creator' ? `<a href="/creator" class="hero-btn hero-btn-secondary" data-nav>上传音乐</a>` : ''}
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <div class="hero-stat-value" id="statSongs">0</div>
            <div class="hero-stat-label">音乐总数</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-value" id="statPlays">0</div>
            <div class="hero-stat-label">总播放量</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-value">22</div>
            <div class="hero-stat-label">音乐类型</div>
          </div>
        </div>
      </div>
    </div>
    <div class="page-container" style="padding-top: 0;">
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">热门排行</h2>
          <a href="/leaderboard" class="section-link" data-nav>查看全部 →</a>
        </div>
        ${renderSongGrid(leaderboard.songs)}
      </div>
      <div class="section">
        <div class="section-header">
          <h2 class="section-title">最新上传</h2>
          <a href="/browse" class="section-link" data-nav>查看全部 →</a>
        </div>
        ${renderSongGrid(newest.songs)}
      </div>
    </div>
  `;
}

async function renderBrowse() {
  const genres = await API.getGenres();
  const params = new URLSearchParams(location.search);
  const currentGenre = params.get('genre') || '';
  const currentSort = params.get('sort') || 'newest';
  const search = params.get('search') || '';

  const query = { sort: currentSort, page: 1, per_page: 20 };
  if (currentGenre) query.genre = currentGenre;
  if (search) query.search = search;
  const data = await API.getSongs(query);

  const genreChips = genres.genres.map(g =>
    `<button class="genre-chip ${g === currentGenre ? 'active' : ''}" onclick="filterByGenre('${g}')">${g}</button>`
  ).join('');

  return `
    <div class="page-container">
      <div class="page-header">
        <h1 class="page-title">发现音乐</h1>
        <p class="page-subtitle">探索各种类型的音乐，找到你的最爱</p>
      </div>
      <div class="flex items-center justify-between gap-8" style="flex-wrap:wrap;">
        <div class="search-bar" style="flex:1;min-width:200px;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" placeholder="搜索歌曲或歌手..." value="${search}" onkeydown="if(event.key==='enter'||event.key==='Enter')searchSongs(this.value)">
        </div>
        <select class="sort-select" onchange="changeSort(this.value)">
          <option value="newest" ${currentSort === 'newest' ? 'selected' : ''}>最新上传</option>
          <option value="plays" ${currentSort === 'plays' ? 'selected' : ''}>最多播放</option>
          <option value="downloads" ${currentSort === 'downloads' ? 'selected' : ''}>最多下载</option>
        </select>
      </div>
      <div class="genre-filter">
        <button class="genre-chip ${!currentGenre ? 'active' : ''}" onclick="filterByGenre('')">全部</button>
        ${genreChips}
      </div>
      ${renderSongGrid(data.songs)}
    </div>
  `;
}

async function renderSongDetail(id) {
  if (!id) { navigate('/browse'); return ''; }
  const data = await API.getSong(id);
  const song = data.song;
  if (!song) return '<div class="page-container"><div class="empty-state"><div class="empty-state-title">歌曲不存在</div></div></div>';

  return `
    <div class="page-container">
      <div class="song-detail">
        <div class="song-detail-cover">
          ${song.cover_path ? `<img src="/api/uploads/${song.cover_path}" alt="${song.title}">` : '♪'}
        </div>
        <div>
          <div class="song-detail-title">${song.title}</div>
          <div class="song-detail-artist">${song.artist}</div>
          <div class="song-detail-genre">${song.genre}</div>
          ${song.album ? `<div style="font-size:14px;color:var(--text-secondary);margin-bottom:8px;">专辑: ${song.album}</div>` : ''}
          <div class="song-detail-stats">
            <div class="song-detail-stat">播放 <strong>${formatPlays(song.plays)}</strong></div>
            <div class="song-detail-stat">下载 <strong>${song.downloads}</strong></div>
            <div class="song-detail-stat">大小 <strong>${formatFileSize(song.file_size)}</strong></div>
          </div>
          <div class="song-detail-actions">
            <button class="detail-btn detail-btn-primary" onclick="player.play(${JSON.stringify(song).replace(/"/g, "'")})">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
              立即播放
            </button>
            <button class="detail-btn detail-btn-secondary ${song.liked ? 'liked' : ''}" onclick="toggleLike('${song.id}', this)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="${song.liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              ${song.liked ? '已喜欢' : '喜欢'}
            </button>
            <button class="detail-btn detail-btn-secondary ${song.favorited ? 'favorited' : ''}" onclick="toggleFavorite('${song.id}', this)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="${song.favorited ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
              ${song.favorited ? '已收藏' : '收藏'}
            </button>
            <a href="/api/songs/${song.id}/download" class="detail-btn detail-btn-secondary">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              下载
            </a>
          </div>
          <div style="margin-top:24px;font-size:13px;color:var(--text-muted);">
            由 ${song.uploader_name} 上传
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderLogin() {
  if (currentUser) { navigate('/'); return ''; }
  return `
    <div class="page-container">
      <div class="form-container">
        <h2 class="form-title">欢迎回来</h2>
        <p class="form-subtitle">登录你的账号继续畅享音乐</p>
        <form onsubmit="handleLogin(event)">
          <div class="form-group">
            <label>用户名</label>
            <input class="form-input" id="loginUsername" type="text" placeholder="输入用户名" required>
          </div>
          <div class="form-group">
            <label>密码</label>
            <input class="form-input" id="loginPassword" type="password" placeholder="输入密码" required>
          </div>
          <div class="form-error" id="loginError"></div>
          <button class="form-btn" type="submit">登录</button>
        </form>
        <div class="form-footer">
          还没有账号？<a href="/register" data-nav>立即注册</a>
        </div>
      </div>
    </div>
  `;
}

function renderRegister() {
  if (currentUser) { navigate('/'); return ''; }
  return `
    <div class="page-container">
      <div class="form-container">
        <h2 class="form-title">创建账号</h2>
        <p class="form-subtitle">加入 MusicShare，开始你的音乐之旅</p>
        <form onsubmit="handleRegister(event)">
          <div class="form-toggle">
            <div class="form-toggle-btn active" data-role="listener" onclick="selectRole(this)">音乐听众</div>
            <div class="form-toggle-btn" data-role="creator" onclick="selectRole(this)">音乐创作者</div>
          </div>
          <input type="hidden" id="registerRole" value="listener">
          <div class="form-group">
            <label>用户名</label>
            <input class="form-input" id="registerUsername" type="text" placeholder="至少2个字符" required>
          </div>
          <div class="form-group">
            <label>显示名称</label>
            <input class="form-input" id="registerDisplay" type="text" placeholder="你的昵称（可选）">
          </div>
          <div class="form-group">
            <label>密码</label>
            <input class="form-input" id="registerPassword" type="password" placeholder="至少4个字符" required>
          </div>
          <div class="form-error" id="registerError"></div>
          <button class="form-btn" type="submit">注册</button>
        </form>
        <div class="form-footer">
          已有账号？<a href="/login" data-nav>立即登录</a>
        </div>
      </div>
    </div>
  `;
}

async function renderCreator() {
  if (!currentUser) { navigate('/login'); return ''; }
  if (currentUser.role !== 'creator') {
    return `<div class="page-container"><div class="empty-state"><div class="empty-state-icon">🔒</div><div class="empty-state-title">需要创作者权限</div><div class="empty-state-desc">请使用创作者账号登录</div></div></div>`;
  }

  const [stats, songs] = await Promise.all([
    API.getUserStats(currentUser.id),
    API.getUserSongs(currentUser.id)
  ]);
  const genres = await API.getGenres();

  const songRows = songs.songs.map(s => `
    <div class="song-list-item" style="cursor:default;">
      <div class="song-list-cover">${getCoverImg(s)}</div>
      <div class="song-list-info">
        <div class="song-list-title">${s.title}</div>
        <div class="song-list-artist">${s.artist}</div>
      </div>
      <div class="song-list-genre">${s.genre}</div>
      <div class="song-list-plays">♥ ${formatPlays(s.plays)}</div>
      <div class="song-list-actions">
        <button class="song-action-btn" style="color:var(--danger)" onclick="handleDeleteSong('${s.id}')" title="下架">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>
    </div>
  `).join('');

  return `
    <div class="page-container">
      <div class="page-header">
        <h1 class="page-title">创作者中心</h1>
        <p class="page-subtitle">管理你的音乐作品</p>
      </div>
      <div class="dashboard-grid">
        <div class="dashboard-card">
          <div class="dashboard-card-value" style="color:var(--accent-primary)">${stats.total_songs}</div>
          <div class="dashboard-card-label">作品数量</div>
        </div>
        <div class="dashboard-card">
          <div class="dashboard-card-value" style="color:var(--accent-secondary)">${formatPlays(stats.total_plays)}</div>
          <div class="dashboard-card-label">总播放量</div>
        </div>
        <div class="dashboard-card">
          <div class="dashboard-card-value" style="color:var(--accent-tertiary)">${stats.total_likes}</div>
          <div class="dashboard-card-label">获赞总数</div>
        </div>
      </div>

      <h2 style="font-size:20px;font-weight:600;margin-bottom:16px;">上传新音乐</h2>
      <div class="upload-form-container">
        <form id="uploadForm" onsubmit="handleUpload(event)">
          <div class="form-group">
            <label>歌曲标题 *</label>
            <input class="form-input" name="title" placeholder="输入歌曲标题" required>
          </div>
          <div class="form-group">
            <label>歌手 *</label>
            <input class="form-input" name="artist" placeholder="输入歌手名" required>
          </div>
          <div class="form-group">
            <label>专辑</label>
            <input class="form-input" name="album" placeholder="专辑名称（可选）">
          </div>
          <div class="form-group">
            <label>歌曲类型 *</label>
            <select class="form-input" name="genre" required>
              <option value="">选择类型</option>
              ${genres.genres.map(g => `<option value="${g}">${g}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>音频文件 * (MP3, WAV, FLAC, OGG, M4A)</label>
            <div class="upload-area" id="uploadArea" onclick="document.getElementById('audioFileInput').click()">
              <div class="upload-area-icon">🎵</div>
              <div class="upload-area-text">点击选择或拖拽音频文件到这里</div>
              <div class="upload-area-hint">支持 MP3, WAV, FLAC, OGG, M4A 格式，最大 50MB</div>
            </div>
            <input type="file" id="audioFileInput" name="audio_file" accept="audio/*" style="display:none" onchange="previewAudio(this)" required>
            <div class="upload-preview" id="audioPreview">
              <audio controls></audio>
            </div>
          </div>
          <div class="form-group">
            <label>封面图片（可选）</label>
            <input class="form-input" type="file" name="cover_image" accept="image/*">
          </div>
          <div class="form-error" id="uploadError"></div>
          <button class="form-btn" type="submit" id="uploadBtn">上传音乐</button>
        </form>
      </div>

      <h2 style="font-size:20px;font-weight:600;margin-bottom:16px;">我的作品</h2>
      ${songRows || '<div class="empty-state"><div class="empty-state-icon">🎵</div><div class="empty-state-title">还没有作品</div><div class="empty-state-desc">上传你的第一首音乐吧</div></div>'}
    </div>
  `;
}

async function renderLikes() {
  if (!currentUser) { navigate('/login'); return ''; }
  const data = await API.getUserLikes(currentUser.id);
  return `
    <div class="page-container">
      <div class="page-header">
        <h1 class="page-title">我喜欢</h1>
        <p class="page-subtitle">你喜欢的音乐都在这里</p>
      </div>
      ${renderSongGrid(data.songs)}
    </div>
  `;
}

async function renderFavorites() {
  if (!currentUser) { navigate('/login'); return ''; }
  const data = await API.getUserFavorites(currentUser.id);
  return `
    <div class="page-container">
      <div class="page-header">
        <h1 class="page-title">我的收藏</h1>
        <p class="page-subtitle">你收藏的音乐都在这里</p>
      </div>
      ${renderSongGrid(data.songs)}
    </div>
  `;
}

async function renderLeaderboard() {
  const params = new URLSearchParams(location.search);
  const genre = params.get('genre') || '';
  const data = await API.getLeaderboard({ genre, limit: 50 });
  const genres = await API.getGenres();

  const genreChips = `<button class="genre-chip ${!genre ? 'active' : ''}" onclick="leaderboardByGenre('')">全部</button>` +
    genres.genres.map(g => `<button class="genre-chip ${g === genre ? 'active' : ''}" onclick="leaderboardByGenre('${g}')">${g}</button>`).join('');

  return `
    <div class="page-container">
      <div class="page-header">
        <h1 class="page-title">音乐排行</h1>
        <p class="page-subtitle">按播放量排序的热门音乐</p>
      </div>
      <div class="genre-filter">${genreChips}</div>
      ${renderSongGrid(data.songs)}
    </div>
  `;
}

async function renderRecommend() {
  if (!currentUser) { navigate('/login'); return ''; }
  try {
    const data = await API.getRecommendations();
    let title = '个人推荐';
    let subtitle = '根据你的喜好为你推荐';
    if (data.genres && data.genres.length > 0) {
      subtitle = `根据你喜欢的 ${data.genres.join('、')} 类型推荐`;
    }
    return `
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title">${title}</h1>
          <p class="page-subtitle">${subtitle}</p>
        </div>
        ${renderSongGrid(data.songs)}
      </div>
    `;
  } catch {
    // fallback to popular
    const data = await API.getLeaderboard({ limit: 20 });
    return `
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title">热门推荐</h1>
          <p class="page-subtitle">登录后获取个性化推荐</p>
        </div>
        ${renderSongGrid(data.songs)}
      </div>
    `;
  }
}

async function renderProfile() {
  if (!currentUser) { navigate('/login'); return ''; }
  return `
    <div class="page-container">
      <div class="page-header">
        <h1 class="page-title">个人中心</h1>
      </div>
      <div style="max-width:500px;margin:0 auto;padding:32px;background:var(--bg-surface);border:1px solid var(--border-color);border-radius:var(--radius-lg);text-align:center;">
        <div style="width:80px;height:80px;border-radius:50%;background:var(--accent-gradient);display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:700;color:white;margin:0 auto 16px;">
          ${currentUser.display_name.charAt(0).toUpperCase()}
        </div>
        <div style="font-size:22px;font-weight:600;margin-bottom:4px;">${currentUser.display_name}</div>
        <div style="font-size:14px;color:var(--text-secondary);margin-bottom:16px;">@${currentUser.username}</div>
        <div style="display:inline-block;padding:4px 12px;border-radius:12px;background:rgba(99,102,241,0.15);color:var(--accent-primary);font-size:13px;font-weight:500;margin-bottom:8px;">
          ${currentUser.role === 'creator' ? '🎵 音乐创作者' : '👂 音乐听众'}
        </div>
        <div style="margin-top:24px;display:flex;gap:24px;justify-content:center;">
          <a href="/likes" class="detail-btn detail-btn-secondary" data-nav>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            我的喜欢
          </a>
          <a href="/favorites" class="detail-btn detail-btn-secondary" data-nav>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            我的收藏
          </a>
        </div>
      </div>
    </div>
  `;
}

// ========== Event Handlers ==========
function selectRole(el) {
  document.querySelectorAll('.form-toggle-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('registerRole').value = el.dataset.role;
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  btn.textContent = '登录中...';
  try {
    const data = await API.login({
      username: document.getElementById('loginUsername').value,
      password: document.getElementById('loginPassword').value
    });
    currentUser = data.user;
    updateAuthUI();
    navigate('/');
    showToast('登录成功');
  } catch (err) {
    const errEl = document.getElementById('loginError');
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  }
  btn.disabled = false;
  btn.textContent = '登录';
}

async function handleRegister(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  btn.disabled = true;
  btn.textContent = '注册中...';
  try {
    const data = await API.register({
      username: document.getElementById('registerUsername').value,
      password: document.getElementById('registerPassword').value,
      display_name: document.getElementById('registerDisplay').value,
      role: document.getElementById('registerRole').value
    });
    currentUser = data.user;
    updateAuthUI();
    navigate('/');
    showToast('注册成功');
  } catch (err) {
    const errEl = document.getElementById('registerError');
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  }
  btn.disabled = false;
  btn.textContent = '注册';
}

function previewAudio(input) {
  const preview = document.getElementById('audioPreview');
  const audio = preview.querySelector('audio');
  if (input.files && input.files[0]) {
    const url = URL.createObjectURL(input.files[0]);
    audio.src = url;
    preview.classList.add('show');
    const area = document.getElementById('uploadArea');
    area.querySelector('.upload-area-text').textContent = input.files[0].name;
    area.querySelector('.upload-area-icon').textContent = '🎵';
  }
}

async function handleUpload(e) {
  e.preventDefault();
  const btn = document.getElementById('uploadBtn');
  btn.disabled = true;
  btn.textContent = '上传中...';
  const form = document.getElementById('uploadForm');
  const fd = new FormData(form);
  try {
    const data = await API.uploadSong(fd);
    showToast('上传成功！', 'success');
    form.reset();
    document.getElementById('audioPreview').classList.remove('show');
    // Refresh the page
    navigate('/creator');
  } catch (err) {
    const errEl = document.getElementById('uploadError');
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  }
  btn.disabled = false;
  btn.textContent = '上传音乐';
}

async function handleDeleteSong(songId) {
  if (!confirm('确定要下架这首歌吗？')) return;
  try {
    await API.deleteSong(songId);
    showToast('下架成功', 'success');
    navigate('/creator');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function filterByGenre(genre) {
  const params = new URLSearchParams(location.search);
  if (genre) params.set('genre', genre);
  else params.delete('genre');
  navigate(`/browse?${params.toString()}`);
}

function changeSort(sort) {
  const params = new URLSearchParams(location.search);
  params.set('sort', sort);
  navigate(`/browse?${params.toString()}`);
}

function searchSongs(query) {
  const params = new URLSearchParams(location.search);
  if (query) params.set('search', query);
  else params.delete('search');
  navigate(`/browse?${params.toString()}`);
}

function leaderboardByGenre(genre) {
  const params = new URLSearchParams(location.search);
  if (genre) params.set('genre', genre);
  else params.delete('genre');
  navigate(`/leaderboard?${params.toString()}`);
}

// ========== Init ==========
async function init() {
  await checkAuth();
  const path = location.pathname + location.search;
  navigate(path, false);
}

init();
