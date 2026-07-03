const POMODORO = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
};

const MIN_DURATION_MS = 5 * 60 * 1000;
const MAX_DURATION_MS = 24 * 60 * 60 * 1000;
const STORAGE_KEY = 'cat-pomodoro-state';

export { POMODORO, MIN_DURATION_MS, MAX_DURATION_MS, STORAGE_KEY };

export function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function customDurationMs(hours, minutes) {
  return (hours * 60 + minutes) * 60 * 1000;
}

export function isValidCustomDuration(hours, minutes) {
  const h = Number(hours);
  const m = Number(minutes);
  if (h === 24 && m === 0) return true;
  if (h === 24 && m > 0) return false;
  const ms = customDurationMs(h, m);
  return ms >= MIN_DURATION_MS && ms <= MAX_DURATION_MS;
}

export function pomodoroPhaseDurationMs(phase) {
  switch (phase) {
    case 'focus':
      return POMODORO.focusMinutes * 60 * 1000;
    case 'shortBreak':
      return POMODORO.shortBreakMinutes * 60 * 1000;
    case 'longBreak':
      return POMODORO.longBreakMinutes * 60 * 1000;
    default:
      return POMODORO.focusMinutes * 60 * 1000;
  }
}

export function pomodoroPhaseLabel(phase) {
  switch (phase) {
    case 'focus':
      return 'Focus';
    case 'shortBreak':
      return 'Short Break';
    case 'longBreak':
      return 'Long Break';
    default:
      return 'Focus';
  }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota errors */
  }
}

export class TimerEngine {
  constructor() {
    this.mode = 'pomodoro';
    this.status = 'idle';
    this.customHours = 0;
    this.customMinutes = 25;
    this.pomodoroSession = 1;
    this.pomodoroPhase = 'focus';
    this.totalMs = pomodoroPhaseDurationMs('focus');
    this.remainingMs = this.totalMs;
    this.endTime = null;
    this.tickId = null;
    this.listeners = new Set();
    this.onFinish = null;
    this._restore();
  }

  _restore() {
    const saved = loadState();
    if (!saved) return;

    this.mode = saved.mode ?? 'pomodoro';
    this.customHours = saved.customHours ?? 0;
    this.customMinutes = saved.customMinutes ?? 25;
    this.pomodoroSession = saved.pomodoroSession ?? 1;
    this.pomodoroPhase = saved.pomodoroPhase ?? 'focus';

    if (saved.status === 'running' && saved.endTime) {
      this.status = 'running';
      this.endTime = saved.endTime;
      this.totalMs = saved.totalMs;
      this.remainingMs = Math.max(0, saved.endTime - Date.now());
      if (this.remainingMs <= 0) {
        this._finish();
      } else {
        this._startTick();
      }
    } else if (saved.status === 'paused') {
      this.status = 'paused';
      this.totalMs = saved.totalMs;
      this.remainingMs = saved.remainingMs;
    } else {
      this._applyDuration();
    }
  }

