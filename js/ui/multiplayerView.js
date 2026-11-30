/**
 * Multiplayer Hub UI (3 Tabs):
 * - 💬 Trò chuyện (Live room chat + catch feed + quick fishing cheers)
 * - 🏆 Bảng xếp hạng (Live room leaderboard by biggest catch & total catches)
 * - 👥 Phòng & Mời bạn (Change nickname, switch/create private room, copy invite link, online roster)
 */

import { WEATHER_META } from '../config/constants.js?v=21';
import { ITEMS_BY_ID } from '../config/gear.js?v=21';
import { ZONES_BY_ID } from '../config/zones.js?v=21';

const QUICK_CHEERS = [
  '🎣 Chúc cả hồ lên hàng khủng!',
  '🔥 Cá to quá, đỉnh thật!',
  '👏 Chúc mừng nhé!',
  '🎰 Quay số đổi ô thôi anh em!',
];

function formatTime(ts) {
  const d = new Date(ts || Date.now());
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export class MultiplayerView {
  constructor(elements, callbacks) {
    this.el = elements;
    this.cb = callbacks;
    this.activeTab = 'chat';
    this._bindEvents();
  }

  _bindEvents() {
    this.el.mpChatForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = (this.el.mpChatInput?.value || '').trim();
      if (!text) return;
      this.cb.onSendChat?.(text);
      if (this.el.mpChatInput) this.el.mpChatInput.value = '';
    });

    this.el.btnMpSaveName?.addEventListener('click', () => {
      const name = (this.el.mpNameInput?.value || '').trim();
      if (name) this.cb.onChangeName?.(name);
    });

    this.el.btnMpJoinRoom?.addEventListener('click', () => {
      const code = (this.el.mpRoomInput?.value || '').trim();
      this.cb.onSwitchRoom?.(code || 'PUBLIC');
    });

    this.el.btnMpPublicRoom?.addEventListener('click', () => {
      this.cb.onSwitchRoom?.('PUBLIC');
    });

    this.el.btnMpRandomRoom?.addEventListener('click', () => {
      const rand = `CAU${Math.floor(100 + Math.random() * 900)}`;
      if (this.el.mpRoomInput) this.el.mpRoomInput.value = rand;
      this.cb.onSwitchRoom?.(rand);
    });

    this.el.btnMpCopyInvite?.addEventListener('click', () => {
      this.cb.onCopyInvite?.();
    });

    this.el.btnMpReconnect?.addEventListener('click', () => {
      const custom = (this.el.mpServerInput?.value || '').trim();
      this.cb.onReconnect?.(custom);
    });

    this.el.btnMpMicToggle?.addEventListener('click', () => this.cb.onToggleMic?.());
    this.el.btnMpDeafenToggle?.addEventListener('click', () => this.cb.onToggleDeafen?.());
    this.el.btnMpStartTourn?.addEventListener('click', () => {
      const mode = this.el.mpTournMode?.value || 'heaviest';
      const durationMin = Number(this.el.mpTournDuration?.value) || 10;
      this.cb.onStartTournament?.({ mode, durationMin });
    });
    this.el.btnMpTriggerEvent?.addEventListener('click', () => this.cb.onTriggerWorldEvent?.());
    this.el.btnMpStartRaid?.addEventListener('click', () => this.cb.onStartRaid?.());
    this.el.btnMpStartBingo?.addEventListener('click', () => this.cb.onStartBingo?.());
    this.el.btnMpPostTrade?.addEventListener('click', () => {
      const val = this.el.mpTradeItemSelect?.value || '';
      const askCoins = Math.max(1, Math.round(Number(this.el.mpTradePriceInput?.value) || 30));
      if (!val) return;
      this.cb.onPostTrade?.(val, askCoins);
    });

    if (this.el.mpQuickCheers) {
      this.el.mpQuickCheers.innerHTML = '';
      for (const line of QUICK_CHEERS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'filter-pill mp-cheer-btn';
        b.textContent = line;
        b.addEventListener('click', () => this.cb.onSendChat?.(line));
        this.el.mpQuickCheers.appendChild(b);
      }
    }
  }

  render(mp, save, voice = null) {
    const online = mp.isOnline();
    const summary = mp.summary || { roomCode: mp.roomCode, onlineCount: 0, byZone: {}, members: [], leaderboard: [] };
    this._lastVoice = voice || this._lastVoice;

    // Header connection pill
    if (this.el.mpConnBadge) {
      this.el.mpConnBadge.className = `mp-conn-badge ${online ? 'is-online' : 'is-offline'}`;
      this.el.mpConnBadge.textContent = online
        ? `🟢 Trực tuyến · Phòng ${mp.roomCode} · ${summary.onlineCount || 1} cần thủ`
        : mp.connecting
        ? `🟡 Đang kết nối tới ${mp.activeUrl || 'ws://localhost:3000/ws'}...`
        : '⚪ Chế độ Offline (mở http://localhost:3000 hoặc bấm Kết nối lại)';
    }

    // Tabs
    const hasTourn = Boolean(mp.tournament);
    const tradeCount = (mp.trades || []).length;
    const tabs = [
      { id: 'chat', label: '💬 Trò chuyện' },
      { id: 'rank', label: `🏆 Xếp hạng (${summary.leaderboard?.length || 0})` },
      { id: 'tourn', label: hasTourn ? '🥇 Giải đấu (LIVE)' : '🥇 Giải đấu & Sự kiện' },
      { id: 'raid', label: mp.raidBoss && !mp.raidBoss.defeated ? '🐙 Raid & Bingo (LIVE)' : '🐙 Raid & Bingo' },
      { id: 'trade', label: `🏪 Chợ đổi đồ${tradeCount > 0 ? ` (${tradeCount})` : ''}` },
      { id: 'room', label: '🎙️ Phòng & Mic' },
    ];
    this.el.mpTabs.innerHTML = '';
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill ${this.activeTab === t.id ? 'active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.activeTab = t.id;
        this.render(mp, save, this._lastVoice);
      });
      this.el.mpTabs.appendChild(btn);
    }

    this.el.mpPaneChat?.classList.toggle('hidden', this.activeTab !== 'chat');
    this.el.mpPaneRank?.classList.toggle('hidden', this.activeTab !== 'rank');
    this.el.mpPaneTourn?.classList.toggle('hidden', this.activeTab !== 'tourn');
    this.el.mpPaneRaid?.classList.toggle('hidden', this.activeTab !== 'raid');
    this.el.mpPaneTrade?.classList.toggle('hidden', this.activeTab !== 'trade');
    this.el.mpPaneRoom?.classList.toggle('hidden', this.activeTab !== 'room');

    if (this.activeTab === 'chat') this._renderChat(mp);
    else if (this.activeTab === 'rank') this._renderLeaderboard(mp, summary);
    else if (this.activeTab === 'tourn') this._renderTournament(mp);
    else if (this.activeTab === 'raid') this._renderRaidAndBingo(mp);
    else if (this.activeTab === 'trade') this._renderTradeMarket(mp, save);
    else this._renderRoomPane(mp, save, summary, this._lastVoice);
  }

  _renderChat(mp) {
    const online = mp.isOnline();
    const list = this.el.mpChatList;
    if (!list) return;
    list.innerHTML = '';

    if (!online) {
      const note = document.createElement('div');
      note.className = 'mp-offline-box';
      const curOrigin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
      const wrongPortHint =
        curOrigin && !curOrigin.includes(':3000')
          ? `<p>💡 Bạn đang mở trang tại <code>${curOrigin}</code>. Hãy mở trực tiếp <a href="http://localhost:3000" target="_blank" rel="noopener" style="color:#42e0be;font-weight:700;">http://localhost:3000</a> hoặc bấm <strong>Kết nối lại</strong> bên dưới!</p>`
          : `<p>Hãy chắc chắn terminal đang chạy <code>node server.mjs</code> trong thư mục game rồi bấm <strong>Kết nối lại</strong>.</p>`;
      note.innerHTML = `
        <strong>${mp.connecting ? '🟡 Đang kết nối máy chủ Multiplayer...' : '⚪ Chưa kết nối máy chủ Multiplayer'}</strong>
        ${wrongPortHint}
        ${mp.lastErrorUrl ? `<p style="font-size:11.5px;opacity:0.78;">Địa chỉ vừa thử: <code>${mp.lastErrorUrl}</code></p>` : ''}
        <button type="button" class="primary-btn" style="margin-top:8px;padding:8px 18px;font-size:13px;">🔄 Kết nối lại ngay</button>
      `;
      note.querySelector('button').addEventListener('click', () => this.cb.onReconnect?.());
      list.appendChild(note);
    } else if (mp.chatLog.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = 'Chưa có tin nhắn nào. Gửi lời chào đến các cần thủ trong phòng nhé!';
      list.appendChild(empty);
    } else {
      for (const m of mp.chatLog) {
        const row = document.createElement('div');
        row.className = `mp-chat-row ${m.system ? 'is-system' : ''} ${m.highlight ? 'is-highlight' : ''}`;
        if (m.system) {
          row.innerHTML = `<span class="mp-chat-time">${formatTime(m.ts)}</span><span class="mp-chat-text"></span>`;
          row.querySelector('.mp-chat-text').textContent = m.text;
        } else {
          row.innerHTML = `
            <span class="mp-chat-time">${formatTime(m.ts)}</span>
            <strong class="mp-chat-author"></strong>
            <span class="mp-chat-spot"></span>
            <span class="mp-chat-text"></span>
          `;
          const author = row.querySelector('.mp-chat-author');
          author.textContent = m.name;
          author.style.color = m.color || '#38bdf8';
          row.querySelector('.mp-chat-spot').textContent = `[Ô #${m.spot || '?'}]`;
          row.querySelector('.mp-chat-text').textContent = m.text;
        }
        list.appendChild(row);
      }
      list.scrollTop = list.scrollHeight;
    }

    if (this.el.mpChatInput) this.el.mpChatInput.disabled = !online;
    if (this.el.btnMpChatSend) this.el.btnMpChatSend.disabled = !online;
  }

  _renderLeaderboard(mp, summary) {
    const grid = this.el.mpRankList;
    if (!grid) return;
    grid.innerHTML = '';

    const rows = summary.leaderboard || [];
    if (!mp.isOnline() || rows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = mp.isOnline()
        ? 'Chưa có dữ liệu xếp hạng trong phòng này.'
        : 'Kết nối máy chủ Multiplayer để xem bảng xếp hạng trực tiếp cùng bạn bè!';
      grid.appendChild(empty);
      return;
    }

    rows.forEach((p, idx) => {
      const zoneName = ZONES_BY_ID[p.zoneId]?.name || p.zoneId;
      const isMe = p.id === mp.playerId;
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
      const row = document.createElement('div');
      row.className = `mp-rank-row ${isMe ? 'is-me' : ''}`;
      row.innerHTML = `
        <span class="mp-rank-pos">${medal}</span>
        <span class="mp-rank-dot" style="background:${p.color || '#38bdf8'}"></span>
        <div class="mp-rank-main">
          <div class="mp-rank-name"></div>
          <div class="mp-rank-loc"></div>
        </div>
        <div class="mp-member-actions"></div>
        <div class="mp-rank-stats">
          <strong>${p.bestWeightKg > 0 ? `${p.bestWeightKg} kg` : '—'}</strong>
          <span>${p.bestFishName || `${p.catches} con`}</span>
        </div>
      `;
      row.querySelector('.mp-rank-name').textContent = `${p.title ? `[${p.title}] ` : ''}${p.name}${isMe ? ' (Bạn)' : ''}`;
      row.querySelector('.mp-rank-loc').textContent = `${zoneName} · Ô #${p.spot} · Đã câu ${p.catches} con`;
      const act = row.querySelector('.mp-member-actions');
      if (!isMe) {
        const giftBtn = document.createElement('button');
        giftBtn.type = 'button';
        giftBtn.className = 'mp-voice-mute-btn';
        giftBtn.textContent = '🎁 Quà';
        giftBtn.addEventListener('click', () => this.cb.onSendGift?.(p.id, p.name));
        act.appendChild(giftBtn);

        const aqBtn = document.createElement('button');
        aqBtn.type = 'button';
        aqBtn.className = 'mp-voice-mute-btn';
        aqBtn.textContent = '🐠 Bể';
        aqBtn.addEventListener('click', () => this.cb.onViewAquarium?.(p.id, p.name));
        act.appendChild(aqBtn);
      }
      grid.appendChild(row);
    });
  }

  refreshTournamentTick(mp) {
    if (this.activeTab === 'tourn' && mp?.tournament) {
      this._renderTournament(mp);
    }
  }

  _renderTournament(mp) {
    // Active Synchronized World Event header inside Tournament & Events tab
    if (this.el.mpEventInfo) {
      const ev = mp.worldEvent;
      if (ev && Date.now() < ev.endsAt) {
        const rem = Math.max(0, Math.ceil((ev.endsAt - Date.now()) / 1000));
        const mm = String(Math.floor(rem / 60)).padStart(2, '0');
        const ss = String(rem % 60).padStart(2, '0');
        this.el.mpEventInfo.innerHTML = `<strong>${ev.icon} ${ev.title}</strong> · ${ev.zoneName} (⏱ ${mm}:${ss})<br><small style="color:#fde68a;">${ev.desc}</small>`;
      } else {
        this.el.mpEventInfo.textContent = '🔥 Chưa có sự kiện đang chạy — bấm nút bên phải để kích hoạt ngay tại hồ của bạn!';
      }
    }

    const t = mp.tournament;
    const statusBox = this.el.mpTournStatus;
    const list = this.el.mpTournStandings;
    if (!statusBox || !list) return;

    if (this.el.mpTournSetup) {
      this.el.mpTournSetup.classList.toggle('hidden', Boolean(t));
    }
    if (this.el.btnMpStartTourn) {
      this.el.btnMpStartTourn.disabled = !mp.isOnline() || Boolean(t);
    }

    list.innerHTML = '';
    if (!t) {
      statusBox.innerHTML = mp.isOnline()
        ? '<strong>🥇 Chưa có giải đấu đang diễn ra</strong><span>Chọn thể thức & thời lượng (5 / 10 / 15 phút) bên dưới để khởi tranh ngay trong phòng — tự trao thưởng: 🥇 +250 xu · 🥈 +120 xu · 🥉 +60 xu!</span>'
        : '<strong>⚪ Chưa kết nối máy chủ Multiplayer</strong><span>Hãy chạy <code>node server.mjs</code> và mở <code>http://localhost:3000</code> để mở Giải đấu câu cá cùng bạn bè (thưởng 🥇 +250 / 🥈 +120 / 🥉 +60 xu).</span>';
      if (!mp.isOnline()) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'small-btn';
        btn.style.alignSelf = 'flex-start';
        btn.style.marginTop = '6px';
        btn.textContent = '🔄 Kết nối lại ngay';
        btn.addEventListener('click', () => this.cb.onReconnect?.());
        statusBox.appendChild(btn);
      }
      return;
    }

    const rem = Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000));
    const mm = String(Math.floor(rem / 60)).padStart(2, '0');
    const ss = String(rem % 60).padStart(2, '0');
    statusBox.innerHTML = `
      <strong>🏆 ĐANG TRANH TÀI: ${t.modeLabel}</strong>
      <span>⏱ Còn lại: <strong>${mm}:${ss}</strong> · Khởi xướng bởi ${t.startedBy} · Phần thưởng: 🥇 250 / 🥈 120 / 🥉 60 xu</span>
    `;

    const rows = t.standings || [];
    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = 'Chưa có cần thủ nào ghi điểm. Quăng cần ngay để dẫn đầu bảng!';
      list.appendChild(empty);
      return;
    }
    rows.forEach((p, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
      const row = document.createElement('div');
      row.className = `mp-rank-row ${p.id === mp.playerId ? 'is-me' : ''}`;
      row.innerHTML = `
        <span class="mp-rank-pos">${medal}</span>
        <span class="mp-rank-dot" style="background:${p.color || '#38bdf8'}"></span>
        <div class="mp-rank-main">
          <div class="mp-rank-name"></div>
          <div class="mp-rank-loc"></div>
        </div>
        <div class="mp-rank-stats">
          <strong>${p.score} ${t.unit}</strong>
          <span>${p.bestFish || `${p.catches} con`}</span>
        </div>
      `;
      row.querySelector('.mp-rank-name').textContent = `${p.name}${p.id === mp.playerId ? ' (Bạn)' : ''}`;
      row.querySelector('.mp-rank-loc').textContent = `Đã ghi nhận ${p.catches} con cá`;
      list.appendChild(row);
    });
  }

  _renderTradeMarket(mp, save) {
    const sel = this.el.mpTradeItemSelect;
    const list = this.el.mpTradeList;
    if (!sel || !list) return;

    // Populate sellable items from player's Keepnet + spare bait/nest/food stock
    const prevVal = sel.value;
    sel.innerHTML = '';
    const opts = [];
    for (const f of save.keepnet || []) {
      opts.push({ val: `fish:${f.uid}`, label: `🐟 [Rọng] ${f.name} (${f.weightKg}kg)` });
    }
    for (const [cat, map, icon] of [
      ['bait', save.baitStock, '🪱'],
      ['nest', save.nestStock, '🌾'],
      ['food', save.foodStock, '🍱'],
    ]) {
      for (const [id, qty] of Object.entries(map || {})) {
        if (qty > 0 && ITEMS_BY_ID[id]) {
          opts.push({ val: `${cat}:${id}`, label: `${icon} ${ITEMS_BY_ID[id].name} (còn ×${qty})` });
        }
      }
    }
    if (opts.length === 0) {
      const o = document.createElement('option');
      o.value = '';
      o.textContent = 'Không có cá trong Rọng hay mồi/đồ dự trữ để đăng bán';
      sel.appendChild(o);
    } else {
      for (const item of opts) {
        const o = document.createElement('option');
        o.value = item.val;
        o.textContent = item.label;
        sel.appendChild(o);
      }
      if (opts.some((o) => o.val === prevVal)) sel.value = prevVal;
    }

    if (this.el.btnMpPostTrade) {
      this.el.btnMpPostTrade.disabled = !mp.isOnline() || opts.length === 0;
    }

    list.innerHTML = '';
    if (!mp.isOnline()) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = 'Kết nối phòng trực tuyến để đăng bán cá trong rọng, mồi hiếm & trao đổi đồ với bạn bè!';
      list.appendChild(empty);
      return;
    }

    const trades = mp.trades || [];
    if (trades.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = 'Chợ đổi đồ trong phòng chưa có tin nào. Chọn vật phẩm hoặc cá phía trên rồi bấm "📤 Đăng bán"!';
      list.appendChild(empty);
      return;
    }

    for (const tr of trades) {
      const isMine = tr.sellerId === mp.playerId;
      const canBuy = !isMine && (save.coins || 0) >= tr.askCoins;
      const row = document.createElement('div');
      row.className = `mp-rank-row ${isMine ? 'is-me' : ''}`;
      row.innerHTML = `
        <span class="mp-rank-dot" style="background:${tr.sellerColor || '#38bdf8'}"></span>
        <div class="mp-rank-main">
          <div class="mp-rank-name">${tr.qty} × ${tr.itemName}</div>
          <div class="mp-rank-loc">Người bán: ${tr.sellerName}${isMine ? ' (Bạn)' : ''}</div>
        </div>
        <div class="mp-rank-stats" style="margin-right:8px;">
          <strong>🪙 ${tr.askCoins.toLocaleString('vi-VN')} xu</strong>
        </div>
        <button type="button" class="small-btn ${isMine ? 'alt' : ''}" ${!isMine && !canBuy ? 'disabled' : ''}>
          ${isMine ? '✕ Thu hồi' : canBuy ? '🤝 Mua ngay' : 'Thiếu xu'}
        </button>
      `;
      const btn = row.querySelector('button');
      if (isMine) btn.addEventListener('click', () => this.cb.onCancelTrade?.(tr.id));
      else if (canBuy) btn.addEventListener('click', () => this.cb.onAcceptTrade?.(tr));
      list.appendChild(row);
    }
  }

  _renderRoomPane(mp, save, summary, voice) {
    if (this.el.mpNameInput && document.activeElement !== this.el.mpNameInput) {
      this.el.mpNameInput.value = save.settings.playerName || mp.name || '';
    }
    if (this.el.mpRoomInput && document.activeElement !== this.el.mpRoomInput) {
      this.el.mpRoomInput.value = mp.roomCode || 'PUBLIC';
    }
    if (this.el.mpInviteUrl) {
      this.el.mpInviteUrl.textContent = mp.getInviteUrl() || 'http://localhost:3000';
    }
    if (this.el.mpServerInput && document.activeElement !== this.el.mpServerInput) {
      this.el.mpServerInput.value = mp.customServerUrl || mp.activeUrl || 'ws://localhost:3000/ws';
    }

    // Room-synchronized world clock, weather & Fish Market seed indicator!
    if (this.el.mpWorldSyncInfo) {
      const w = mp.world || summary.world;
      if (mp.isOnline() && w) {
        const hrs = Number(w.timeHours || 7.75);
        const hh = String(Math.floor(hrs) % 24).padStart(2, '0');
        const mm = String(Math.floor((hrs % 1) * 60)).padStart(2, '0');
        const wMeta = WEATHER_META[w.weather] || WEATHER_META.clear;
        this.el.mpWorldSyncInfo.innerHTML = `
          <span class="inv-stat-chip">🌐 Đồng bộ phòng <strong>${mp.roomCode}</strong></span>
          <span class="inv-stat-chip">${wMeta.icon} ${wMeta.label} · 🕒 ${hh}:${mm}</span>
          <span class="inv-stat-chip">📈 Biểu giá Chợ cá chung <strong>#${w.marketSeed || 1}</strong></span>
        `;
      } else {
        this.el.mpWorldSyncInfo.innerHTML =
          '<span class="inv-stat-chip">⚪ Đang chạy giờ & thời tiết cục bộ — vào phòng Online để đồng bộ chung cả phòng</span>';
      }
    }

    // Voice master buttons + per-player mute, spot swap, gift & aquarium controls!
    const vState = voice ? voice.getState() : { micOn: false, deafened: false, speaking: false };
    if (this.el.btnMpMicToggle) {
      this.el.btnMpMicToggle.classList.toggle('is-on', vState.micOn);
      this.el.btnMpMicToggle.textContent = vState.micOn
        ? vState.speaking
          ? '🟢 Mic của bạn: ĐANG NÓI (U)'
          : '🎙️ Mic của bạn: Đang bật (U)'
        : '🎙️ Mic của bạn: Đang tắt (U)';
    }
    if (this.el.btnMpDeafenToggle) {
      this.el.btnMpDeafenToggle.classList.toggle('is-deafened', vState.deafened);
      this.el.btnMpDeafenToggle.textContent = vState.deafened
        ? '🔇 Loa phòng: ĐÃ TẮT — Không làm phiền (Y)'
        : '🔊 Loa phòng: Đang nghe mọi người (Y)';
    }
    if (this.el.mpVoiceRoster) {
      const members = summary.members || [];
      this.el.mpVoiceRoster.innerHTML = '';
      if (!mp.isOnline() || members.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'mp-voice-state-tag';
        empty.textContent =
          'Kết nối phòng trực tuyến để bật Mic, mời 🔄 Đổi ô, tặng 🎁 Quà, xem 🐠 Bể cá bạn bè và tắt tiếng riêng từng người.';
        this.el.mpVoiceRoster.appendChild(empty);
      } else {
        for (const m of members) {
          const isMe = m.id === mp.playerId;
          const effMic = isMe ? vState.micOn : Boolean(m.micOn);
          const effSpeaking = isMe ? vState.speaking : Boolean(m.speaking);
          const peerMuted = !isMe && Boolean(voice?.isPeerMuted(m.id));
          const row = document.createElement('div');
          row.className = `mp-voice-member ${effMic && effSpeaking ? 'is-speaking' : ''}`;

          const left = document.createElement('div');
          left.className = 'mp-voice-member-left';
          const statusLabel = effMic
            ? effSpeaking
              ? '🟢 Đang nói...'
              : '🎙️ Mic đang bật'
            : '🎙️ Mic tắt';
          left.innerHTML = `
            <span class="mp-rank-dot" style="background:${m.color || '#38bdf8'}"></span>
            <div>
              <div class="mp-voice-member-name"></div>
              <div class="mp-voice-state-tag ${effMic ? 'live' : ''}"></div>
            </div>
          `;
          left.querySelector('.mp-voice-member-name').textContent = `${m.title ? `[${m.title}] ` : ''}${m.name}${isMe ? ' (Bạn)' : ''} · Ô #${m.spot || '?'}`;
          left.querySelector('.mp-voice-state-tag').textContent = `${ZONES_BY_ID[m.zoneId]?.name || m.zoneId} · ${statusLabel}`;
          row.appendChild(left);

          const actions = document.createElement('div');
          actions.className = 'mp-member-actions';
          if (isMe) {
            const myAqBtn = document.createElement('button');
            myAqBtn.type = 'button';
            myAqBtn.className = 'mp-voice-mute-btn';
            myAqBtn.title = 'Mở Bể cá trưng bày của bạn';
            myAqBtn.textContent = `🐠 Bể của tôi (${save.aquarium?.length || 0})`;
            myAqBtn.addEventListener('click', () => this.cb.onViewOwnAquarium?.());
            actions.appendChild(myAqBtn);
          } else {
            if (m.zoneId === save.currentZone) {
              const swapBtn = document.createElement('button');
              swapBtn.type = 'button';
              swapBtn.className = 'mp-voice-mute-btn';
              swapBtn.title = `Mời đổi Ô #${m.spot}`;
              swapBtn.textContent = '🔄 Đổi ô';
              swapBtn.addEventListener('click', () => this.cb.onRequestSwap?.(m.id, m.name, m.spot));
              actions.appendChild(swapBtn);
            }

            const giftBtn = document.createElement('button');
            giftBtn.type = 'button';
            giftBtn.className = 'mp-voice-mute-btn';
            giftBtn.title = `Tặng mồi / ổ thính / đồ ăn cho ${m.name}`;
            giftBtn.textContent = '🎁 Quà';
            giftBtn.addEventListener('click', () => this.cb.onSendGift?.(m.id, m.name));
            actions.appendChild(giftBtn);

            const aqBtn = document.createElement('button');
            aqBtn.type = 'button';
            aqBtn.className = 'mp-voice-mute-btn';
            aqBtn.title = `Xem bể cá trưng bày của ${m.name}`;
            aqBtn.textContent = `🐠 Bể (${m.aqCount || 0})`;
            aqBtn.addEventListener('click', () => this.cb.onViewAquarium?.(m.id, m.name));
            actions.appendChild(aqBtn);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `mp-voice-mute-btn ${peerMuted ? 'muted' : ''}`;
            btn.dataset.mutePeerId = m.id;
            btn.textContent = peerMuted ? '🔇 Đã tắt tiếng' : '🔊 Tắt tiếng';
            btn.addEventListener('click', () => this.cb.onToggleMutePeer?.(m.id, m.name));
            actions.appendChild(btn);
          }
          row.appendChild(actions);
          this.el.mpVoiceRoster.appendChild(row);
        }

        if (members.length === 1) {
          const tip = document.createElement('div');
          tip.className = 'mp-voice-state-tag';
          tip.style.padding = '4px 2px 0';
          tip.textContent =
            '💡 Đang có 1 mình bạn trong phòng — mở thêm 1 tab http://localhost:3000 hoặc gửi link mời bên dưới cho bạn bè để hiện ngay các nút 🔄 Đổi ô, 🎁 Quà & 🐠 Xem bể cá!';
          this.el.mpVoiceRoster.appendChild(tip);
        }
      }
    }
    if (this.el.mpZoneRoster) {
      const entries = Object.entries(summary.byZone || {});
      this.el.mpZoneRoster.innerHTML = '';
      if (entries.length === 0) {
        const s = document.createElement('span');
        s.className = 'inv-stat-chip';
        s.textContent = 'Chưa có người chơi trực tuyến';
        this.el.mpZoneRoster.appendChild(s);
      } else {
        for (const [zId, cnt] of entries) {
          const chip = document.createElement('span');
          chip.className = 'inv-stat-chip';
          chip.innerHTML = `📍 ${ZONES_BY_ID[zId]?.name || zId}: <strong>${cnt} người</strong>`;
          this.el.mpZoneRoster.appendChild(chip);
        }
      }
    }
  }

  _renderRaidAndBingo(mp) {
    const raid = mp.raidBoss;
    if (this.el.mpRaidStatus) {
      if (!raid || raid.defeated || Date.now() >= raid.endsAt) {
        this.el.mpRaidStatus.innerHTML = `<div class="mp-empty">Chưa có Raid Boss đang hoạt động — bấm Triệu Hồi để cùng cả phòng (hoặc chơi đơn) đánh Thủy Quái khổng lồ!</div>`;
      } else {
        const pct = Math.max(0, Math.min(100, Math.round((raid.hp / Math.max(1, raid.maxHp)) * 100)));
        const rem = Math.max(0, Math.ceil((raid.endsAt - Date.now()) / 1000));
        const topDmg = Object.entries(raid.contributors || {})
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([n, d]) => `${n}: ${Math.round(d)} ST`)
          .join(' · ');
        this.el.mpRaidStatus.innerHTML = `
          <div><strong>${raid.icon} ${raid.name}</strong> tại <strong>${raid.zoneName}</strong> · ⏱ ${rem}s</div>
          <div class="hub-quest-bar" style="margin:6px 0;"><div class="hub-quest-fill" style="width:${pct}%;background:#f43f5e;"></div></div>
          <div style="font-size:12px;color:#fda4af;">HP: ${Math.ceil(raid.hp)} / ${raid.maxHp} · Quăng câu vào vòng xoáy giữa hồ để gây sát thương! · Thưởng: 🪙 ${raid.rewardCoins} xu</div>
          ${topDmg ? `<div style="font-size:11.5px;color:#fde68a;margin-top:4px;">⚔️ Đóng góp: ${topDmg}</div>` : ''}
        `;
      }
    }

    const bingo = mp.bingo;
    if (this.el.mpBingoStatus) {
      this.el.mpBingoStatus.textContent = !bingo
        ? 'Chưa mở bảng Bingo 3×3 — bấm nút bên dưới để tạo bảng 9 loài cá!'
        : bingo.won
        ? `🎉 BINGO! ${bingo.winnerName} đã chiến thắng (+${bingo.rewardCoins} xu)! Mở ván mới ngay!`
        : `🎲 Đang thi Bingo tại ${bingo.zoneName} — câu đủ 1 hàng ngang / dọc / chéo để thắng +${bingo.rewardCoins} xu!`;
    }
    if (this.el.mpBingoGrid) {
      this.el.mpBingoGrid.innerHTML = '';
      if (bingo?.cells) {
        for (const c of bingo.cells) {
          const cell = document.createElement('div');
          const inWin = Boolean(bingo.winLine?.includes(c.idx));
          cell.className = `bingo-cell ${c.marked ? 'is-marked' : ''} ${inWin ? 'is-win' : ''}`;
          cell.innerHTML = `
            <strong>${c.marked ? '✅ ' : ''}${c.name}</strong>
            <small>${c.marked ? c.markedBy || 'Đã câu' : c.rarity}</small>
          `;
          this.el.mpBingoGrid.appendChild(cell);
        }
      }
    }
  }
}
