/**
 * Zero-Dependency Pure Node.js HTTP + RFC 6455 WebSocket Multiplayer Server
 * for "Nhịp Sóng Cần Câu" (works on localhost, LAN/Wi-Fi, Render, Railway, Fly.io).
 *
 * Run: `node server.mjs` (or `PORT=8080 node server.mjs`)
 *
 * Authoritative multiplayer features:
 * - Serves all game static files with proper MIME types and no-cache headers.
 * - Real-time WebSocket rooms (PUBLIC default or private ?room=CODE).
 * - Shared lake fish population per (room, zone) strictly conserving fixed totalFish!
 * - Non-overlapping 1..20 spot reservation & server-authoritative spot lottery spin.
 * - Real-time angler movement, rod/bobber sync, catch announcements, room chat & leaderboard.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  distributeLakeFish,
  getLakeSpotConfig,
  getSpotTier,
} from './js/core/spotLottery.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD_BYTES = 64 * 1024;
const AVATAR_COLORS = ['#38bdf8', '#f472b6', '#a78bfa', '#fb923c', '#34d399', '#facc15', '#fb7185', '#2dd4bf'];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

// ============================================================================
// RFC 6455 WebSocket Frame Encode / Decode (pure Node.js Buffer, zero deps!)
// ============================================================================
export function encodeWSFrame(opcode, payloadBuf) {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf || '', 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

export class WSConnection {
  constructor(socket, id) {
    this.socket = socket;
    this.id = id;
    this.alive = true;
    this.closed = false;
    this.buf = Buffer.alloc(0);
    this.fragOpcode = 0;
    this.fragChunks = [];
    this.handlers = { message: [], close: [] };

    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._emitClose());
    socket.on('error', () => this._emitClose());
  }

  on(ev, fn) {
    if (this.handlers[ev]) this.handlers[ev].push(fn);
  }

  sendJSON(obj) {
    if (this.closed || !this.socket.writable) return;
    try {
      const frame = encodeWSFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
      this.socket.write(frame);
    } catch (_) {
      this._emitClose();
    }
  }

  ping() {
    if (this.closed || !this.socket.writable) return;
    try {
      this.socket.write(encodeWSFrame(0x9, Buffer.alloc(0)));
    } catch (_) {
      this._emitClose();
    }
  }

  close(code = 1000) {
    if (this.closed) return;
    try {
      const payload = Buffer.alloc(2);
      payload.writeUInt16BE(code, 0);
      if (this.socket.writable) this.socket.write(encodeWSFrame(0x8, payload));
    } catch (_) {}
    try {
      this.socket.end();
    } catch (_) {}
    this._emitClose();
  }

  _emitClose() {
    if (this.closed) return;
    this.closed = true;
    for (const fn of this.handlers.close) {
      try { fn(); } catch (_) {}
    }
  }

  _onData(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    if (this.buf.length > MAX_PAYLOAD_BYTES * 2) {
      this.close(1009);
      return;
    }

    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buf.length < 4) return;
        payloadLen = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(MAX_PAYLOAD_BYTES)) {
          this.close(1009);
          return;
        }
        payloadLen = Number(big);
        offset = 10;
      }

      if (payloadLen > MAX_PAYLOAD_BYTES) {
        this.close(1009);
        return;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buf.length < offset + maskLen + payloadLen) return;

      const maskKey = masked ? this.buf.subarray(offset, offset + 4) : null;
      offset += maskLen;
      const raw = Buffer.from(this.buf.subarray(offset, offset + payloadLen));
      this.buf = this.buf.subarray(offset + payloadLen);

      if (masked && maskKey) {
        for (let i = 0; i < raw.length; i++) raw[i] ^= maskKey[i & 3];
      }

      if (opcode === 0x8) {
        this.close(1000);
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        if (!this.closed && this.socket.writable) {
          this.socket.write(encodeWSFrame(0xA, raw));
        }
        continue;
      }
      if (opcode === 0xA) {
        this.alive = true;
        continue;
      }

      if (opcode === 0x1 || opcode === 0x2) {
        this.fragOpcode = opcode;
        this.fragChunks = [raw];
      } else if (opcode === 0x0) {
        this.fragChunks.push(raw);
      } else {
        continue;
      }

      if (fin && this.fragOpcode === 0x1) {
        const text = Buffer.concat(this.fragChunks).toString('utf8');
        this.fragChunks = [];
        this.fragOpcode = 0;
        this.alive = true;
        for (const fn of this.handlers.message) {
          try { fn(text); } catch (_) {}
        }
      }
    }
  }
}

// ============================================================================
// Authoritative Multiplayer Room & Shared Lake State Manager
// ============================================================================
function cleanStr(s, maxLen, fallback = '') {
  if (typeof s !== 'string') return fallback;
  const trimmed = s.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
  return trimmed || fallback;
}

function cleanRoomCode(code) {
  const s = String(code || 'PUBLIC')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 14);
  return s || 'PUBLIC';
}

const TOURNAMENT_MODES = {
  heaviest:     { id: 'heaviest',     label: 'Con cá nặng nhất (kg)', unit: 'kg' },
  total_weight: { id: 'total_weight', label: 'Tổng cân nặng (kg)',    unit: 'kg' },
  count:        { id: 'count',        label: 'Tổng số cá câu được',   unit: 'con' },
};

const WEATHER_TRANSITIONS = {
  clear:    [['clear', 42], ['cloudy', 40], ['overcast', 14], ['rain', 4]],
  cloudy:   [['clear', 28], ['cloudy', 32], ['overcast', 26], ['rain', 12], ['storm', 2]],
  overcast: [['clear', 12], ['cloudy', 28], ['overcast', 24], ['rain', 28], ['storm', 8]],
  rain:     [['clear', 6],  ['cloudy', 24], ['overcast', 36], ['rain', 20], ['storm', 14]],
  storm:    [['cloudy', 16], ['overcast', 38], ['rain', 36], ['storm', 10]],
};

function pickNextWeather(cur) {
  const opts = WEATHER_TRANSITIONS[cur] || WEATHER_TRANSITIONS.clear;
  const total = opts.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of opts) {
    r -= w;
    if (r <= 0) return k;
  }
  return 'clear';
}

const WORLD_EVENT_TEMPLATES = [
  { id: 'ev_calm_carp',   zoneId: 'calm_lake',       zoneName: 'Hồ Tĩnh',            icon: '🔥', title: 'Đàn Cá Chép Khổng Lồ tụ đàn', desc: 'Hồ Tĩnh: +60% tốc độ cắn & ×1.8 cá hiếm tại vòng sáng vàng!', biteMult: 1.6, rarityMult: 1.8, coinMult: 1.2, treasureMult: 1.4 },
  { id: 'ev_sen_golden',  zoneId: 'stocked_pond',    zoneName: 'Hồ Sen Vàng',        icon: '✨', title: 'Giờ Vàng Sen Vàng',           desc: 'Hồ Sen Vàng: +50% giá trị xu & +55% tốc độ cắn!',             biteMult: 1.55, rarityMult: 1.5, coinMult: 1.5, treasureMult: 1.3 },
  { id: 'ev_river_run',   zoneId: 'river_bend',      zoneName: 'Khúc Sông',          icon: '🌊', title: 'Mùa Cá Ngược Dòng',           desc: 'Khúc Sông: +70% cá săn mồi cỡ lớn & tăng cơ hội Thủy Quái!', biteMult: 1.45, rarityMult: 1.85, coinMult: 1.25, treasureMult: 1.5 },
  { id: 'ev_stream_rush', zoneId: 'mountain_stream', zoneName: 'Suối Đầu Nguồn',     icon: '💧', title: 'Đàn Cá Hồi Vượt Thác',        desc: 'Suối Đầu Nguồn: +60% tốc độ cắn & ×1.7 cá quý hiếm!',         biteMult: 1.6, rarityMult: 1.7, coinMult: 1.3, treasureMult: 1.3 },
  { id: 'ev_pier_tide',   zoneId: 'coastal_pier',    zoneName: 'Cầu Cảng Ven Biển',  icon: '⚓', title: 'Đàn Cá Biển Tấp Cầu Cảng',    desc: 'Cầu Cảng: ×1.8 cá hiếm & ×2 tỷ lệ Rương Kho Báu!',            biteMult: 1.45, rarityMult: 1.8, coinMult: 1.25, treasureMult: 2.0 },
  { id: 'ev_swamp_mist',  zoneId: 'mangrove_swamp',  zoneName: 'Đầm Ngập Mặn',       icon: '🌿', title: 'Thủy Triều Đầm Mặn',          desc: 'Đầm Ngập Mặn: ×1.85 cá săn mồi & kho báu đáy đầm!',           biteMult: 1.5, rarityMult: 1.85, coinMult: 1.3, treasureMult: 1.8 },
  { id: 'ev_ocean_storm', zoneId: 'deep_ocean',      zoneName: 'Đại Dương Sâu',      icon: '⚡', title: 'Bão Từ Đại Dương',            desc: 'Đại Dương Sâu: ×2.0 tỷ lệ Sử thi & Huyền thoại!',             biteMult: 1.4, rarityMult: 2.0, coinMult: 1.35, treasureMult: 1.7 },
  { id: 'ev_ice_aurora',  zoneId: 'frozen_lake',     zoneName: 'Hồ Băng Phương Bắc', icon: '🌌', title: 'Cực Quang Hồ Băng',           desc: 'Hồ Băng: ×2.1 tỷ lệ Huyền thoại & đánh thức Bạch Kình!',      biteMult: 1.45, rarityMult: 2.1, coinMult: 1.4, treasureMult: 1.6 },
];

function makeRoomWorldEvent(preferredZoneId = null, durationSec = 480) {
  const pool = preferredZoneId ? WORLD_EVENT_TEMPLATES.filter((e) => e.zoneId === preferredZoneId) : WORLD_EVENT_TEMPLATES;
  const tpl = pool.length ? pool[Math.floor(Math.random() * pool.length)] : WORLD_EVENT_TEMPLATES[0];
  const now = Date.now();
  return {
    ...tpl,
    startedAt: now,
    endsAt: now + durationSec * 1000,
    hotspot: {
      wx: Number((0.26 + Math.random() * 0.48).toFixed(3)),
      wy: Number((0.22 + Math.random() * 0.38).toFixed(3)),
      radius: 0.14,
    },
  };
}

export class FishingRoomHub {
  constructor() {
    this.rooms = new Map(); // roomCode -> Room
    this.nextPlayerSeq = 1;
  }

  getStats() {
    let players = 0;
    for (const r of this.rooms.values()) players += r.players.size;
    return { rooms: this.rooms.size, players };
  }

  _getOrCreateRoom(roomCode) {
    const code = cleanRoomCode(roomCode);
    if (!this.rooms.has(code)) {
      this.rooms.set(code, {
        code,
        players: new Map(), // playerId -> PlayerSession
        lakes: new Map(),   // zoneId -> { spotCount, totalFish, counts, occupants: Map<spotNum, playerId> }
        chatHistory: [],    // recent 30 messages
        world: {
          timeHours: 7.75,
          weather: 'clear',
          weatherNextAt: Date.now() + 220000,
          marketSeed: 1 + Math.floor(Math.random() * 900),
          lastTickAt: Date.now(),
        },
        worldEvent: makeRoomWorldEvent('calm_lake', 600),
        bossFirstKills: {}, // bossId -> { name, weightKg, ts }
        trades: [],         // open room trade listings
        tournament: null,   // { id, mode, modeLabel, unit, startedAt, endsAt, startedBy, scores: Map }
      });
    }
    return this.rooms.get(code);
  }

  _advanceRoomWorld(room, now = Date.now()) {
    const w = room.world;
    if (!w) return false;
    const elapsedSec = Math.max(0, (now - w.lastTickAt) / 1000);
    w.lastTickAt = now;
    // Matches client real-time / 2 clock (1 in-game day = 12 real hours = 43200s)
    w.timeHours = (w.timeHours + elapsedSec * (24 / 43200)) % 24;
    let weatherChanged = false;
    if (now >= w.weatherNextAt) {
      w.weather = pickNextWeather(w.weather);
      w.weatherNextAt = now + (180 + Math.random() * 180) * 1000;
      weatherChanged = true;
    }
    return weatherChanged;
  }

  _serializeWorld(room) {
    this._advanceRoomWorld(room);
    return {
      timeHours: Number(room.world.timeHours.toFixed(4)),
      weather: room.world.weather,
      marketSeed: room.world.marketSeed,
      serverNow: Date.now(),
    };
  }

  _serializeTournament(room) {
    const t = room.tournament;
    if (!t) return null;
    const standings = [...t.scores.values()]
      .sort((a, b) => b.score - a.score || b.catches - a.catches)
      .slice(0, 10);
    return {
      id: t.id,
      mode: t.mode,
      modeLabel: t.modeLabel,
      unit: t.unit,
      startedBy: t.startedBy,
      startedAt: t.startedAt,
      endsAt: t.endsAt,
      remainingSec: Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000)),
      standings,
    };
  }

  _finishTournamentIfExpired(room, now = Date.now()) {
    const t = room.tournament;
    if (!t || now < t.endsAt) return false;
    const standings = [...t.scores.values()].sort((a, b) => b.score - a.score || b.catches - a.catches);
    const prizes = [250, 120, 60];
    standings.slice(0, 3).forEach((entry, idx) => {
      const p = room.players.get(entry.id);
      if (p) {
        p.conn.sendJSON({
          type: 'tournament_reward',
          rank: idx + 1,
          coins: prizes[idx],
          modeLabel: t.modeLabel,
          score: entry.score,
          unit: t.unit,
        });
      }
    });
    const winner = standings[0];
    this._pushChat(room, {
      id: `${now}_${Math.random()}`,
      system: true,
      highlight: true,
      text: winner
        ? `🏆 KẾT THÚC GIẢI ĐẤU (${t.modeLabel})! Quán quân: ${winner.name} (${winner.score} ${t.unit}) — Thưởng +250 xu!`
        : `🏁 Giải đấu (${t.modeLabel}) đã kết thúc — chưa có cá nào được ghi nhận.`,
      ts: now,
    });
    room.tournament = null;
    this._broadcastRoom(room, { type: 'tournament_update', tournament: null });
    return true;
  }

  tickRooms() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.players.size === 0) continue;
      const weatherChanged = this._advanceRoomWorld(room, now);
      if (weatherChanged) {
        this._broadcastRoom(room, { type: 'world_sync', world: this._serializeWorld(room) });
      }
      if (!room.worldEvent || now >= room.worldEvent.endsAt) {
        room.worldEvent = makeRoomWorldEvent(null, 480);
        this._broadcastRoom(room, { type: 'event_sync', worldEvent: room.worldEvent });
        this._pushChat(room, {
          id: `${now}_${Math.random()}`,
          system: true,
          highlight: true,
          text: `${room.worldEvent.icon} SỰ KIỆN MỚI: ${room.worldEvent.title} tại ${room.worldEvent.zoneName} (8 phút)!`,
          ts: now,
        });
      }
      this._finishTournamentIfExpired(room, now);
    }
  }

  _getOrCreateLake(room, zoneId) {
    if (!room.lakes.has(zoneId)) {
      const cfg = getLakeSpotConfig(zoneId);
      room.lakes.set(zoneId, {
        zoneId,
        spotCount: cfg.spotCount,
        totalFish: cfg.totalFish,
        counts: distributeLakeFish(cfg.spotCount, cfg.totalFish),
        occupants: new Map(), // spotNum (1..spotCount) -> playerId
      });
    }
    return room.lakes.get(zoneId);
  }

  /**
   * Assigns an UNOCCUPIED random spot in the lake (non-overlapping 1..spotCount).
   * Falls back cleanly only if all 20 pegs are simultaneously full.
   */
  _assignFreeSpot(lake, playerId, preferredSpot = null, avoidSpot = null) {
    // Release any existing spot held by this player in this lake
    for (const [sNum, pid] of lake.occupants.entries()) {
      if (pid === playerId) lake.occupants.delete(sNum);
    }

    const free = [];
    for (let s = 1; s <= lake.spotCount; s++) {
      if (!lake.occupants.has(s)) free.push(s);
    }

    if (preferredSpot && free.includes(preferredSpot)) {
      lake.occupants.set(preferredSpot, playerId);
      return preferredSpot;
    }

    const candidates = avoidSpot && free.length > 1 ? free.filter((s) => s !== avoidSpot) : free;
    if (candidates.length > 0) {
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      lake.occupants.set(chosen, playerId);
      return chosen;
    }

    // All pegs occupied (>20 players in same lake): pick random peg gracefully
    const fallback = 1 + Math.floor(Math.random() * lake.spotCount);
    return fallback;
  }

  _releasePlayerFromLake(room, player) {
    if (!room || !player.zoneId) return;
    const lake = room.lakes.get(player.zoneId);
    if (!lake) return;
    for (const [sNum, pid] of lake.occupants.entries()) {
      if (pid === player.id) lake.occupants.delete(sNum);
    }
  }

  _serializeLake(room, lake) {
    const occupants = {};
    for (const [spotNum, pid] of lake.occupants.entries()) {
      const p = room.players.get(pid);
      if (p) {
        occupants[spotNum] = { id: p.id, name: p.name, color: p.color };
      }
    }
    return {
      zoneId: lake.zoneId,
      spotCount: lake.spotCount,
      totalFish: lake.totalFish,
      counts: lake.counts,
      occupants,
    };
  }

  _serializeLeaderboard(room) {
    return [...room.players.values()]
      .map((p) => ({
        id: p.id,
        name: p.name,
        title: p.title || '',
        color: p.color,
        zoneId: p.zoneId,
        spot: p.spot,
        catches: p.catches,
        bestWeightKg: p.bestWeightKg,
        bestFishName: p.bestFishName,
      }))
      .sort((a, b) => b.bestWeightKg - a.bestWeightKg || b.catches - a.catches)
      .slice(0, 20);
  }

  _serializeRoomSummary(room) {
    const byZone = {};
    const members = [];
    for (const p of room.players.values()) {
      byZone[p.zoneId] = (byZone[p.zoneId] || 0) + 1;
      members.push({
        id: p.id,
        name: p.name,
        title: p.title || '',
        color: p.color,
        zoneId: p.zoneId,
        spot: p.spot,
        micOn: Boolean(p.micOn),
        speaking: Boolean(p.speaking),
        aqCount: Array.isArray(p.aquarium) ? p.aquarium.length : 0,
      });
    }
    return {
      roomCode: room.code,
      onlineCount: room.players.size,
      byZone,
      members,
      leaderboard: this._serializeLeaderboard(room),
      tournament: this._serializeTournament(room),
      world: this._serializeWorld(room),
      worldEvent: room.worldEvent || null,
      bossFirstKills: room.bossFirstKills || {},
      trades: room.trades || [],
    };
  }

  _serializePeersInZone(room, zoneId) {
    const list = [];
    for (const p of room.players.values()) {
      if (p.zoneId !== zoneId) continue;
      list.push(p.publicState());
    }
    return list;
  }

  _broadcastRoom(room, msg, excludeId = null) {
    for (const p of room.players.values()) {
      if (p.id !== excludeId) p.conn.sendJSON(msg);
    }
  }

  _broadcastZone(room, zoneId, msg, excludeId = null) {
    for (const p of room.players.values()) {
      if (p.zoneId === zoneId && p.id !== excludeId) p.conn.sendJSON(msg);
    }
  }

  _pushChat(room, entry) {
    room.chatHistory.push(entry);
    if (room.chatHistory.length > 30) room.chatHistory.shift();
    this._broadcastRoom(room, { type: 'chat_msg', msg: entry });
  }

  attachConnection(conn) {
    const playerId = `p${this.nextPlayerSeq++}_${crypto.randomBytes(2).toString('hex')}`;
    const color = AVATAR_COLORS[(this.nextPlayerSeq - 2) % AVATAR_COLORS.length];
    let currentRoom = null;

    const player = {
      id: playerId,
      conn,
      name: `Cần Thủ #${this.nextPlayerSeq - 1}`,
      color,
      zoneId: 'calm_lake',
      spot: 1,
      wx: 0.54,
      depth: 0.35,
      state: 'IDLE',
      rodAngle: 0,
      rodBend: 0,
      rodColor: '#c9a66b',
      bobberActive: false,
      bobberWx: 0.5,
      bobberWy: 0.5,
      tension: 0,
      isSurging: false,
      netActive: false,
      micOn: false,
      speaking: false,
      title: '',
      aquarium: [],
      coopHelpers: new Set(),
      catches: 0,
      bestWeightKg: 0,
      bestFishName: '',
      lastChatAt: 0,
      publicState() {
        return {
          id: this.id,
          name: this.name,
          color: this.color,
          zoneId: this.zoneId,
          spot: this.spot,
          wx: this.wx,
          depth: this.depth,
          state: this.state,
          rodAngle: this.rodAngle,
          rodBend: this.rodBend,
          rodColor: this.rodColor,
          bobberActive: this.bobberActive,
          bobberWx: this.bobberWx,
          bobberWy: this.bobberWy,
          tension: this.tension,
          isSurging: this.isSurging,
          netActive: this.netActive,
          micOn: this.micOn,
          speaking: this.speaking,
        };
      },
    };

    const leaveCurrentRoom = (silent = false) => {
      if (!currentRoom) return;
      const oldZone = player.zoneId;
      this._releasePlayerFromLake(currentRoom, player);
      currentRoom.players.delete(player.id);
      if (Array.isArray(currentRoom.trades)) {
        const before = currentRoom.trades.length;
        currentRoom.trades = currentRoom.trades.filter((t) => t.sellerId !== player.id);
        if (currentRoom.trades.length !== before) {
          this._broadcastRoom(currentRoom, { type: 'trades_update', trades: currentRoom.trades });
        }
      }

      const oldLake = currentRoom.lakes.get(oldZone);
      if (oldLake) {
        this._broadcastZone(currentRoom, oldZone, {
          type: 'lake_state',
          lake: this._serializeLake(currentRoom, oldLake),
          peers: this._serializePeersInZone(currentRoom, oldZone),
        });
      }
      this._broadcastRoom(currentRoom, {
        type: 'voice_peer_left',
        playerId: player.id,
      });
      this._broadcastRoom(currentRoom, {
        type: 'room_summary',
        summary: this._serializeRoomSummary(currentRoom),
      });
      if (!silent) {
        this._pushChat(currentRoom, {
          id: `${Date.now()}_${Math.random()}`,
          system: true,
          text: `👋 ${player.name} đã rời khỏi phòng câu.`,
          ts: Date.now(),
        });
      }
      if (currentRoom.players.size === 0 && currentRoom.code !== 'PUBLIC') {
        this.rooms.delete(currentRoom.code);
      }
      currentRoom = null;
    };

    const joinZone = (zoneId, preferredSpot = null, excludeSelf = false) => {
      if (!currentRoom) return;
      const prevZone = player.zoneId;
      if (prevZone && prevZone !== zoneId) {
        this._releasePlayerFromLake(currentRoom, player);
        const oldLake = currentRoom.lakes.get(prevZone);
        if (oldLake) {
          this._broadcastZone(currentRoom, prevZone, {
            type: 'lake_state',
            lake: this._serializeLake(currentRoom, oldLake),
            peers: this._serializePeersInZone(currentRoom, prevZone),
          });
        }
      }
      player.zoneId = zoneId;
      const lake = this._getOrCreateLake(currentRoom, zoneId);
      player.spot = this._assignFreeSpot(lake, player.id, preferredSpot, null);

      const lakePayload = {
        type: 'lake_state',
        lake: this._serializeLake(currentRoom, lake),
        peers: this._serializePeersInZone(currentRoom, zoneId),
      };
      this._broadcastZone(currentRoom, zoneId, lakePayload, excludeSelf ? player.id : null);
      this._broadcastRoom(
        currentRoom,
        {
          type: 'room_summary',
          summary: this._serializeRoomSummary(currentRoom),
        },
        excludeSelf ? player.id : null
      );
    };

    conn.on('message', (rawText) => {
      let msg;
      try {
        msg = JSON.parse(rawText);
      } catch (_) {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'hello': {
          const desiredRoom = cleanRoomCode(msg.roomCode);
          const desiredName = cleanStr(msg.name, 22, player.name);
          const desiredZone = cleanStr(msg.zoneId, 32, 'calm_lake');
          const preferredSpot = Number.isInteger(msg.preferredSpot) ? msg.preferredSpot : null;

          if (currentRoom && currentRoom.code !== desiredRoom) {
            leaveCurrentRoom(false);
          }
          player.name = desiredName;
          player.title = cleanStr(msg.title, 32, '');
          if (Array.isArray(msg.aquarium)) player.aquarium = msg.aquarium.slice(0, 8);
          player.catches = Math.max(0, Number(msg.catches) || 0);
          player.bestWeightKg = Math.max(0, Number(msg.bestWeightKg) || 0);
          player.bestFishName = cleanStr(msg.bestFishName, 36, '');

          const isNewJoin = !currentRoom;
          currentRoom = this._getOrCreateRoom(desiredRoom);
          currentRoom.players.set(player.id, player);

          joinZone(desiredZone, preferredSpot, true);

          const lake = this._getOrCreateLake(currentRoom, player.zoneId);
          conn.sendJSON({
            type: 'welcome',
            playerId: player.id,
            name: player.name,
            color: player.color,
            roomCode: currentRoom.code,
            spot: player.spot,
            lake: this._serializeLake(currentRoom, lake),
            peers: this._serializePeersInZone(currentRoom, player.zoneId),
            summary: this._serializeRoomSummary(currentRoom),
            world: this._serializeWorld(currentRoom),
            worldEvent: currentRoom.worldEvent || null,
            bossFirstKills: currentRoom.bossFirstKills || {},
            trades: currentRoom.trades || [],
            tournament: this._serializeTournament(currentRoom),
            chatHistory: currentRoom.chatHistory,
          });

          if (isNewJoin) {
            this._pushChat(currentRoom, {
              id: `${Date.now()}_${Math.random()}`,
              system: true,
              text: `🎣 ${player.name} đã vào phòng ${currentRoom.code} (Ô #${player.spot})!`,
              ts: Date.now(),
            });
          }
          break;
        }

        case 'rename': {
          if (!currentRoom) return;
          const nextName = cleanStr(msg.name, 22, '');
          if (!nextName || nextName === player.name) return;
          const oldName = player.name;
          player.name = nextName;
          const lake = this._getOrCreateLake(currentRoom, player.zoneId);
          this._broadcastZone(currentRoom, player.zoneId, {
            type: 'lake_state',
            lake: this._serializeLake(currentRoom, lake),
            peers: this._serializePeersInZone(currentRoom, player.zoneId),
          });
          this._broadcastRoom(currentRoom, {
            type: 'room_summary',
            summary: this._serializeRoomSummary(currentRoom),
          });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            text: `✏️ ${oldName} đã đổi tên thành ${nextName}.`,
            ts: Date.now(),
          });
          break;
        }

        case 'change_zone': {
          if (!currentRoom) return;
          const nextZone = cleanStr(msg.zoneId, 32, 'calm_lake');
          const preferred = Number.isInteger(msg.preferredSpot) ? msg.preferredSpot : null;
          joinZone(nextZone, preferred);
          conn.sendJSON({ type: 'spot_assigned', zoneId: player.zoneId, spot: player.spot });
          break;
        }

        case 'spot_spin': {
          if (!currentRoom) return;
          const lake = this._getOrCreateLake(currentRoom, player.zoneId);
          const prevSpot = player.spot;
          const newSpot = this._assignFreeSpot(lake, player.id, null, prevSpot);
          player.spot = newSpot;

          // Send spin target to spinner AND broadcast updated peg occupancy to lake!
          conn.sendJSON({
            type: 'spot_spin_result',
            zoneId: player.zoneId,
            spot: newSpot,
            lake: this._serializeLake(currentRoom, lake),
          });
          this._broadcastZone(
            currentRoom,
            player.zoneId,
            {
              type: 'lake_state',
              lake: this._serializeLake(currentRoom, lake),
              peers: this._serializePeersInZone(currentRoom, player.zoneId),
            },
            player.id
          );
          this._broadcastRoom(currentRoom, {
            type: 'room_summary',
            summary: this._serializeRoomSummary(currentRoom),
          });
          break;
        }

        case 'spot_reshuffle': {
          if (!currentRoom) return;
          const lake = this._getOrCreateLake(currentRoom, player.zoneId);
          lake.counts = distributeLakeFish(lake.spotCount, lake.totalFish);
          this._broadcastZone(currentRoom, player.zoneId, {
            type: 'lake_state',
            lake: this._serializeLake(currentRoom, lake),
            peers: this._serializePeersInZone(currentRoom, player.zoneId),
          });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            text: `🌊 ${player.name} vừa xáo ngẫu nhiên đàn cá (tổng ${lake.totalFish} con giữ nguyên)!`,
            ts: Date.now(),
          });
          break;
        }

        case 'state': {
          if (!currentRoom) return;
          player.wx = Math.max(0.1, Math.min(0.9, Number(msg.wx) || 0.54));
          player.depth = Math.max(0, Math.min(1, Number(msg.depth) || 0.35));
          player.state = cleanStr(msg.state, 16, 'IDLE');
          player.rodAngle = Math.max(-1.2, Math.min(1.2, Number(msg.rodAngle) || 0));
          player.rodBend = Math.max(0, Math.min(1.5, Number(msg.rodBend) || 0));
          player.rodColor = cleanStr(msg.rodColor, 18, '#c9a66b');
          player.bobberActive = Boolean(msg.bobberActive);
          player.bobberWx = Math.max(0.02, Math.min(0.98, Number(msg.bobberWx) || 0.5));
          player.bobberWy = Math.max(0.02, Math.min(0.98, Number(msg.bobberWy) || 0.5));
          player.tension = Math.max(0, Math.min(1.3, Number(msg.tension) || 0));
          player.isSurging = Boolean(msg.isSurging);
          player.netActive = Boolean(msg.netActive);

          this._broadcastZone(
            currentRoom,
            player.zoneId,
            { type: 'peer_state', peer: player.publicState() },
            player.id
          );
          break;
        }

        case 'catch': {
          if (!currentRoom) return;
          const fishName = cleanStr(msg.fishName, 40, 'Cá');
          const weightKg = Math.max(0, Number(msg.weightKg) || 0);
          const rarityLabel = cleanStr(msg.rarityLabel, 20, '');
          const isJunk = Boolean(msg.isJunk);

          player.catches += 1;
          if (!isJunk && weightKg > player.bestWeightKg) {
            player.bestWeightKg = Number(weightKg.toFixed(2));
            player.bestFishName = fishName;
          }

          // Conserve exact fixed lake totalFish by migrating 1 fish to another peg!
          const lake = this._getOrCreateLake(currentRoom, player.zoneId);
          const idx = Math.max(0, Math.min(lake.spotCount - 1, player.spot - 1));
          if (!isJunk && lake.spotCount > 1 && lake.counts[idx] > 2) {
            let dest = Math.floor(Math.random() * lake.spotCount);
            if (dest === idx) dest = (dest + 1) % lake.spotCount;
            lake.counts[idx] -= 1;
            lake.counts[dest] += 1;
          }

          this._broadcastZone(currentRoom, player.zoneId, {
            type: 'lake_state',
            lake: this._serializeLake(currentRoom, lake),
            peers: this._serializePeersInZone(currentRoom, player.zoneId),
          });
          this._broadcastZone(
            currentRoom,
            player.zoneId,
            { type: 'peer_catch', playerId: player.id, name: player.name, fishName, weightKg },
            player.id
          );
          this._broadcastRoom(currentRoom, {
            type: 'room_summary',
            summary: this._serializeRoomSummary(currentRoom),
          });

          if (!isJunk) {
            // Reward every Co-op Assist helper who rushed to help pull this fish!
            if (player.coopHelpers && player.coopHelpers.size > 0) {
              const bonusCoins = Math.min(240, Math.max(70, Math.round(60 + weightKg * 8)));
              const bonusXp = 65;
              for (const helperId of player.coopHelpers) {
                const helper = currentRoom.players.get(helperId);
                if (helper) {
                  helper.conn.sendJSON({
                    type: 'coop_assist_reward',
                    anglerName: player.name,
                    fishName,
                    weightKg,
                    coins: bonusCoins,
                    xp: bonusXp,
                  });
                }
              }
              player.coopHelpers.clear();
            }

            // Record Room First-Kill Hall of Fame for Named Lake Bosses!
            if (msg.isBoss && msg.fishId) {
              const bId = cleanStr(msg.fishId, 40, '');
              if (bId && !currentRoom.bossFirstKills[bId]) {
                currentRoom.bossFirstKills[bId] = {
                  name: player.name,
                  weightKg: Number(weightKg.toFixed(2)),
                  ts: Date.now(),
                };
                this._broadcastRoom(currentRoom, {
                  type: 'room_summary',
                  summary: this._serializeRoomSummary(currentRoom),
                });
                this._pushChat(currentRoom, {
                  id: `${Date.now()}_${Math.random()}`,
                  system: true,
                  highlight: true,
                  text: `👑 KỶ LỤC ĐẦU TIÊN CỦA PHÒNG! ${player.name} là người đầu tiên khuất phục THỦY QUÁI ${fishName} (${weightKg} kg)!`,
                  ts: Date.now(),
                });
              }
            }

            // Update active room tournament scoreboard if running!
            this._finishTournamentIfExpired(currentRoom);
            if (currentRoom.tournament) {
              const t = currentRoom.tournament;
              const prev = t.scores.get(player.id) || {
                id: player.id,
                name: player.name,
                color: player.color,
                score: 0,
                catches: 0,
                bestFish: '',
              };
              prev.name = player.name;
              prev.catches += 1;
              if (t.mode === 'heaviest') {
                if (weightKg > prev.score) {
                  prev.score = Number(weightKg.toFixed(2));
                  prev.bestFish = fishName;
                }
              } else if (t.mode === 'total_weight') {
                prev.score = Number((prev.score + weightKg).toFixed(2));
                prev.bestFish = fishName;
              } else {
                prev.score = prev.catches;
                prev.bestFish = fishName;
              }
              t.scores.set(player.id, prev);
              this._broadcastRoom(currentRoom, {
                type: 'tournament_update',
                tournament: this._serializeTournament(currentRoom),
              });
            }

            const tier = getSpotTier(lake.counts[idx], lake.totalFish / lake.spotCount);
            this._pushChat(currentRoom, {
              id: `${Date.now()}_${Math.random()}`,
              system: true,
              highlight: weightKg >= 5 || /Hiếm|Sử thi|Huyền thoại/.test(rarityLabel),
              text: `🏆 ${player.name} (Ô #${player.spot} ${tier.icon}) vừa kéo được ${fishName} (${weightKg} kg${rarityLabel ? ` · ${rarityLabel}` : ''})!`,
              ts: Date.now(),
            });
          }
          break;
        }

        case 'release_fish': {
          if (!currentRoom) return;
          const fishName = cleanStr(msg.fishName, 40, 'Cá');
          const lake = this._getOrCreateLake(currentRoom, player.zoneId);
          const idx = Math.max(0, Math.min(lake.spotCount - 1, player.spot - 1));
          // Releasing back into current peg brings +1 fish back from another peg (keeping totalFish constant!)
          if (lake.spotCount > 1) {
            let donor = -1;
            let bestVal = 2;
            for (let i = 0; i < lake.spotCount; i++) {
              if (i !== idx && lake.counts[i] > bestVal) {
                bestVal = lake.counts[i];
                donor = i;
              }
            }
            if (donor >= 0) {
              lake.counts[donor] -= 1;
              lake.counts[idx] += 1;
            }
          }
          this._broadcastZone(currentRoom, player.zoneId, {
            type: 'lake_state',
            lake: this._serializeLake(currentRoom, lake),
            peers: this._serializePeersInZone(currentRoom, player.zoneId),
          });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            text: `🌊 ${player.name} đã thả ${fishName} về lại Ô #${player.spot}!`,
            ts: Date.now(),
          });
          break;
        }

        case 'tournament_start': {
          if (!currentRoom) return;
          this._finishTournamentIfExpired(currentRoom);
          if (currentRoom.tournament) {
            conn.sendJSON({ type: 'tournament_update', tournament: this._serializeTournament(currentRoom) });
            return;
          }
          const modeObj = TOURNAMENT_MODES[msg.mode] || TOURNAMENT_MODES.heaviest;
          const mins = Math.max(1, Math.min(15, Number(msg.durationMin) || 10));
          const now = Date.now();
          currentRoom.tournament = {
            id: `trn_${now.toString(36)}`,
            mode: modeObj.id,
            modeLabel: modeObj.label,
            unit: modeObj.unit,
            startedBy: player.name,
            startedAt: now,
            endsAt: now + mins * 60 * 1000,
            scores: new Map(),
          };
          const serialized = this._serializeTournament(currentRoom);
          this._broadcastRoom(currentRoom, { type: 'tournament_update', tournament: serialized });
          this._broadcastRoom(currentRoom, { type: 'room_summary', summary: this._serializeRoomSummary(currentRoom) });
          this._pushChat(currentRoom, {
            id: `${now}_${Math.random()}`,
            system: true,
            highlight: true,
            text: `🏆 ${player.name} đã mở GIẢI ĐẤU (${modeObj.label} · ${mins} phút)! Thưởng Quán quân +250 xu!`,
            ts: now,
          });
          break;
        }

        case 'swap_request': {
          if (!currentRoom || !msg.to) return;
          const target = currentRoom.players.get(String(msg.to));
          if (!target || target.id === player.id || target.zoneId !== player.zoneId) return;
          target.conn.sendJSON({
            type: 'swap_offer',
            fromId: player.id,
            fromName: player.name,
            fromSpot: player.spot,
            zoneId: player.zoneId,
          });
          break;
        }

        case 'swap_accept': {
          if (!currentRoom || !msg.fromId) return;
          const other = currentRoom.players.get(String(msg.fromId));
          if (!other || other.id === player.id || other.zoneId !== player.zoneId) return;
          const lake = this._getOrCreateLake(currentRoom, player.zoneId);
          const spotA = player.spot;
          const spotB = other.spot;
          player.spot = spotB;
          other.spot = spotA;
          lake.occupants.set(spotB, player.id);
          lake.occupants.set(spotA, other.id);

          player.conn.sendJSON({ type: 'spot_assigned', zoneId: player.zoneId, spot: player.spot });
          other.conn.sendJSON({ type: 'spot_assigned', zoneId: other.zoneId, spot: other.spot });
          this._broadcastZone(currentRoom, player.zoneId, {
            type: 'lake_state',
            lake: this._serializeLake(currentRoom, lake),
            peers: this._serializePeersInZone(currentRoom, player.zoneId),
          });
          this._broadcastRoom(currentRoom, {
            type: 'room_summary',
            summary: this._serializeRoomSummary(currentRoom),
          });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            text: `🔄 ${player.name} và ${other.name} đã đổi ô câu cho nhau (Ô #${spotA} ⇄ Ô #${spotB})!`,
            ts: Date.now(),
          });
          break;
        }

        case 'send_gift': {
          if (!currentRoom || !msg.to || !msg.itemId) return;
          const target = currentRoom.players.get(String(msg.to));
          if (!target || target.id === player.id) return;
          const itemId = cleanStr(msg.itemId, 32, '');
          const itemName = cleanStr(msg.itemName, 40, 'Quà câu cá');
          const catId = cleanStr(msg.catId, 16, 'bait');
          target.conn.sendJSON({
            type: 'gift_received',
            fromId: player.id,
            fromName: player.name,
            itemId,
            itemName,
            catId,
          });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            text: `🎁 ${player.name} vừa tặng ${itemName} cho ${target.name}!`,
            ts: Date.now(),
          });
          break;
        }

        case 'aquarium_sync': {
          if (!currentRoom) return;
          player.aquarium = Array.isArray(msg.fish) ? msg.fish.slice(0, 8) : [];
          this._broadcastRoom(currentRoom, {
            type: 'room_summary',
            summary: this._serializeRoomSummary(currentRoom),
          });
          break;
        }

        case 'request_aquarium': {
          if (!currentRoom || !msg.targetId) return;
          const target = currentRoom.players.get(String(msg.targetId));
          if (!target) return;
          conn.sendJSON({
            type: 'aquarium_data',
            playerId: target.id,
            name: target.name,
            fish: target.aquarium || [],
          });
          break;
        }

        case 'set_title': {
          if (!currentRoom) return;
          player.title = cleanStr(msg.title, 32, '');
          this._broadcastRoom(currentRoom, {
            type: 'room_summary',
            summary: this._serializeRoomSummary(currentRoom),
          });
          break;
        }

        case 'world_set': {
          if (!currentRoom || !currentRoom.world) return;
          const allowedWeather = ['clear', 'cloudy', 'overcast', 'rain', 'storm'];
          if (Number.isFinite(Number(msg.timeHours))) {
            currentRoom.world.timeHours = ((Number(msg.timeHours) % 24) + 24) % 24;
          }
          if (allowedWeather.includes(msg.weather)) {
            currentRoom.world.weather = msg.weather;
            currentRoom.world.weatherNextAt = Date.now() + 240000;
          }
          currentRoom.world.lastTickAt = Date.now();
          const worldPayload = this._serializeWorld(currentRoom);
          this._broadcastRoom(currentRoom, { type: 'world_sync', world: worldPayload });
          this._broadcastRoom(currentRoom, {
            type: 'room_summary',
            summary: this._serializeRoomSummary(currentRoom),
          });
          if (msg.label) {
            this._pushChat(currentRoom, {
              id: `${Date.now()}_${Math.random()}`,
              system: true,
              text: `🌤️ ${player.name} đã chuyển không khí phòng sang: ${cleanStr(msg.label, 40, 'Mới')}.`,
              ts: Date.now(),
            });
          }
          break;
        }

        case 'event_trigger': {
          if (!currentRoom) return;
          const zoneReq = cleanStr(msg.zoneId, 32, '') || null;
          currentRoom.worldEvent = makeRoomWorldEvent(zoneReq, 480);
          this._broadcastRoom(currentRoom, { type: 'event_sync', worldEvent: currentRoom.worldEvent });
          this._broadcastRoom(currentRoom, { type: 'room_summary', summary: this._serializeRoomSummary(currentRoom) });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            highlight: true,
            text: `${currentRoom.worldEvent.icon} ${player.name} kích hoạt sự kiện: ${currentRoom.worldEvent.title} tại ${currentRoom.worldEvent.zoneName}!`,
            ts: Date.now(),
          });
          break;
        }

        case 'raid_start': {
          if (!currentRoom) return;
          const raid = msg.raid && typeof msg.raid === 'object' ? msg.raid : null;
          if (!raid || !raid.name) return;
          currentRoom.raidBoss = {
            ...raid,
            hp: Math.max(100, Number(raid.maxHp) || 600),
            maxHp: Math.max(100, Number(raid.maxHp) || 600),
            contributors: {},
            defeated: false,
          };
          this._broadcastRoom(currentRoom, { type: 'raid_sync', raidBoss: currentRoom.raidBoss });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            highlight: true,
            text: `${currentRoom.raidBoss.icon} ${player.name} vừa triệu hồi RAID BOSS: ${currentRoom.raidBoss.name} tại ${currentRoom.raidBoss.zoneName}!`,
            ts: Date.now(),
          });
          break;
        }

        case 'raid_damage': {
          if (!currentRoom || !currentRoom.raidBoss || currentRoom.raidBoss.defeated) return;
          const dmg = Math.max(1, Math.min(300, Number(msg.damage) || 0));
          const rb = currentRoom.raidBoss;
          rb.hp = Math.max(0, rb.hp - dmg);
          rb.contributors[player.name] = (rb.contributors[player.name] || 0) + dmg;
          if (rb.hp <= 0) {
            rb.defeated = true;
            this._broadcastRoom(currentRoom, { type: 'raid_victory', raidBoss: rb, finisher: player.name });
            this._pushChat(currentRoom, {
              id: `${Date.now()}_${Math.random()}`,
              system: true,
              highlight: true,
              text: `🏆 RAID BOSS ${rb.name} ĐÃ BỊ HẠ GỤC! Đòn kết liễu bởi ${player.name} — Cả phòng chia thưởng +${rb.rewardCoins} xu!`,
              ts: Date.now(),
            });
          } else {
            this._broadcastRoom(currentRoom, { type: 'raid_sync', raidBoss: rb });
          }
          break;
        }

        case 'bingo_start': {
          if (!currentRoom || !msg.bingo) return;
          currentRoom.bingo = msg.bingo;
          this._broadcastRoom(currentRoom, { type: 'bingo_sync', bingo: currentRoom.bingo });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            highlight: true,
            text: `🎲 ${player.name} mở ván BINGO CÁ 3×3 tại ${msg.bingo.zoneName || 'phòng'}! Ai hoàn thành 1 hàng trước thắng +${msg.bingo.rewardCoins || 1200} xu!`,
            ts: Date.now(),
          });
          break;
        }

        case 'bingo_sync_update': {
          if (!currentRoom || !msg.bingo) return;
          currentRoom.bingo = msg.bingo;
          this._broadcastRoom(currentRoom, { type: 'bingo_sync', bingo: currentRoom.bingo });
          if (msg.bingo.won && msg.bingo.winnerName) {
            this._pushChat(currentRoom, {
              id: `${Date.now()}_${Math.random()}`,
              system: true,
              highlight: true,
              text: `🎉 BINGO! ${msg.bingo.winnerName} đã hoàn thành bảng Bingo 3×3 và rinh giải +${msg.bingo.rewardCoins || 1200} xu!`,
              ts: Date.now(),
            });
          }
          break;
        }

        case 'coop_help_request': {
          if (!currentRoom) return;
          const fishName = cleanStr(msg.fishName, 44, 'Cá khổng lồ');
          const weightKg = Math.max(0, Number(msg.weightKg) || 0);
          this._broadcastZone(
            currentRoom,
            player.zoneId,
            {
              type: 'coop_help_alert',
              fromId: player.id,
              fromName: player.name,
              spot: player.spot,
              fishName,
              weightKg,
              isBoss: Boolean(msg.isBoss),
            },
            player.id
          );
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            highlight: true,
            text: `🆘 ${player.name} (Ô #${player.spot}) đang gồng ${fishName} (~${weightKg}kg) và gọi đồng đội phụ kéo!`,
            ts: Date.now(),
          });
          break;
        }

        case 'coop_assist': {
          if (!currentRoom || !msg.targetId) return;
          const target = currentRoom.players.get(String(msg.targetId));
          if (!target || target.id === player.id || target.zoneId !== player.zoneId) return;
          target.coopHelpers.add(player.id);
          target.conn.sendJSON({
            type: 'coop_assist_boost',
            helperId: player.id,
            helperName: player.name,
          });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            text: `🤝 ${player.name} đã chạy tới phụ kéo cá cho ${target.name}!`,
            ts: Date.now(),
          });
          break;
        }

        case 'trade_post': {
          if (!currentRoom) return;
          const itemKind = cleanStr(msg.itemKind, 16, 'bait'); // 'bait' | 'nest' | 'food' | 'fish'
          const itemName = cleanStr(msg.itemName, 44, '');
          const askCoins = Math.max(1, Math.min(50000, Math.round(Number(msg.askCoins) || 20)));
          const qty = Math.max(1, Math.min(20, Math.round(Number(msg.qty) || 1)));
          if (!itemName) return;
          const listing = {
            id: `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            sellerId: player.id,
            sellerName: player.name,
            sellerColor: player.color,
            itemKind,
            itemId: cleanStr(msg.itemId, 36, ''),
            itemName,
            qty,
            askCoins,
            fishEntry: itemKind === 'fish' && msg.fishEntry ? msg.fishEntry : null,
            createdAt: Date.now(),
          };
          currentRoom.trades.unshift(listing);
          if (currentRoom.trades.length > 24) currentRoom.trades.pop();
          this._broadcastRoom(currentRoom, { type: 'trades_update', trades: currentRoom.trades });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            text: `🏪 ${player.name} vừa đăng bán ${qty} × ${itemName} giá ${askCoins} xu tại Chợ phòng!`,
            ts: Date.now(),
          });
          break;
        }

        case 'trade_cancel': {
          if (!currentRoom || !msg.tradeId) return;
          const idx = currentRoom.trades.findIndex((t) => t.id === msg.tradeId && t.sellerId === player.id);
          if (idx < 0) return;
          const [removed] = currentRoom.trades.splice(idx, 1);
          player.conn.sendJSON({ type: 'trade_cancelled', listing: removed });
          this._broadcastRoom(currentRoom, { type: 'trades_update', trades: currentRoom.trades });
          break;
        }

        case 'trade_accept': {
          if (!currentRoom || !msg.tradeId) return;
          const idx = currentRoom.trades.findIndex((t) => t.id === msg.tradeId);
          if (idx < 0) return;
          const listing = currentRoom.trades[idx];
          if (listing.sellerId === player.id) return;
          currentRoom.trades.splice(idx, 1);

          const seller = currentRoom.players.get(listing.sellerId);
          if (seller) {
            seller.conn.sendJSON({
              type: 'trade_completed',
              role: 'seller',
              buyerName: player.name,
              listing,
            });
          }
          player.conn.sendJSON({
            type: 'trade_completed',
            role: 'buyer',
            sellerName: listing.sellerName,
            listing,
          });
          this._broadcastRoom(currentRoom, { type: 'trades_update', trades: currentRoom.trades });
          this._pushChat(currentRoom, {
            id: `${Date.now()}_${Math.random()}`,
            system: true,
            text: `🤝 ${player.name} vừa mua ${listing.qty} × ${listing.itemName} từ ${listing.sellerName} (${listing.askCoins} xu)!`,
            ts: Date.now(),
          });
          break;
        }

        case 'chat': {
          if (!currentRoom) return;
          const now = Date.now();
          if (now - player.lastChatAt < 450) return; // Anti-spam
          const text = cleanStr(msg.text, 160, '');
          if (!text) return;
          player.lastChatAt = now;
          this._pushChat(currentRoom, {
            id: `${now}_${Math.random()}`,
            playerId: player.id,
            name: player.name,
            color: player.color,
            spot: player.spot,
            text,
            ts: now,
          });
          break;
        }

        case 'voice_status': {
          if (!currentRoom) return;
          const nextMic = Boolean(msg.micOn);
          const nextSpeaking = nextMic && Boolean(msg.speaking);
          const micChanged = player.micOn !== nextMic;
          const speakChanged = player.speaking !== nextSpeaking;
          player.micOn = nextMic;
          player.speaking = nextSpeaking;
          if (micChanged || speakChanged) {
            this._broadcastRoom(
              currentRoom,
              {
                type: 'voice_peer_status',
                playerId: player.id,
                micOn: player.micOn,
                speaking: player.speaking,
              },
              player.id
            );
            if (micChanged) {
              this._broadcastRoom(currentRoom, {
                type: 'room_summary',
                summary: this._serializeRoomSummary(currentRoom),
              });
            }
          }
          break;
        }

        case 'rtc_signal': {
          if (!currentRoom || !msg.to || !msg.signal || typeof msg.signal !== 'object') return;
          const target = currentRoom.players.get(String(msg.to));
          if (!target || target.id === player.id) return;
          target.conn.sendJSON({
            type: 'rtc_signal',
            from: player.id,
            signal: msg.signal,
          });
          break;
        }

        default:
          break;
      }
    });

    conn.on('close', () => {
      leaveCurrentRoom(false);
    });
  }
}

// ============================================================================
// HTTP Static Server + WebSocket Upgrade Server Factory
// ============================================================================
export function createFishingServer(staticRoot = __dirname) {
  const hub = new FishingRoomHub();
  const activeConns = new Set();

  // Lightweight JSON file-backed cloud save store (zero database required!)
  const saveFilePath = path.resolve(staticRoot, 'data', 'saves.json');
  const cloudSaves = new Map();
  try {
    if (fs.existsSync(saveFilePath)) {
      const parsed = JSON.parse(fs.readFileSync(saveFilePath, 'utf8'));
      for (const [k, v] of Object.entries(parsed || {})) cloudSaves.set(k, v);
    }
  } catch (_) {}
  const flushCloudSaves = () => {
    try {
      fs.mkdirSync(path.dirname(saveFilePath), { recursive: true });
      fs.writeFileSync(saveFilePath, JSON.stringify(Object.fromEntries(cloudSaves)), 'utf8');
    } catch (_) {}
  };

  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    let pathname = decodeURIComponent(urlObj.pathname);

    if (pathname === '/api/health') {
      const stats = hub.getStats();
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(JSON.stringify({ ok: true, ...stats }));
      return;
    }

    if (pathname.startsWith('/api/save/')) {
      const cors = {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      };
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors);
        res.end();
        return;
      }
      const key = pathname.slice('/api/save/'.length).toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
      if (key.length < 3) {
        res.writeHead(400, cors);
        res.end(JSON.stringify({ ok: false, reason: 'Mã tài khoản cần ít nhất 3 ký tự.' }));
        return;
      }
      if (req.method === 'GET') {
        const entry = cloudSaves.get(key);
        if (!entry) {
          res.writeHead(404, cors);
          res.end(JSON.stringify({ ok: false, reason: 'Không tìm thấy bản lưu cho mã này.' }));
          return;
        }
        res.writeHead(200, cors);
        res.end(JSON.stringify({ ok: true, save: entry.save, updatedAt: entry.updatedAt }));
        return;
      }
      if (req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
          if (body.length > 140000) req.destroy();
        });
        req.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            if (!parsed || typeof parsed !== 'object') throw new Error('invalid');
            cloudSaves.set(key, { save: parsed, updatedAt: Date.now() });
            flushCloudSaves();
            res.writeHead(200, cors);
            res.end(JSON.stringify({ ok: true, key }));
          } catch (_) {
            res.writeHead(400, cors);
            res.end(JSON.stringify({ ok: false, reason: 'Dữ liệu lưu không hợp lệ.' }));
          }
        });
        return;
      }
    }

    // Zero-dependency YouTube Song Search Proxy for Lakeside Radio (/api/yt-search?q=...)
    if (pathname === '/api/yt-search') {
      const cors = {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      };
      if (req.method === 'OPTIONS') {
        res.writeHead(204, cors);
        res.end();
        return;
      }
      const query = String(reqUrl.searchParams.get('q') || '').trim().slice(0, 120);
      if (query.length < 2) {
        res.writeHead(400, cors);
        res.end(JSON.stringify({ ok: false, items: [], reason: 'Nhập tên bài hát dài hơn 2 ký tự.' }));
        return;
      }
      searchYouTubePublic(query)
        .then((items) => {
          res.writeHead(200, cors);
          res.end(JSON.stringify({ ok: items.length > 0, items, reason: items.length ? '' : 'Không tìm thấy video phù hợp.' }));
        })
        .catch(() => {
          res.writeHead(502, cors);
          res.end(JSON.stringify({ ok: false, items: [], reason: 'Không kết nối được YouTube lúc này — bạn có thể dán trực tiếp link YouTube để phát ngay!' }));
        });
      return;
    }

    if (pathname === '/') pathname = '/index.html';
    const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
    const filePath = path.resolve(staticRoot, safeRel);

    if (!filePath.startsWith(path.resolve(staticRoot))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      });
      fs.createReadStream(filePath).pipe(res);
    });
  });

  server.on('upgrade', (req, socket, head) => {
    const upgradeHeader = (req.headers.upgrade || '').toLowerCase();
    const key = req.headers['sec-websocket-key'];
    if (upgradeHeader !== 'websocket' || !key) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    socket.setTimeout(0);
    socket.setNoDelay(true);

    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const conn = new WSConnection(socket, `ws_${Date.now()}`);
    activeConns.add(conn);
    conn.on('close', () => activeConns.delete(conn));
    hub.attachConnection(conn);
    if (head && head.length > 0) {
      conn._onData(head);
    }
  });

  // Periodic keepalive ping so Render / Railway proxies never drop idle sockets
  const pingTimer = setInterval(() => {
    for (const c of activeConns) {
      if (!c.alive) {
        c.close(1001);
        continue;
      }
      c.alive = false;
      c.ping();
    }
  }, 25000);
  pingTimer.unref?.();

  // Periodic room tick (synchronized weather/clock & tournament completion every 3s)
  const roomTickTimer = setInterval(() => hub.tickRooms(), 3000);
  roomTickTimer.unref?.();

  server.on('close', () => {
    clearInterval(pingTimer);
    clearInterval(roomTickTimer);
  });
  return { server, hub };
}

const ytSearchCache = new Map(); // normalizedQuery -> { items, ts }

/**
 * Parses YouTube search result HTML (`ytInitialData`) into clean `{ videoId, title, author, duration, thumbUrl }` items.
 * Exported for unit testing.
 */
export function parseYouTubeSearchHtml(html, maxItems = 8) {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = ', 'ytInitialData = '];
  let startIdx = -1;
  for (const m of markers) {
    const idx = html.indexOf(m);
    if (idx >= 0) {
      startIdx = html.indexOf('{', idx + m.length - 1);
      break;
    }
  }
  if (startIdx < 0) return [];

  // Extract balanced JSON object cleanly
  let depth = 0;
  let inStr = false;
  let esc = false;
  let endIdx = -1;
  const maxScan = Math.min(html.length, startIdx + 2_200_000);
  for (let i = startIdx; i < maxScan; i++) {
    const ch = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }
  if (endIdx < 0) return [];

  let data;
  try {
    data = JSON.parse(html.slice(startIdx, endIdx));
  } catch (_) {
    return [];
  }

  const seen = new Set();
  const items = [];
  const readText = (obj) => {
    if (!obj) return '';
    if (typeof obj.simpleText === 'string') return obj.simpleText;
    if (Array.isArray(obj.runs)) return obj.runs.map((r) => r?.text || '').join('');
    return '';
  };

  const walk = (node, budget) => {
    if (!node || typeof node !== 'object' || items.length >= maxItems || budget.steps-- <= 0) return;
    if (Array.isArray(node)) {
      for (const el of node) {
        walk(el, budget);
        if (items.length >= maxItems) return;
      }
      return;
    }
    if (node.videoRenderer && typeof node.videoRenderer === 'object') {
      const vr = node.videoRenderer;
      const vid = vr.videoId;
      if (typeof vid === 'string' && /^[A-Za-z0-9_-]{11}$/.test(vid) && !seen.has(vid)) {
        seen.add(vid);
        const title = readText(vr.title).trim();
        const author = readText(vr.ownerText || vr.longBylineText || vr.shortBylineText).trim();
        const duration = readText(vr.lengthText).trim() || (vr.badges?.some?.((b) => /LIVE/i.test(JSON.stringify(b))) ? 'LIVE' : '');
        if (title) {
          items.push({
            videoId: vid,
            title: title.slice(0, 96),
            author: author.slice(0, 48) || 'YouTube',
            duration: duration.slice(0, 14),
            thumbUrl: `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
          });
        }
      }
    }
    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') {
        walk(val, budget);
        if (items.length >= maxItems) return;
      }
    }
  };
  walk(data, { steps: 18000 });
  return items;
}

