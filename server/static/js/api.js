// API Client
const API = {
  base: '',
  async request(method, url, data) {
    const opts = {
      method,
      credentials: 'include',
      headers: {}
    };
    if (data instanceof FormData) {
      opts.body = data;
    } else if (data) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(data);
    }
    const res = await fetch(this.base + url, opts);
    const json = await res.json().catch(() => ({ error: '网络错误' }));
    if (!res.ok) throw new Error(json.error || '请求失败');
    return json;
  },
  get(url) { return this.request('GET', url); },
  post(url, data) { return this.request('POST', url, data); },
  del(url) { return this.request('DELETE', url); },

  // Auth
  register(data) { return this.post('/api/auth/register', data); },
  login(data) { return this.post('/api/auth/login', data); },
  logout() { return this.post('/api/auth/logout'); },
  getMe() { return this.get('/api/auth/me'); },

  // Songs
  getSongs(params) {
    const q = new URLSearchParams(params).toString();
    return this.get(`/api/songs?${q}`);
  },
  getSong(id) { return this.get(`/api/songs/${id}`); },
  uploadSong(formData) { return this.post('/api/songs', formData); },
  deleteSong(id) { return this.del(`/api/songs/${id}`); },
  recordPlay(id) { return this.post(`/api/songs/${id}/play`); },
  toggleLike(id) { return this.post(`/api/songs/${id}/like`); },
  toggleFavorite(id) { return this.post(`/api/songs/${id}/favorite`); },
  getDownloadUrl(id) { return `${this.base}/api/songs/${id}/download`; },

  // Users
  getUserLikes(id) { return this.get(`/api/users/${id}/likes`); },
  getUserFavorites(id) { return this.get(`/api/users/${id}/favorites`); },
  getUserStats(id) { return this.get(`/api/users/${id}/stats`); },
  getUserSongs(id) { return this.get(`/api/users/${id}/songs`); },

  // Stats
  getLeaderboard(params) {
    const q = new URLSearchParams(params).toString();
    return this.get(`/api/leaderboard?${q}`);
  },
  getRecommendations() { return this.get('/api/recommendations'); },
  getGenres() { return this.get('/api/genres'); }
};
