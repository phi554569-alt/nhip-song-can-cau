/**
 * Renders remote online players fishing together in the same lake!
 * - Places peer anglers naturally along the left/right edges of the dock/bank
 *   based on their spot number relative to yours (`peer.spot - mySpot`).
 * - Shows each peer's personal shirt color, bending fishing rod, live taut/sagging line,
 *   water bobber, floating nameplate (`Name · Ô #X`), live `❗`/`🔥`/`🥅` action cues,
 *   and celebratory `🏆` catch banner!
 */

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function drawRemotePeers(
  ctx,
  {
    peers,
    mySpot = 1,
    layout,
    waterToScreen,
    atmosphere,
    cameraMode = 'third',
    angBlend = 0,
    orbitBlend = 0,
    sideFacing = 1,
    projectWorld = null,
  }
) {
  if (!peers || peers.size === 0) return;

  const list = [...peers.values()].sort((a, b) => (a.spot || 0) - (b.spot || 0));
  const L = layout;
  const dl = atmosphere?.daylight ?? 0.9;
  const now = performance.now();

  // Split peers cleanly onto left wing (lower spot numbers) & right wing (higher spot numbers)
  const leftPeers = [];
  const rightPeers = [];
  for (const p of list) {
    if ((p.spot || 1) < mySpot) leftPeers.push(p);
    else rightPeers.push(p);
  }
  // Closer spot numbers sit closer to center wing; farther pegs sit nearer the edge
  leftPeers.sort((a, b) => (b.spot || 0) - (a.spot || 0));
  rightPeers.sort((a, b) => (a.spot || 0) - (b.spot || 0));

  const slots = [];
  leftPeers.slice(0, 4).forEach((p, idx) => {
    const xRatio = clamp(0.19 - idx * 0.048, 0.045, 0.24);
    const scale = clamp(0.76 - idx * 0.08, 0.52, 0.78);
    slots.push({ peer: p, side: -1, xRatio, scale, idx });
  });
  rightPeers.slice(0, 4).forEach((p, idx) => {
    const xRatio = clamp(0.82 + idx * 0.048, 0.76, 0.955);
    const scale = clamp(0.76 - idx * 0.08, 0.52, 0.78);
    slots.push({ peer: p, side: 1, xRatio, scale, idx });
  });

  const baseS = clamp(L.height / 720, 0.68, 1.25);
  const isFirstPerson = cameraMode === 'first';
  const ab = isFirstPerson ? 0 : clamp(angBlend || 0, 0, 1);

  ctx.save();
  for (const { peer, side, xRatio, scale, idx } of slots) {
    let s = baseS * scale;
    const walkDelta = ((peer.smoothWx ?? peer.wx ?? 0.54) - 0.54) * 38 * s;
    let px = clamp(L.width * xRatio + walkDelta, 24, L.width - 24);
    // In 3rd-person view, plant feet strictly ON the foreground dock/shore below L.shoreY!
    let py = clamp(L.shoreY + 34 * baseS - (1 - scale) * 10 * baseS, L.shoreY + 22 * baseS, L.height - 6);

    // In 90-degree side view, anchor remote peers along the 3D pier (follows full 360° camera orbit!)
    const peerFacing = sideFacing < 0 ? -1 : 1;
    if (ab > 0.005) {
      const peerWorldX = clamp(side * (3.6 + idx * 2.5), -11.5, 11.5);
      const proj = projectWorld ? projectWorld(peerWorldX, 0.94, 4.8) : null;
      if (orbitBlend > 0.35 && !proj) continue;
      const maxAngX = orbitBlend > 0.01 ? L.width - 22 : L.width * 0.34;
      const angPx = proj
        ? clamp(proj.sx * L.width, 22, maxAngX)
        : clamp(L.width * (0.175 - peerWorldX * 0.008), 22, maxAngX);
      const angPy = proj
        ? clamp(proj.sy * L.height + 6 * baseS, L.waterY + 34, L.height - 14)
        : clamp(L.height * (0.63 + peerWorldX * 0.018), L.waterY + 34, L.height - 14);
      const angS = baseS * clamp(0.56 + (side > 0 ? 0.09 : -0.07) - idx * 0.04, 0.36, 0.72);
      px = px + (angPx - px) * ab;
      py = py + (angPy - py) * ab;
      s = s + (angS - s) * ab;
    }

    // 1) Compute peer's water bobber coordinate shifted into their wing so center stays uncluttered
    const bWx = clamp(
      side < 0 ? 0.06 + (peer.smoothBobberWx ?? 0.5) * 0.34 : 0.6 + (peer.smoothBobberWx ?? 0.5) * 0.34,
      0.04,
      0.96
    );
    const bWy = clamp(peer.smoothBobberWy ?? 0.45, 0.08, 0.88);
    const bobPos = waterToScreen(bWx, bWy);

    // 2) Rod geometry:
    //    - In 1st-person POV (looking out over open water from the edge of the dock),
    //      NEVER draw peer bodies standing on the water! Instead, draw their fishing rods
    //      extending naturally in from the far left/right foreground shore edges beside you.
    const bend = clamp(peer.smoothRodBend ?? peer.rodBend ?? 0, 0, 1.2);
    const angle = (peer.rodAngle || 0) * 0.45 + side * -0.22;
    let buttX;
    let buttY;
    let tipX;
    let tipY;
    let ctrlX;
    let ctrlY;

    if (isFirstPerson) {
      buttX = side < 0 ? -18 * baseS : L.width + 18 * baseS;
      buttY = L.height + 24 * baseS - idx * 14 * baseS;
      const reachX = side < 0
        ? L.width * clamp(0.14 - idx * 0.025, 0.05, 0.16)
        : L.width * clamp(0.86 + idx * 0.025, 0.84, 0.95);
      const baseTipY = L.waterY + L.waterH * clamp(0.34 + idx * 0.08, 0.30, 0.56);
      tipX = reachX + Math.sin(angle) * 26 * baseS + (peer.bobberActive ? (bobPos.x - reachX) * bend * 0.14 : 0);
      tipY = baseTipY + bend * 42 * baseS;
      ctrlX = (buttX + tipX) * 0.5 + side * -12 * baseS;
      ctrlY = (buttY + tipY) * 0.5 - 32 * baseS;
    } else {
      buttX = px + (ab > 0.5 ? 12 * s * peerFacing : side * -12 * s);
      buttY = py - 42 * s;
      const rodLen = 118 * s;
      const rearTipX = buttX + Math.sin(angle) * rodLen * 0.65 + (peer.bobberActive ? (bobPos.x - buttX) * bend * 0.16 : 0);
      const rearTipY = buttY - rodLen * (0.9 - bend * 0.25);
      const sideTipX = buttX + rodLen * 0.88 * peerFacing + (peer.bobberActive ? (bobPos.x - buttX) * bend * 0.14 : 0);
      const sideTipY = buttY - rodLen * (0.48 - bend * 0.28);
      tipX = rearTipX + (sideTipX - rearTipX) * ab;
      tipY = rearTipY + (sideTipY - rearTipY) * ab;
      ctrlX = (buttX + tipX) * 0.5;
      ctrlY = (buttY + tipY) * 0.5 - 24 * s;
    }

    // 3) Peer's Bobber + Fishing Line on the water!
    if (peer.bobberActive) {
      const isFighting = peer.state === 'REELING';
      const isBiting = peer.state === 'BITE';
      const bobY = bobPos.y + Math.sin(now * 0.005 + (peer.spot || 1)) * 2;

      // Water ripple ring under peer's bobber
      ctx.strokeStyle = isFighting && peer.isSurging ? 'rgba(255, 118, 92, 0.72)' : 'rgba(220, 248, 255, 0.42)';
      ctx.lineWidth = isFighting ? 2 : 1.1;
      const ringR = isFighting ? 12 + Math.sin(now * 0.02) * 4 : 7;
      ctx.beginPath();
      ctx.ellipse(bobPos.x, bobY + 2, ringR, ringR * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny red/white bobber (unless submerged on BITE)
      if (!isBiting) {
        const br = 4.2 * (0.7 + bWy * 0.35);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(bobPos.x, bobY, br, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = peer.color || '#ef4444';
        ctx.beginPath();
        ctx.arc(bobPos.x, bobY, br, Math.PI, Math.PI * 2);
        ctx.fill();
      }

      // Fishing line connecting peer's rod tip to bobber
      const tension = clamp(peer.tension || 0, 0, 1);
      ctx.strokeStyle =
        isFighting && tension > 0.72
          ? 'rgba(255, 82, 82, 0.82)'
          : isFighting && tension > 0.45
          ? 'rgba(255, 214, 102, 0.78)'
          : 'rgba(235, 248, 255, 0.55)';
      ctx.lineWidth = isFighting ? 1.5 : 1.0;
      const sag = isFighting ? 4 : 18;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo((tipX + bobPos.x) * 0.5, (tipY + bobY) * 0.5 + sag, bobPos.x, bobY);
      ctx.stroke();

      // Peer `!` bite icon right above their bobber!
      if (isBiting) {
        ctx.fillStyle = '#ff3b47';
        ctx.beginPath();
        ctx.arc(bobPos.x, bobY - 18, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '900 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', bobPos.x, bobY - 17.5);
      }
    }

    // 4) Peer Angler Figure on the shore/dock wing (3rd-person view ONLY — never float on water in 1st-person!)
    let hy = tipY;
    if (!isFirstPerson) {
      ctx.globalAlpha = 0.92;
      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(px, py + 2 * s, 22 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      ctx.fillStyle = dl < 0.4 ? '#222b3a' : '#374151';
      ctx.beginPath();
      ctx.roundRect(px - 10 * s, py - 30 * s, 8 * s, 28 * s, 3 * s);
      ctx.roundRect(px + 2 * s, py - 30 * s, 8 * s, 28 * s, 3 * s);
      ctx.fill();

      // Torso wearing peer's distinctive color!
      const topY = py - 66 * s + Math.sin(now * 0.002 + (peer.spot || 0)) * 1.2 * s;
      ctx.fillStyle = peer.color || '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(px - 15 * s, topY, 30 * s, 38 * s, 8 * s);
      ctx.fill();

      // Head + Straw hat
      hy = topY - 11 * s;
      ctx.fillStyle = '#3a2a20';
      ctx.beginPath();
      ctx.arc(px, hy, 8.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8cf8a';
      ctx.beginPath();
      ctx.ellipse(px, hy - 5 * s, 18 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(px, hy - 6.5 * s, 10 * s, 8.5 * s, 0, Math.PI, 0);
      ctx.fill();
    }

    // Peer's Fishing Rod
    ctx.globalAlpha = isFirstPerson ? 0.88 : 0.94;
    ctx.strokeStyle = peer.rodColor || '#c9a66b';
    ctx.lineWidth = (isFirstPerson ? 4.2 * baseS : 3.2 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(buttX, buttY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.stroke();

    // 5) Floating Nameplate + Peg Badge + Live Action / Voice Speaking Indicator
    const voiceIcon = peer.micOn ? (peer.speaking ? '🔊' : '🎙️') : '';
    const statusIcon =
      peer.state === 'BITE'
        ? '❗'
        : peer.state === 'REELING'
        ? peer.isSurging
          ? '🔥'
          : '🎣'
        : peer.netActive
        ? '🥅'
        : '';
    const prefix = [voiceIcon, statusIcon].filter(Boolean).join(' ');
    const tagText = `${prefix ? prefix + ' ' : ''}${peer.name} · Ô #${peer.spot || '?'}`;
    ctx.font = `700 ${Math.max(10, Math.round(11 * baseS))}px system-ui, "Segoe UI", sans-serif`;
    const tw = ctx.measureText(tagText).width;
    const anchorX = isFirstPerson
      ? clamp(side < 0 ? tw * 0.5 + 16 : L.width - tw * 0.5 - 16, tw * 0.5 + 12, L.width - tw * 0.5 - 12)
      : clamp(px, tw * 0.5 + 12, L.width - tw * 0.5 - 12);
    const tagY = isFirstPerson
      ? clamp(tipY - 18 * baseS, L.waterY + 18, L.shoreY - 90)
      : hy - 24 * s;
    const isTalking = Boolean(peer.micOn && peer.speaking);
    ctx.fillStyle = isTalking ? 'rgba(10, 52, 44, 0.9)' : 'rgba(7, 19, 31, 0.78)';
    ctx.strokeStyle = isTalking ? '#34d399' : peer.color || '#38bdf8';
    ctx.lineWidth = isTalking ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.roundRect(anchorX - tw * 0.5 - 7, tagY - 9, tw + 14, 18, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#eef7ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, anchorX, tagY + 0.5);

    // 6) Brief celebratory catch banner above peer when they land a fish!
    let extraTop = 0;
    if (peer.catchBanner && peer.catchBannerUntil > now) {
      ctx.font = `800 ${Math.max(10.5, Math.round(11.5 * baseS))}px system-ui, sans-serif`;
      const cw = ctx.measureText(peer.catchBanner).width;
      const cx = clamp(anchorX, cw * 0.5 + 12, L.width - cw * 0.5 - 12);
      const cy = tagY - 22;
      ctx.fillStyle = 'rgba(22, 46, 36, 0.9)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(cx - cw * 0.5 - 8, cy - 10, cw + 16, 20, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.fillText(peer.catchBanner, cx, cy + 0.5);
      extraTop = 24;
    }

    // 7) Comic speech bubble right above peer's badge when they chat!
    if (peer.chatBubble && peer.chatBubbleUntil > now) {
      const rem = (peer.chatBubbleUntil - now) / 1000;
      const alpha = rem < 0.6 ? clamp(rem / 0.6, 0, 1) : 1;
      const raw = peer.chatBubble.length > 52 ? peer.chatBubble.slice(0, 51) + '…' : peer.chatBubble;
      const lines = raw.length > 26 ? [raw.slice(0, 26).trim(), raw.slice(26).trim()] : [raw];
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.max(10.5, Math.round(11.5 * baseS))}px system-ui, "Segoe UI", sans-serif`;
      const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const padX = 9 * baseS;
      const lineH = 14 * baseS;
      const bw = maxW + padX * 2;
      const bh = lines.length * lineH + 9 * baseS;
      const bx = clamp(anchorX, bw * 0.5 + 10, L.width - bw * 0.5 - 10);
      const by = tagY - 18 - extraTop - bh * 0.5;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.strokeStyle = peer.color || '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(bx - bw * 0.5, by - bh * 0.5, bw, bh, 10 * baseS);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.beginPath();
      ctx.moveTo(bx - 4.5, by + bh * 0.5 - 1);
      ctx.lineTo(bx + 4.5, by + bh * 0.5 - 1);
      ctx.lineTo(bx, by + bh * 0.5 + 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0c1f33';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((line, idx) => {
        const ly = by - ((lines.length - 1) * lineH) * 0.5 + idx * lineH;
        ctx.fillText(line, bx, ly + 0.5);
      });
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
