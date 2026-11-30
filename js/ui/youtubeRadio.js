/**
 * Lakeside Radio & YouTube Music Jukebox Controller:
 * - Supports BOTH Built-in Offline Procedural Radio (Lo-fi / Acoustic / Nature)
 *   AND Live YouTube Playback (Search songs by name via /api/yt-search, paste ANY YouTube/Playlist URL,
 *   curated 24/7 Chill Presets, and Persistent Custom Playlist!)
 * - Minimizes cleanly into a tiny non-blocking Now-Playing bar while keeping YouTube audio playing smoothly!
 */

import { RADIO_STATIONS } from '../core/v3Systems.js?v=21';

export const YOUTUBE_PRESETS = Object.freeze([
  {
    videoId: 'jfKfPfyJRdk',
    title: 'Lofi Girl — Nhạc Chill Thư Giãn 24/7',
    author: 'Lofi Girl',
    duration: 'LIVE',
  },
  {
    videoId: 'lTRiuFIWV54',
    title: '1 A.M Study Session — Lo-fi Đêm Yên Tĩnh',
    author: 'Lofi Girl',
    duration: '1:01:13',
  },
  {
    videoId: 'rUxyKA_-grg',
    title: 'Peaceful Piano & Chill Beats Câu Cá Đêm',
    author: 'Lofi Girl',
    duration: 'LIVE',
  },
  {
    videoId: '4xDzrJKXOOY',
    title: 'Synthwave Radio — Đêm Sóng Biển & Cực Quang',
    author: 'Lofi Girl',
    duration: 'LIVE',
  },
]);

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const LIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;

/**
 * Extracts a validated YouTube videoId and/or playlist listId from any YouTube URL,
 * Shorts, Live, Music, Embed link, or raw 11-character ID.
 */
