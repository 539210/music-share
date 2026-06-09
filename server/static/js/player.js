// Audio Player Controller
class MusicPlayer {
  constructor() {
    this.audio = document.getElementById('audioPlayer');
    this.playBtn = document.getElementById('playBtn');
    this.playIcon = document.getElementById('playIcon');
    this.prevBtn = document.getElementById('prevBtn');
    this.nextBtn = document.getElementById('nextBtn');
    this.progressBar = document.getElementById('progressBar');
    this.progressFill = document.getElementById('progressFill');
    this.progressThumb = document.getElementById('progressThumb');
    this.currentTimeEl = document.getElementById('currentTime');
    this.totalTimeEl = document.getElementById('totalTime');
    this.volumeBar = document.getElementById('volumeBar');
    this.volumeFill = document.getElementById('volumeFill');
    this.volumeBtn = document.getElementById('volumeBtn');
    this.volumeSlider = document.getElementById('volumeSlider');
    this.playerBar = document.getElementById('playerBar');
    this.playerTitle = document.getElementById('playerTitle');
    this.playerArtist = document.getElementById('playerArtist');
    this.playerCover = document.getElementById('playerCover');

    this.playlist = [];
    this.currentIndex = -1;
    this.isPlaying = false;
    this.queue = [];

    this.setupEvents();
    this.audio.volume = 0.5;
    this.updateVolumeUI();
  }

  setupEvents() {
    this.playBtn.addEventListener('click', () => this.togglePlay());
    this.prevBtn.addEventListener('click', () => this.prev());
    this.nextBtn.addEventListener('click', () => this.next());

    this.progressBar.addEventListener('click', (e) => {
      const rect = this.progressBar.getBoundingClientRect();
      const pct = (e.clientX - rect.left) / rect.width;
      this.audio.currentTime = pct * this.audio.duration;
    });

    this.volumeBar.addEventListener('click', (e) => {
      const rect = this.volumeBar.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      this.audio.volume = pct;
      this.updateVolumeUI();
    });

    this.volumeBtn.addEventListener('click', () => {
      this.volumeSlider.classList.toggle('show');
    });

    this.audio.addEventListener('timeupdate', () => this.updateProgress());
    this.audio.addEventListener('loadedmetadata', () => this.updateTotalTime());
    this.audio.addEventListener('ended', () => this.next());
    this.audio.addEventListener('play', () => this.updatePlayState(true));
    this.audio.addEventListener('pause', () => this.updatePlayState(false));

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.player-extras')) {
        this.volumeSlider.classList.remove('show');
      }
    });
  }

  play(song) {
    if (!song) return;
    this.currentSong = song;
    const url = `/api/uploads/${song.file_path}`;
    
    if (this.audio.src !== window.location.origin + url) {
      this.audio.src = url;
    }
    
    this.playerTitle.textContent = song.title;
    this.playerArtist.textContent = song.artist;
    
    if (song.cover_path) {
      this.playerCover.innerHTML = `<img src="/api/uploads/${song.cover_path}" alt="${song.title}">`;
    } else {
      this.playerCover.innerHTML = '<div class="player-cover-placeholder">♪</div>';
    }
    
    this.playerBar.style.display = 'block';
    this.audio.play().catch(() => {});
    this.isPlaying = true;
    this.updatePlayState(true);
    
    API.recordPlay(song.id).catch(() => {});
  }

  playList(songs, index = 0, startPlaying = true) {
    this.playlist = songs;
    this.currentIndex = index;
    if (startPlaying && songs[index]) {
      this.play(songs[index]);
    }
  }

  togglePlay() {
    if (!this.currentSong) {
      const cards = document.querySelectorAll('.song-card');
      if (cards.length > 0) cards[0].click();
      return;
    }
    if (this.audio.paused) {
      this.audio.play().catch(() => {});
    } else {
      this.audio.pause();
    }
  }

  prev() {
    if (this.playlist.length === 0) return;
    this.currentIndex = (this.currentIndex - 1 + this.playlist.length) % this.playlist.length;
    this.play(this.playlist[this.currentIndex]);
  }

  next() {
    if (this.playlist.length === 0) return;
    this.currentIndex = (this.currentIndex + 1) % this.playlist.length;
    this.play(this.playlist[this.currentIndex]);
  }

  updatePlayState(playing) {
    this.isPlaying = playing;
    if (playing) {
      this.playIcon.innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>';
    } else {
      this.playIcon.innerHTML = '<path d="M8 5v14l11-7z"/>';
    }
  }

  updateProgress() {
    if (this.audio.duration) {
      const pct = (this.audio.currentTime / this.audio.duration) * 100;
      this.progressFill.style.width = `${pct}%`;
      this.currentTimeEl.textContent = this.formatTime(this.audio.currentTime);
    }
  }

  updateTotalTime() {
    this.totalTimeEl.textContent = this.formatTime(this.audio.duration);
  }

  updateVolumeUI() {
    this.volumeFill.style.width = `${this.audio.volume * 100}%`;
  }

  formatTime(seconds) {
    if (!seconds || !isFinite(seconds)) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }
}

const player = new MusicPlayer();