async function searchYouTubePublic(query) {
  const norm = query.toLowerCase().trim();
  const cached = ytSearchCache.get(norm);
  if (cached && Date.now() - cached.ts < 300_000) {
    return cached.items;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6500);
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const html = await resp.text();
    const items = parseYouTubeSearchHtml(html, 8);
    if (ytSearchCache.size >= 60) {
      const oldestKey = ytSearchCache.keys().next().value;
      if (oldestKey) ytSearchCache.delete(oldestKey);
    }
    ytSearchCache.set(norm, { items, ts: Date.now() });
    return items;
  } finally {
    clearTimeout(timer);
  }
}

function getLanIPv4List() {
  const ips = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

// Start listening when invoked directly via `node server.mjs` (case-insensitive for Windows drive letters!)
const isMainEntry =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]).toLowerCase() === path.resolve(__filename).toLowerCase();

if (isMainEntry) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const { server, hub } = createFishingServer(__dirname);

  server.on('upgrade', (req) => {
    const ip = req.socket?.remoteAddress || 'unknown';
    console.log(`[WS] + Người chơi kết nối từ ${ip} (phòng hiện có ${hub.getStats().players + 1} kết nối)`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n❌ Cổng ${port} đang được dùng! Hãy chạy bằng cổng khác: $env:PORT=3001; node server.mjs\n`);
    } else {
      console.error('❌ Lỗi server:', err.message);
    }
    process.exit(1);
  });

  server.listen(port, host, () => {
    console.log('');
    console.log('🎣 ============================================================');
    console.log('   NHỊP SÓNG CẦN CÂU — MULTIPLAYER WEBSOCKET SERVER ĐÃ CHẠY!');
    console.log('🎣 ============================================================');
    console.log(`   👉 Mở link này trên trình duyệt : http://localhost:${port}`);
    const lans = getLanIPv4List();
    for (const ip of lans) {
      console.log(`   👉 Mạng Wi-Fi/LAN (gửi cho bạn bè): http://${ip}:${port}`);
    }
    console.log('   👉 Nhấn Ctrl + C để dừng server.');
    console.log('');
  });
}
