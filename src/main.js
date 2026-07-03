import './styles/main.css';
import { TimerEngine } from './timer.js';
import {
  initUI,
  populatePickers,
  render,
  setModeUI,
  playChime,
  notifyComplete,
  setupProgressRing,
} from './ui.js';

const timer = new TimerEngine();
const ui = initUI();

populatePickers(ui.hoursSelect, ui.minutesSelect);
setupProgressRing(ui.progressRing);

function update(snapshot) {
  render(snapshot, ui);
  setModeUI(snapshot.mode, ui);
}

timer.onFinish = (snapshot) => {
  playChime();
  notifyComplete(snapshot.phaseLabel);
};

timer.subscribe(update);
update(timer.getSnapshot());

ui.modeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    timer.setMode(btn.dataset.mode);
  });
});

ui.hoursSelect.addEventListener('change', (e) => {
  timer.setCustomHours(e.target.value);
});

ui.minutesSelect.addEventListener('change', (e) => {
  timer.setCustomMinutes(e.target.value);
});

ui.btnStart.addEventListener('click', () => timer.start());
ui.btnPause.addEventListener('click', () => timer.pause());
ui.btnReset.addEventListener('click', () => timer.reset());
ui.btnSkip.addEventListener('click', () => timer.skip());

if ('Notification' in window && Notification.permission === 'default') {
  ui.btnStart.addEventListener(
    'click',
    () => {
      Notification.requestPermission();
    },
    { once: true }
  );
}
