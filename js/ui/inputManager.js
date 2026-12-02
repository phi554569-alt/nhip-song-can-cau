/**
 * Unified Desktop (Mouse + Keyboard) & Mobile Multi-Touch Input Manager.
 * Tracks multiple simultaneous touch pointers safely without breaking aim or reeling.
 */

export class InputManager {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.activePointers = new Map(); // pointerId -> { x, y, pointerType }
    this.primaryPointerId = null;
    this.pointerPos = { x: 0, y: 0 };
    this.pointerInside = false;
    this.orbitDrag = null; // { pointerId, button, startX, startY, lastX, lastY, dragged }

    this.spaceHeld = false;
    this.keys = new Set();
    this.virtualMove = { dx: 0, dy: 0 };

    this._bindEvents();
  }

  setVirtualMove(dx, dy) {
    this.virtualMove.dx = dx;
    this.virtualMove.dy = dy;
  }

  isPrimaryActionHeld() {
    return this.activePointers.size > 0 || this.spaceHeld;
  }

  /**
   * Mouse/touch pointer controls fishing rod steering relative to the angler's position.
   * (Arrow keys / WASD are dedicated to moving the angler character!)
   */
  getSteerAxis(anglerWx = 0.54) {
    if (this.pointerInside && this.canvas.clientWidth > 0) {
      const normX = this.pointerPos.x / this.canvas.clientWidth;
      return Math.max(-1, Math.min(1, (normX - anglerWx) * 2.4));
    }
    return 0;
  }

  /**
   * Arrow keys (and WASD) move the angler character along the shore / dock.
   */
  getMoveVector() {
    let dx = this.virtualMove.dx || 0;
    let dy = this.virtualMove.dy || 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) dx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) dx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) dy -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) dy += 1;
    return { dx: Math.max(-1, Math.min(1, dx)), dy: Math.max(-1, Math.min(1, dy)) };
  }

  clearHeldInputs() {
    this.activePointers.clear();
    this.primaryPointerId = null;
    this.spaceHeld = false;
    this._endOrbitDrag(false);
  }

  _endOrbitDrag(fireTapAction = false) {
    if (!this.orbitDrag) return;
    const prev = this.orbitDrag;
    this.orbitDrag = null;
    this.canvas?.classList?.remove?.('orbiting');
    if (fireTapAction && !prev.dragged) {
      if (prev.button === 2) {
        if (this.cb.onSecondaryAction) this.cb.onSecondaryAction();
        else this.cb.onRetrieveRequest?.();
      } else if (prev.button === 1) {
        this.cb.onOrbitReset?.();
      }
    }
  }

  _getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  _bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.cb.canOrbitCamera?.()) return;
        e.preventDefault();
        this.cb.onOrbitZoom?.(e.deltaY);
      },
      { passive: false }
    );

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.cb.isFarmActive?.()) return;
      const coords = this._getCanvasCoords(e);
      const canOrbit = Boolean(this.cb.canOrbitCamera?.());

      // In Góc 90°, Right-drag, Middle-drag, or Alt+Left-drag smoothly orbits the 3D camera!
      // Quick right-click (<= 5px drag) STILL fires Secondary Action (retrieve / rhythm beat)!
      if (e.pointerType === 'mouse') {
        const isOrbitBtn = e.button === 2 || e.button === 1 || (e.button === 0 && e.altKey);
        if (canOrbit && isOrbitBtn) {
          e.preventDefault();
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch (_) {}
          this.orbitDrag = {
            pointerId: e.pointerId,
            button: e.button,
            startX: coords.x,
            startY: coords.y,
            lastX: coords.x,
            lastY: coords.y,
            dragged: false,
          };
          if (e.button === 1 || e.altKey) {
            this.canvas?.classList?.add?.('orbiting');
          }
          return;
        }
        // Outside Góc 90°: right-click immediately triggers Rhythm Beat or quick retrieve
        if (e.button === 2) {
          e.preventDefault();
          if (this.cb.onSecondaryAction) this.cb.onSecondaryAction();
          else this.cb.onRetrieveRequest?.();
          return;
        }
        if (e.button !== 0) return;
      }

      this.pointerPos = coords;
      this.pointerInside = true;

      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}

      const wasEmpty = this.activePointers.size === 0;
      this.activePointers.set(e.pointerId, { ...coords, pointerType: e.pointerType });
      if (this.primaryPointerId === null) {
        this.primaryPointerId = e.pointerId;
      }

      // First press or extra multi-touch tap triggers instant strike/action start
      this.cb.onPointerMove?.(coords.x, coords.y, e.pointerType);
      this.cb.onActionPress?.({ isFirstPointer: wasEmpty, x: coords.x, y: coords.y, pointerType: e.pointerType });
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const coords = this._getCanvasCoords(e);
      if (this.orbitDrag && this.orbitDrag.pointerId === e.pointerId) {
        const dx = coords.x - this.orbitDrag.lastX;
        const dy = coords.y - this.orbitDrag.lastY;
        const totalDist = Math.hypot(coords.x - this.orbitDrag.startX, coords.y - this.orbitDrag.startY);
        if (!this.orbitDrag.dragged && totalDist > 5) {
          this.orbitDrag.dragged = true;
          this.canvas?.classList?.add?.('orbiting');
        }
        this.orbitDrag.lastX = coords.x;
        this.orbitDrag.lastY = coords.y;
        if (this.orbitDrag.dragged) {
          this.cb.onOrbitDrag?.(dx, dy);
        }
        return;
      }
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { ...coords, pointerType: e.pointerType });
      }
      if (this.primaryPointerId === null || this.primaryPointerId === e.pointerId) {
        this.pointerPos = coords;
        this.pointerInside = true;
        this.cb.onPointerMove?.(coords.x, coords.y, e.pointerType);
      }
    });

    const endPointer = (e) => {
      if (this.orbitDrag && this.orbitDrag.pointerId === e.pointerId) {
        this._endOrbitDrag(e.type === 'pointerup');
        return;
      }
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.delete(e.pointerId);
      if (this.primaryPointerId === e.pointerId) {
        const remaining = this.activePointers.keys().next();
        this.primaryPointerId = remaining.done ? null : remaining.value;
      }
      if (this.activePointers.size === 0 && !this.spaceHeld) {
        this.cb.onActionRelease?.();
      }
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);

    this.canvas.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && this.activePointers.size === 0) {
        this.pointerInside = false;
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.cb.isFarmActive?.()) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        if (e.code === 'Escape') {
          e.target.blur?.();
        }
        return;
      }

      if (e.code === 'Enter' && !e.repeat) {
        if (this.cb.onFocusChat?.()) {
          e.preventDefault();
          return;
        }
      }

      if (
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown'
      ) {
        e.preventDefault();
      }

      this.keys.add(e.code);

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && !this.spaceHeld) {
          this.spaceHeld = true;
          this.cb.onActionPress?.({ isFirstPointer: this.activePointers.size === 0, keyboard: true });
        }
      } else if (e.code === 'KeyC' && !e.repeat) {
        this.cb.onToggleCamera?.();
      } else if ((e.code === 'Digit1' || e.code === 'Numpad1') && !e.repeat) {
        this.cb.onSetCamera?.('first');
      } else if ((e.code === 'Digit2' || e.code === 'Numpad2') && !e.repeat) {
        this.cb.onSetCamera?.('angled');
      } else if ((e.code === 'Digit3' || e.code === 'Numpad3') && !e.repeat) {
        this.cb.onSetCamera?.('third');
      } else if ((e.code === 'Digit4' || e.code === 'Numpad4') && !e.repeat) {
        this.cb.onToggleUnderwaterCam?.();
      } else if ((e.code === 'Digit5' || e.code === 'Numpad5') && !e.repeat) {
        this.cb.onTogglePhotoMode?.();
      } else if ((e.code === 'Digit6' || e.code === 'Numpad6') && !e.repeat) {
        this.cb.onToggleBoat?.();
      } else if ((e.code === 'Digit7' || e.code === 'Numpad7') && !e.repeat) {
        this.cb.onTrapAction?.();
      } else if ((e.code === 'Digit8' || e.code === 'Numpad8') && !e.repeat) {
        this.cb.onToggleSquidLamp?.();
      } else if ((e.code === 'Digit9' || e.code === 'Numpad9') && !e.repeat) {
        this.cb.onCycleRadio?.();
      } else if ((e.code === 'Digit0' || e.code === 'Numpad0') && !e.repeat) {
        this.cb.onToggleFarm?.();
      } else if (e.code === 'KeyR' && !e.repeat) {
        this.cb.onRetrieveRequest?.();
      } else if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
        this.cb.onPauseOrEscape?.();
      } else if (e.code === 'KeyB' && !e.repeat) {
        this.cb.onToggleOverlay?.('SHOP');
      } else if (e.code === 'KeyI' && !e.repeat) {
        this.cb.onToggleOverlay?.('INVENTORY');
      } else if (e.code === 'KeyL' && !e.repeat) {
        this.cb.onToggleOverlay?.('SPOT_DRAW');
      } else if (e.code === 'KeyT' && !e.repeat) {
        this.cb.onToggleOverlay?.('MULTIPLAYER');
      } else if (e.code === 'KeyU' && !e.repeat) {
        this.cb.onToggleMic?.();
      } else if (e.code === 'KeyY' && !e.repeat) {
        this.cb.onToggleDeafen?.();
      } else if (e.code === 'KeyJ' && !e.repeat) {
        this.cb.onToggleOverlay?.('JOURNAL');
      } else if (e.code === 'KeyM' && !e.repeat) {
        this.cb.onToggleOverlay?.('MAP');
      } else if (e.code === 'KeyV' && !e.repeat) {
        this.cb.onToggleMute?.();
      } else if (e.code === 'KeyG' && !e.repeat) {
        this.cb.onPlaceNest?.();
      } else if (e.code === 'KeyF' && !e.repeat) {
        this.cb.onScoopNet?.();
      } else if (e.code === 'KeyE' && !e.repeat) {
        this.cb.onEat?.();
      } else if (e.code === 'KeyQ' && !e.repeat) {
        this.cb.onDrink?.();
      } else if (e.code === 'KeyX' && !e.repeat) {
        this.cb.onCycleRig?.();
      } else if (e.code === 'KeyH' && !e.repeat) {
        this.cb.onToggleOverlay?.('HUB');
      } else if (e.code === 'KeyK' && !e.repeat) {
        this.cb.onToggleHeadlamp?.();
      } else if (e.code === 'KeyZ' && !e.repeat) {
        this.cb.onToggleSonar?.();
      } else if (e.code === 'KeyN' && !e.repeat) {
        this.cb.onStandRodAction?.();
      } else if (e.code === 'KeyO' && !e.repeat) {
        this.cb.onOpenCampfire?.();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') {
        this.spaceHeld = false;
        if (this.activePointers.size === 0) {
          this.cb.onActionRelease?.();
        }
      }
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.clearHeldInputs();
    });
  }
}
