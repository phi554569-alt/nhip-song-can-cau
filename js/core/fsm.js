/**
 * Finite State Machine (FSM) for the fishing game with an independent `paused` flag.
 * Separates gameplay states from overlay screens (SHOP, JOURNAL, MAP) cleanly.
 */

import { GAME_STATES, OVERLAY_STATES } from '../config/constants.js?v=21';

export class GameFSM {
  constructor(initialState = GAME_STATES.MENU) {
    this.state = initialState;
    this.previousState = null;
    this.returnStateFromOverlay = GAME_STATES.IDLE;
    this.stateElapsed = 0;
    this.paused = false;

    this._enterHooks = new Map();
    this._exitHooks = new Map();
    this._listeners = new Set();
  }

  onEnter(state, fn) {
    if (!this._enterHooks.has(state)) this._enterHooks.set(state, []);
    this._enterHooks.get(state).push(fn);
  }

  onExit(state, fn) {
    if (!this._exitHooks.has(state)) this._exitHooks.set(state, []);
    this._exitHooks.get(state).push(fn);
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  is(state) {
    return this.state === state;
  }

  isAny(...states) {
    return states.includes(this.state);
  }

  isOverlayOpen() {
    return OVERLAY_STATES.has(this.state);
  }

  isSimulationPaused() {
    return this.paused || this.state === GAME_STATES.MENU || this.isOverlayOpen();
  }

  setPaused(flag) {
    const next = Boolean(flag);
    if (this.paused === next) return;
    this.paused = next;
    this._notify('pause', { paused: this.paused, state: this.state });
  }

  togglePause() {
    if (this.state === GAME_STATES.MENU) return;
    this.setPaused(!this.paused);
  }

  transition(nextState, payload = {}) {
    if (!Object.values(GAME_STATES).includes(nextState)) {
      throw new Error(`Invalid FSM state: ${nextState}`);
    }
    const prevState = this.state;
    if (prevState === nextState && !payload.force) return false;

    // Remember return target when opening an overlay from gameplay
    if (OVERLAY_STATES.has(nextState) && !OVERLAY_STATES.has(prevState) && prevState !== GAME_STATES.MENU) {
      this.returnStateFromOverlay = prevState;
    }

    const exitList = this._exitHooks.get(prevState);
    if (exitList) {
      for (const fn of exitList) fn({ from: prevState, to: nextState, payload });
    }

    this.previousState = prevState;
    this.state = nextState;
    this.stateElapsed = 0;

    const enterList = this._enterHooks.get(nextState);
    if (enterList) {
      for (const fn of enterList) fn({ from: prevState, to: nextState, payload });
    }

    this._notify('transition', { from: prevState, to: nextState, payload });
    return true;
  }

  closeOverlay() {
    if (!this.isOverlayOpen()) return false;
    const target = this.returnStateFromOverlay || GAME_STATES.IDLE;
    return this.transition(target, { fromOverlay: true });
  }

  tick(dt) {
    if (!this.isSimulationPaused()) {
      this.stateElapsed += dt;
    }
  }

  _notify(eventType, detail) {
    for (const fn of this._listeners) {
      fn(eventType, detail);
    }
  }
}