export function parseYouTubeUrl(rawInput) {
  const text = String(rawInput || '').trim();
  if (!text) return null;

  // Bare 11-character YouTube Video ID
  if (VIDEO_ID_RE.test(text)) {
    return {
      videoId: text,
      listId: null,
      thumbUrl: `https://i.ytimg.com/vi/${text}/mqdefault.jpg`,
    };
  }

  // Normalize missing protocol (e.g. "youtube.com/watch?v=..." or "youtu.be/...")
  let candidate = text;
  if (/^(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const u = new URL(candidate);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    let videoId = null;
    let listId = u.searchParams.get('list');
    if (listId && !LIST_ID_RE.test(listId)) listId = null;

    if (host === 'youtu.be') {
      const seg = u.pathname.split('/').filter(Boolean)[0] || '';
      if (VIDEO_ID_RE.test(seg)) videoId = seg;
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = u.searchParams.get('v');
      if (vParam && VIDEO_ID_RE.test(vParam)) {
        videoId = vParam;
      } else {
        const segs = u.pathname.split('/').filter(Boolean);
        if (segs.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(segs[0]) && VIDEO_ID_RE.test(segs[1])) {
          videoId = segs[1];
        }
      }
    }

    if (!videoId && !listId) return null;
    return {
      videoId,
      listId,
      thumbUrl: videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : null,
    };
  } catch (_) {
    return null;
  }
}

export function buildYouTubeEmbedUrl({ videoId = null, listId = null, autoplay = true } = {}) {
  const auto = autoplay ? '1' : '0';
  if (videoId && VIDEO_ID_RE.test(videoId)) {
    const params = new URLSearchParams({
      autoplay: auto,
      playsinline: '1',
      rel: '0',
      modestbranding: '1',
      enablejsapi: '1',
    });
    if (listId && LIST_ID_RE.test(listId)) {
      params.set('list', listId);
    } else {
      params.set('loop', '1');
      params.set('playlist', videoId);
    }
    return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
  }
  if (listId && LIST_ID_RE.test(listId)) {
    const params = new URLSearchParams({
      listType: 'playlist',
      list: listId,
      autoplay: auto,
      playsinline: '1',
      rel: '0',
      enablejsapi: '1',
    });
    return `https://www.youtube.com/embed/videoseries?${params.toString()}`;
  }
  return 'about:blank';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class YouTubeRadioController {
  constructor(elements, callbacks = {}) {
    this.el = elements;
    this.cb = callbacks;
    this.panelOpen = false;
    this.minimized = false;
    this.ytActive = false;
    this.currentTrack = null; // { videoId, listId, title, author }
    this.searchResults = [];
    this.searching = false;
    this.searchMessage = '';
    this._bindEvents();
  }

  _bindEvents() {
    this.el.btnRadioClose?.addEventListener('click', () => {
      this.closePanel();
    });
    this.el.btnRadioMinimize?.addEventListener('click', () => {
      this.setMinimized(!this.minimized);
    });
    this.el.btnRadioStop?.addEventListener('click', () => {
      this.stopAll();
    });
    this.el.btnRadioExpandMini?.addEventListener('click', () => {
      this.panelOpen = true;
      this.minimized = false;
      this._syncVisibility();
    });
    this.el.btnRadioStopMini?.addEventListener('click', () => {
      this.stopAll();
    });
    this.el.ytSearchForm?.addEventListener('submit', (e) => {
      e?.preventDefault?.();
      const q = (this.el.ytSearchInput?.value || '').trim();
      if (!q) return;
      this.handleQuery(q);
    });
  }

  isPlayingYouTube() {
    return Boolean(this.ytActive && this.currentTrack);
  }

  togglePanel() {
    if (this.panelOpen && !this.minimized) {
      if (this.ytActive) {
        this.setMinimized(true);
      } else {
        this.closePanel();
      }
    } else {
      this.panelOpen = true;
      this.minimized = false;
      this._syncVisibility();
      this.render();
      setTimeout(() => this.el.ytSearchInput?.focus?.(), 40);
    }
  }

  closePanel() {
    if (this.ytActive) {
      // Minimize instead of cutting off music unexpectedly (user can press Stop to halt playback!)
      this.setMinimized(true);
      return;
    }
    this.panelOpen = false;
    this.minimized = false;
    this._syncVisibility();
  }

  setMinimized(flag) {
    this.minimized = Boolean(flag);
    this._syncVisibility();
  }

  _syncVisibility() {
    const panel = this.el.radioPanel;
    if (!panel) return;
    const show = this.panelOpen || this.ytActive;
    panel.classList.toggle('hidden', !show);
    panel.classList.toggle('is-minimized', Boolean(this.minimized));
    if (this.el.btnRadioMinimize) {
      this.el.btnRadioMinimize.textContent = this.minimized ? '▢' : '−';
      this.el.btnRadioMinimize.title = this.minimized ? 'Mở rộng trình phát' : 'Thu gọn (vẫn phát nhạc nền)';
    }
    if (this.el.ytMiniNow) {
      const label = this.currentTrack
        ? `▶️ ${this.currentTrack.title}`
        : '📻 Radio Bờ Hồ';
      this.el.ytMiniNow.textContent = label;
    }
  }

  render() {
    const save = this.cb.getSave?.();
    const curOffline = this.ytActive ? 'youtube' : save?.settings?.radioStation || 'off';

    // 1) Render offline procedural stations strip
    if (this.el.radioOfflineStations) {
      this.el.radioOfflineStations.innerHTML = '';
      for (const st of RADIO_STATIONS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `filter-pill ${curOffline === st.id ? 'active' : ''}`;
        b.textContent = `${st.icon} ${st.name}`;
        b.addEventListener('click', () => {
          this.selectOfflineStation(st.id);
        });
        this.el.radioOfflineStations.appendChild(b);
      }
    }

    // 2) Update Now Playing status & iframe visibility
    if (this.el.ytPlayerWrap) {
      this.el.ytPlayerWrap.classList.toggle('hidden', !this.ytActive);
    }
    if (this.el.ytNowTitle) {
      this.el.ytNowTitle.textContent = this.currentTrack
        ? `▶️ Đang phát: ${this.currentTrack.title}${this.currentTrack.author ? ` · ${this.currentTrack.author}` : ''}`
        : '🎵 Tìm tên bài hát YouTube hoặc dán link bên dưới để nghe khi câu cá!';
    }
    if (this.el.btnRadioStop) {
      this.el.btnRadioStop.classList.toggle('hidden', !this.ytActive && curOffline === 'off');
    }

    // 3) Render live YouTube search results (if any)
    if (this.el.ytSearchResults) {
      const box = this.el.ytSearchResults;
      box.innerHTML = '';
      if (this.searching) {
        box.classList.remove('hidden');
        box.innerHTML = '<div class="yt-msg">🔍 Đang tìm bài hát trên YouTube...</div>';
      } else if (this.searchResults.length > 0) {
        box.classList.remove('hidden');
        for (const item of this.searchResults) {
          const row = this._buildTrackRow(item, { showSave: true, showDelete: false });
          box.appendChild(row);
        }
      } else if (this.searchMessage) {
        box.classList.remove('hidden');
        box.innerHTML = `<div class="yt-msg">${escapeHtml(this.searchMessage)}</div>`;
      } else {
        box.classList.add('hidden');
      }
    }

    // 4) Render Saved Playlist + Curated Presets
    if (this.el.ytPlaylist) {
      const listEl = this.el.ytPlaylist;
      listEl.innerHTML = '';
      const savedList = Array.isArray(save?.settings?.youtubePlaylist) ? save.settings.youtubePlaylist : [];

      if (savedList.length > 0) {
        const hSaved = document.createElement('div');
        hSaved.className = 'yt-list-head';
        hSaved.textContent = `⭐ Danh sách của bạn (${savedList.length})`;
        listEl.appendChild(hSaved);
        for (const item of savedList) {
          listEl.appendChild(this._buildTrackRow(item, { showSave: false, showDelete: true }));
        }
      }

      const hPreset = document.createElement('div');
      hPreset.className = 'yt-list-head';
      hPreset.textContent = '🎧 Kênh YouTube Gợi Ý Câu Cá Chill';
      listEl.appendChild(hPreset);
      for (const preset of YOUTUBE_PRESETS) {
        listEl.appendChild(this._buildTrackRow(preset, { showSave: true, showDelete: false }));
      }
    }

    this._syncVisibility();
  }

  _buildTrackRow(item, { showSave = false, showDelete = false } = {}) {
    const isPlaying =
      this.ytActive &&
      this.currentTrack &&
      ((item.videoId && this.currentTrack.videoId === item.videoId) ||
        (!item.videoId && item.listId && this.currentTrack.listId === item.listId));

    const row = document.createElement('div');
    row.className = `yt-track-row ${isPlaying ? 'is-playing' : ''}`;
    const thumb = item.thumbUrl || (item.videoId ? `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg` : '');
    row.innerHTML = `
      ${thumb ? `<img class="yt-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" />` : '<div class="yt-thumb yt-thumb-icon">🎵</div>'}
      <div class="yt-track-meta">
        <strong title="${escapeHtml(item.title)}">${escapeHtml(item.title || 'Bài hát YouTube')}</strong>
        <small>${escapeHtml(item.author || 'YouTube')}${item.duration ? ` · ${escapeHtml(item.duration)}` : ''}</small>
      </div>
      <div class="yt-track-btns">
        <button type="button" class="small-btn yt-play-btn">${isPlaying ? '🔊 Đang phát' : '▶ Phát'}</button>
        ${showSave ? '<button type="button" class="small-btn alt yt-save-btn" title="Lưu vào danh sách yêu thích">＋</button>' : ''}
        ${showDelete ? '<button type="button" class="small-btn alt yt-del-btn" title="Xóa khỏi danh sách">✕</button>' : ''}
      </div>
    `;
    row.querySelector('.yt-play-btn').addEventListener('click', () => this.playYouTubeTrack(item));
    row.querySelector('.yt-save-btn')?.addEventListener('click', () => this.saveToPlaylist(item));
    row.querySelector('.yt-del-btn')?.addEventListener('click', () => this.removeFromPlaylist(item));
    return row;
  }

  selectOfflineStation(stationId) {
    this.stopYouTube(false);
    this.cb.onSelectOfflineStation?.(stationId);
    this.render();
  }

  playYouTubeTrack(track) {
    if (!track || (!track.videoId && !track.listId)) return;
    const embedUrl = buildYouTubeEmbedUrl({ videoId: track.videoId, listId: track.listId, autoplay: true });
    this.ytActive = true;
    this.currentTrack = {
      videoId: track.videoId || null,
      listId: track.listId || null,
      title: track.title || (track.listId ? 'Playlist YouTube' : `YouTube (${track.videoId})`),
      author: track.author || 'YouTube',
      duration: track.duration || '',
    };
    if (this.el.ytIframe) {
      this.el.ytIframe.src = embedUrl;
    }
    this.panelOpen = true;
    this.cb.onYouTubeStateChange?.({ playing: true, track: this.currentTrack });
    this.render();
  }

  stopYouTube(notify = true) {
    const wasPlaying = this.ytActive;
    this.ytActive = false;
    this.currentTrack = null;
    if (this.el.ytIframe && this.el.ytIframe.src !== 'about:blank') {
      this.el.ytIframe.src = 'about:blank';
    }
    if (notify && wasPlaying) {
      this.cb.onYouTubeStateChange?.({ playing: false, track: null });
    }
  }

  stopAll() {
    this.stopYouTube(true);
    this.cb.onSelectOfflineStation?.('off');
    this.minimized = false;
    this.render();
  }

  saveToPlaylist(track) {
    const save = this.cb.getSave?.();
    if (!save?.settings) return;
    if (!Array.isArray(save.settings.youtubePlaylist)) save.settings.youtubePlaylist = [];
    const exists = save.settings.youtubePlaylist.some(
      (t) => (track.videoId && t.videoId === track.videoId) || (!track.videoId && track.listId && t.listId === track.listId)
    );
    if (exists) {
      this.cb.onNotice?.('⭐ Bài hát này đã có trong danh sách yêu thích của bạn!', 'normal');
      return;
    }
    save.settings.youtubePlaylist.unshift({
      videoId: track.videoId || null,
      listId: track.listId || null,
      title: String(track.title || 'Bài hát YouTube').slice(0, 80),
      author: String(track.author || 'YouTube').slice(0, 40),
      duration: String(track.duration || '').slice(0, 12),
    });
    if (save.settings.youtubePlaylist.length > 30) {
      save.settings.youtubePlaylist.length = 30;
    }
    this.cb.onPersist?.();
    this.cb.onNotice?.(`⭐ Đã lưu "${track.title || 'YouTube'}" vào danh sách Radio!`, 'gold');
    this.render();
  }

  removeFromPlaylist(track) {
    const save = this.cb.getSave?.();
    if (!Array.isArray(save?.settings?.youtubePlaylist)) return;
    save.settings.youtubePlaylist = save.settings.youtubePlaylist.filter(
      (t) => !((track.videoId && t.videoId === track.videoId) || (!track.videoId && track.listId && t.listId === track.listId))
    );
    this.cb.onPersist?.();
    this.render();
  }

  async handleQuery(rawInput) {
    const clean = String(rawInput || '').trim();
    if (!clean) return;

    // 1) Direct YouTube URL / Playlist / Video ID -> play instantly without needing backend search!
    const parsed = parseYouTubeUrl(clean);
    if (parsed) {
      this.searchResults = [];
      this.searchMessage = '';
      const track = {
        videoId: parsed.videoId,
        listId: parsed.listId,
        title: parsed.listId && !parsed.videoId ? `Playlist YouTube` : `YouTube · ${parsed.videoId}`,
        author: 'Link YouTube của bạn',
        thumbUrl: parsed.thumbUrl,
      };
      this.playYouTubeTrack(track);
      this.saveToPlaylist(track);
      if (this.el.ytSearchInput) this.el.ytSearchInput.value = '';
      return;
    }

    // 2) Song name search via our Node server `/api/yt-search?q=...`
    this.searching = true;
    this.searchResults = [];
    this.searchMessage = '';
    this.render();

    try {
      const apiBase = this.cb.getApiBaseUrl?.() || 'http://localhost:3000';
      const resp = await fetch(`${apiBase}/api/yt-search?q=${encodeURIComponent(clean)}`);
      const data = await resp.json();
      if (!resp.ok || !data?.ok || !Array.isArray(data.items) || data.items.length === 0) {
        this.searchMessage =
          data?.reason ||
          'Không tìm thấy kết quả — hãy thử từ khóa khác hoặc dán trực tiếp link YouTube (youtube.com / youtu.be)!';
      } else {
        this.searchResults = data.items;
      }
    } catch (_) {
      this.searchMessage =
        'Chưa kết nối server tìm kiếm — bạn có thể dán trực tiếp bất kỳ link YouTube nào (youtube.com / youtu.be) vào ô trên để phát ngay!';
    } finally {
      this.searching = false;
      this.render();
    }
  }
}