  _persist() {
    saveState({
      mode: this.mode,
      status: this.status,
      customHours: this.customHours,
      customMinutes: this.customMinutes,
      pomodoroSession: this.pomodoroSession,
      pomodoroPhase: this.pomodoroPhase,
      totalMs: this.totalMs,
      remainingMs: this.remainingMs,
      endTime: this.endTime,
    });
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snapshot));
    this._persist();
  }

  getSnapshot() {
    const phaseLabel =
      this.mode === 'pomodoro' ? pomodoroPhaseLabel(this.pomodoroPhase) : 'Custom';

    return {
      mode: this.mode,
      status: this.status,
      customHours: this.customHours,
      customMinutes: this.customMinutes,
      pomodoroSession: this.pomodoroSession,
      pomodoroPhase: this.pomodoroPhase,
      totalMs: this.totalMs,
      remainingMs: this.remainingMs,
      progress: this.totalMs > 0 ? 1 - this.remainingMs / this.totalMs : 0,
      phaseLabel,
      sessionLabel:
        this.mode === 'pomodoro'
          ? `Session ${this.pomodoroSession} of ${POMODORO.sessionsBeforeLongBreak} · ${phaseLabel}`
          : '',
      isValidCustom:
        this.mode === 'custom'
          ? isValidCustomDuration(this.customHours, this.customMinutes)
          : true,
    };
  }

  setMode(mode) {
    if (this.status === 'running') return;
    this.mode = mode;
    this.status = 'idle';
    this.endTime = null;
    this._stopTick();
    if (mode === 'pomodoro') {
      this.pomodoroSession = 1;
      this.pomodoroPhase = 'focus';
    }
    this._applyDuration();
    this._emit();
  }

  setCustomHours(hours) {
    if (this.status === 'running') return;
    this.customHours = Number(hours);
    if (this.mode === 'custom') {
      this._applyDuration();
      this._emit();
    }
  }

  setCustomMinutes(minutes) {
    if (this.status === 'running') return;
    this.customMinutes = Number(minutes);
    if (this.mode === 'custom') {
      this._applyDuration();
      this._emit();
    }
  }

  _applyDuration() {
    if (this.mode === 'custom') {
      this.totalMs = isValidCustomDuration(this.customHours, this.customMinutes)
        ? customDurationMs(this.customHours, this.customMinutes)
        : customDurationMs(0, 25);
    } else {
      this.totalMs = pomodoroPhaseDurationMs(this.pomodoroPhase);
    }
    if (this.status !== 'paused') {
      this.remainingMs = this.totalMs;
    }
  }

  start() {
    const snap = this.getSnapshot();
    if (this.mode === 'custom' && !snap.isValidCustom) return;

    if (this.status === 'paused') {
      this.status = 'running';
      this.endTime = Date.now() + this.remainingMs;
    } else {
      this.status = 'running';
      if (this.mode === 'custom') {
        this.totalMs = customDurationMs(this.customHours, this.customMinutes);
      }
      this.remainingMs = this.totalMs;
      this.endTime = Date.now() + this.remainingMs;
    }

    this._startTick();
    this._emit();
  }

  pause() {
    if (this.status !== 'running') return;
    this.status = 'paused';
    this.remainingMs = Math.max(0, this.endTime - Date.now());
    this.endTime = null;
    this._stopTick();
    this._emit();
  }

  reset() {
    this.status = 'idle';
    this.endTime = null;
    this._stopTick();

    if (this.mode === 'pomodoro') {
      this.pomodoroSession = 1;
      this.pomodoroPhase = 'focus';
    }

    this._applyDuration();
    this._emit();
  }

  skip() {
    if (this.mode !== 'pomodoro') return;
    this._stopTick();
    this.endTime = null;
    this._advancePomodoroPhase();
    this.status = 'idle';
    this._emit();
  }

  _startTick() {
    this._stopTick();
    this.tickId = setInterval(() => {
      this.remainingMs = Math.max(0, this.endTime - Date.now());
      if (this.remainingMs <= 0) {
        this._finish();
      } else {
        this._emit();
      }
    }, 200);
  }

  _stopTick() {
    if (this.tickId) {
      clearInterval(this.tickId);
      this.tickId = null;
    }
  }

  _finish() {
    this._stopTick();
    this.remainingMs = 0;
    this.status = 'finished';
    this.endTime = null;

    if (this.onFinish) this.onFinish(this.getSnapshot());

    if (this.mode === 'pomodoro') {
      this._advancePomodoroPhase();
    } else {
      this._applyDuration();
    }

    this.status = 'idle';
    this._emit();
  }

  _advancePomodoroPhase() {
    if (this.pomodoroPhase === 'focus') {
      if (this.pomodoroSession >= POMODORO.sessionsBeforeLongBreak) {
        this.pomodoroPhase = 'longBreak';
      } else {
        this.pomodoroPhase = 'shortBreak';
      }
    } else if (this.pomodoroPhase === 'shortBreak') {
      this.pomodoroSession += 1;
      this.pomodoroPhase = 'focus';
    } else {
      this.pomodoroSession = 1;
      this.pomodoroPhase = 'focus';
    }

    this.totalMs = pomodoroPhaseDurationMs(this.pomodoroPhase);
    this.remainingMs = this.totalMs;
  }
}
