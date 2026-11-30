/**
 * Artistic 360° Photo Mode Controller:
 * - Freezes simulation while keeping 360° mouse-orbit, pitch tilt & zoom LIVE!
 * - Hides gameplay HUD and applies 6 real-time cinematic filters + vignette + watermark
 * - Composites WebGL 3D canvas + 2D Gameplay canvas into a crisp full-res PNG download!
 */

import { PHOTO_FILTERS } from '../core/v3Systems.js?v=21';

export class PhotoModeController {
  constructor(elements, callbacks = {}) {
    this.el = elements;
    this.cb = callbacks;
    this.active = false;
    this.filterId = 'none';
    this.vignette = true;
    this.watermark = true;
    this._bindEvents();
  }

  _bindEvents() {
    this.el.btnPhotoCapture?.addEventListener('click', () => this.capturePNG());
    this.el.btnPhotoResetAngle?.addEventListener('click', () => this.cb.onResetAngle?.());
    this.el.btnPhotoClose?.addEventListener('click', () => this.exit());
    this.el.photoVignetteToggle?.addEventListener('change', (e) => {
      this.vignette = Boolean(e.target.checked);
      this._applyPreviewStyle();
    });
    this.el.photoWatermarkToggle?.addEventListener('change', (e) => {
      this.watermark = Boolean(e.target.checked);
    });
    this.el.photoZoomSlider?.addEventListener('input', (e) => {
      const zoom = Number(e.target.value);
      this.cb.onSetZoom?.(zoom);
    });
  }

  enter() {
    if (this.active) return;
    this.active = true;
    this.filterId = 'none';
    this._renderFilterChips();
    this._applyPreviewStyle();
    this.el.photoOverlay?.classList.remove('hidden');
    this.el.gameRoot?.classList.add('photo-mode-active');
    this.cb.onEnter?.();
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.filterId = 'none';
    this._applyPreviewStyle();
    this.el.photoOverlay?.classList.add('hidden');
    this.el.gameRoot?.classList.remove('photo-mode-active');
    this.cb.onExit?.();
  }

  toggle() {
    if (this.active) this.exit();
    else this.enter();
  }

  _renderFilterChips() {
    const host = this.el.photoFilterBar;
    if (!host) return;
    host.innerHTML = '';
    for (const f of PHOTO_FILTERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-pill ${this.filterId === f.id ? 'active' : ''}`;
      btn.textContent = f.name;
      btn.addEventListener('click', () => {
        this.filterId = f.id;
        this._applyPreviewStyle();
        this._renderFilterChips();
      });
      host.appendChild(btn);
    }
  }

  _getCurrentFilterCss() {
    return PHOTO_FILTERS.find((f) => f.id === this.filterId)?.css || 'none';
  }

  _applyPreviewStyle() {
    const css = this.active ? this._getCurrentFilterCss() : 'none';
    if (this.el.bg3dCanvas?.style) this.el.bg3dCanvas.style.filter = css;
    if (this.el.gameCanvas?.style) this.el.gameCanvas.style.filter = css;
    this.el.photoVignetteEl?.classList.toggle('hidden', !this.active || !this.vignette);
  }

  /** Composites #bg-3d-canvas + #game-canvas + cinematic filter + vignette + watermark into a PNG download! */
  capturePNG() {
    const bgCanvas = this.el.bg3dCanvas;
    const fgCanvas = this.el.gameCanvas;
    if (!fgCanvas) return null;

    const w = fgCanvas.width || 1280;
    const h = fgCanvas.height || 720;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    const filterCss = this._getCurrentFilterCss();
    ctx.save();
    if (filterCss && filterCss !== 'none' && 'filter' in ctx) {
      ctx.filter = filterCss;
    }
    if (bgCanvas && bgCanvas.width > 0 && bgCanvas.height > 0) {
      ctx.drawImage(bgCanvas, 0, 0, w, h);
    }
    ctx.drawImage(fgCanvas, 0, 0, w, h);
    ctx.restore();

    if (this.vignette) {
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2, 8, 18, 0.52)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.watermark) {
      const meta = this.cb.getWatermarkMeta?.() || { zoneName: 'Hồ Câu', playerName: 'Cần Thủ' };
      const pad = Math.round(Math.min(w, h) * 0.028);
      const fontSize = Math.max(15, Math.round(h * 0.024));
      ctx.save();
      ctx.font = `800 ${fontSize}px system-ui, "Segoe UI", sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
      ctx.fillText(`🎣 Nhịp Sóng Cần Câu · ${meta.zoneName} · ${meta.playerName}`, w - pad, h - pad);
      ctx.restore();
    }

    // Crisp camera shutter flash!
    if (this.el.photoFlash) {
      this.el.photoFlash.classList.remove('flash');
      void this.el.photoFlash.offsetWidth;
      this.el.photoFlash.classList.add('flash');
    }

    let dataUrl = null;
    try {
      dataUrl = out.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `nhip-song-can-cau-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (_) {}

    this.cb.onCaptured?.(dataUrl);
    return dataUrl;
  }
}
