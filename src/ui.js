import { formatTime } from './timer.js';

const RING_RADIUS = 160;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function initUI() {
  return {
    modeBtns: document.querySelectorAll('.mode-btn'),
    pickers: document.getElementById('pickers'),
    hoursSelect: document.getElementById('hours-select'),
    minutesSelect: document.getElementById('minutes-select'),
    validationHint: document.getElementById('validation-hint'),
    pomodoroInfo: document.getElementById('pomodoro-info'),
    pomodoroActions: document.getElementById('pomodoro-actions'),
    sessionBadge: document.getElementById('session-badge'),
    progressRing: document.getElementById('progress-ring'),
    clockDigits: document.getElementById('clock-digits'),
    clockLabel: document.getElementById('clock-label'),
    catSnooze: document.getElementById('cat-snooze'),
    btnStart: document.getElementById('btn-start'),
    btnPause: document.getElementById('btn-pause'),
    btnReset: document.getElementById('btn-reset'),
    btnSkip: document.getElementById('btn-skip'),
    customOnly: document.querySelectorAll('.custom-only'),
    pomodoroOnly: document.querySelectorAll('.pomodoro-only'),
  };
}

export function populatePickers(hoursSelect, minutesSelect) {
  for (let h = 0; h <= 24; h++) {
    const opt = document.createElement('option');
    opt.value = h;
    opt.textContent = h;
    hoursSelect.appendChild(opt);
  }

  for (let m = 0; m <= 55; m += 5) {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = String(m).padStart(2, '0');
    minutesSelect.appendChild(opt);
  }

  hoursSelect.value = '0';
  minutesSelect.value = '25';
}

export function render(snapshot, ui) {
  ui.clockDigits.textContent = formatTime(snapshot.remainingMs);
  ui.clockLabel.textContent = snapshot.phaseLabel;

  const offset = RING_CIRCUMFERENCE * (1 - snapshot.progress);
  ui.progressRing.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  ui.progressRing.style.strokeDashoffset = `${offset}`;

  if (snapshot.mode === 'pomodoro') {
    ui.sessionBadge.textContent = snapshot.sessionLabel;
  }

  ui.hoursSelect.value = String(snapshot.customHours);
  ui.minutesSelect.value = String(snapshot.customMinutes);

  const invalidCustom = snapshot.mode === 'custom' && !snapshot.isValidCustom;
  ui.validationHint.hidden = !invalidCustom;
  ui.btnStart.disabled = invalidCustom || snapshot.status === 'running';

  ui.btnPause.disabled = snapshot.status !== 'running';
  ui.btnStart.textContent = snapshot.status === 'paused' ? 'Resume' : 'Start';

  const isRunning = snapshot.status === 'running';
  ui.catSnooze.classList.toggle('snoozing-active', isRunning);
  ui.catSnooze.classList.toggle('snoozing-idle', !isRunning);

  document.body.dataset.mode = snapshot.mode;
  document.body.dataset.status = snapshot.status;
}

export function setModeUI(mode, ui) {
  ui.modeBtns.forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  ui.customOnly.forEach((el) => {
    el.hidden = mode !== 'custom';
  });
  ui.pomodoroOnly.forEach((el) => {
    el.hidden = mode !== 'pomodoro';
  });
}

export function playChime() {
  try {
    const ctx = new AudioContext();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + i * 0.15 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.15 + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.15);
      osc.stop(ctx.currentTime + i * 0.15 + 0.5);
    });
  } catch {
    /* audio unavailable */
  }
}

export function notifyComplete(label) {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    new Notification('Cat Pomodoro', { body: `${label} complete!` });
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then((perm) => {
      if (perm === 'granted') {
        new Notification('Cat Pomodoro', { body: `${label} complete!` });
      }
    });
  }
}

export function setupProgressRing(ring) {
  ring.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  ring.style.strokeDashoffset = '0';
  ring.style.transformOrigin = 'center';
  ring.style.transform = 'rotate(-90deg)';
}
