import type { RoomInteractable } from './room';

export interface InputCamera {
  rotation: { x: number; y: number };
}

export interface GameInputState {
  locked: boolean;
  gameActive: boolean;
  paused: boolean;
  inspecting: boolean;
  choosing: boolean;
}

export interface GameInputOptions {
  canvas: HTMLElement;
  camera: InputCamera;
  keys: Set<string>;
  pitchLimit: number;
  getState: () => GameInputState;
  setLocked: (value: boolean) => void;
  getCurrentTarget: () => RoomInteractable | null;
  getMouseSensitivity: () => number;
  getActiveModal: () => string;
  hasBlockingPanelOpen: () => boolean;
  consumeIgnoreNextMouseDelta: () => boolean;
  setIgnoreNextMouseDelta: (value: boolean) => void;
  onInspect: (target: RoomInteractable) => void;
  onToggleNotebook: () => void;
  onPause: () => void;
  onResumeFromPointerLock: () => void;
  onCloseNotebook: () => void;
  onResetClock: () => void;
  onMouseDebug: (value: string) => void;
}

export function applyMouseLook(
  rotation: { x: number; y: number },
  dx: number,
  dy: number,
  sensitivity: number,
  pitchLimit: number
): void {
  rotation.y -= dx * sensitivity;
  rotation.x = Math.max(-pitchLimit, Math.min(pitchLimit, rotation.x - dy * sensitivity));
}

export function canToggleNotebook(gameActive: boolean, locked: boolean, activeModal: string): boolean {
  return gameActive && (locked || activeModal === 'notebook');
}

export function shouldPauseAfterPointerUnlock(
  gameActive: boolean,
  paused: boolean,
  hasBlockingPanelOpen: boolean
): boolean {
  return gameActive && !paused && !hasBlockingPanelOpen;
}

export function registerGameInput(options: GameInputOptions): void {
  const {
    canvas, camera, keys, pitchLimit, getState, setLocked, getCurrentTarget,
    getMouseSensitivity, getActiveModal, hasBlockingPanelOpen,
    consumeIgnoreNextMouseDelta, setIgnoreNextMouseDelta, onInspect,
    onToggleNotebook, onPause, onResumeFromPointerLock,
    onCloseNotebook, onResetClock, onMouseDebug
  } = options;

  const onPointerLockChange = () => {
    const locked = document.pointerLockElement === canvas;
    setLocked(locked);
    if (locked) {
      onResumeFromPointerLock();
      setIgnoreNextMouseDelta(true);
      onResetClock();
      keys.clear();
      return;
    }

    keys.clear();
    onResetClock();
    setIgnoreNextMouseDelta(true);
    const state = getState();
    if (shouldPauseAfterPointerUnlock(state.gameActive, state.paused, hasBlockingPanelOpen())) onPause();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const state = getState();
    const debugInput = (phase: string) => {
      const debugWindow = window as Window & { __THE_LAST_CHOICE_TEST__?: unknown; __THE_LAST_CHOICE_INPUT_DEBUG__?: unknown };
      if (debugWindow.__THE_LAST_CHOICE_TEST__) debugWindow.__THE_LAST_CHOICE_INPUT_DEBUG__ = {
        phase, code: event.code, key: event.key, gameActive: state.gameActive, locked: state.locked,
        paused: state.paused, inspecting: state.inspecting, choosing: state.choosing,
        modal: getActiveModal(), targetId: getCurrentTarget()?.id ?? null
      };
    };
    if (event.code === 'KeyE') debugInput('received');
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'].includes(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
    if (event.code === 'KeyE') {
      const target = getCurrentTarget();
      const allowed = state.gameActive && state.locked && !state.paused && getActiveModal() === 'none' && !!target && !state.inspecting && !state.choosing;
      debugInput(allowed ? 'inspect' : 'blocked');
      if (allowed && target) onInspect(target);
    }
    if (event.code === 'KeyN' && !event.repeat && canToggleNotebook(state.gameActive, state.locked, getActiveModal())) {
      event.preventDefault();
      onToggleNotebook();
    }
    if (event.code === 'Escape') {
      keys.clear();
      if (getActiveModal() === 'notebook') {
        onCloseNotebook();
        if (getState().gameActive) canvas.requestPointerLock();
        return;
      }
      if (state.gameActive && getActiveModal() === 'none' && !state.inspecting && !state.choosing) {
        onPause();
        document.exitPointerLock();
      }
    }
  };

  const onKeyUp = (event: KeyboardEvent) => { keys.delete(event.code); };

  const onMouseMove = (event: MouseEvent) => {
    const hasLock = document.pointerLockElement === canvas;
    const dx = event.movementX ?? 0;
    const dy = event.movementY ?? 0;
    onMouseDebug(`마우스: 잠금=${hasLock ? '예' : '아니오'} dx=${dx} dy=${dy}`);
    const state = getState();
    if (!hasLock || !state.gameActive || state.paused || state.inspecting || state.choosing) return;
    if (consumeIgnoreNextMouseDelta()) return;
    applyMouseLook(camera.rotation, dx, dy, getMouseSensitivity(), pitchLimit);
  };

  const resetInputAfterFocusChange = () => {
    keys.clear();
    onResetClock();
    setIgnoreNextMouseDelta(true);
  };

  const handleFocusLoss = () => {
    resetInputAfterFocusChange();
    if (getState().gameActive && !hasBlockingPanelOpen()) onPause();
  };

  document.addEventListener('pointerlockchange', onPointerLockChange);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('mousemove', onMouseMove, true);
  window.addEventListener('blur', handleFocusLoss);
  window.addEventListener('focus', resetInputAfterFocusChange);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) handleFocusLoss();
    else resetInputAfterFocusChange();
  });
  canvas.addEventListener('click', () => {
    const state = getState();
    if (state.gameActive && !state.locked && !state.paused && !state.inspecting && !state.choosing) canvas.requestPointerLock();
  });
}
