/* PREVIEW ONLY: starts the wheel and works the buttons for trying it out. */
import { PRIZES } from './prizes.js';
import { store } from './store.js';
import { refresh, startWheel } from './wheel.js';

const result = document.getElementById('try-result');

startWheel(store, PRIZES);
store.landOn = result.value || null;

result.addEventListener('change', () => {
  store.landOn = result.value || null;
});
document.getElementById('try-spins').addEventListener('click', () => {
  store.giveSpins(10);
  refresh();
});
document.getElementById('try-reset').addEventListener('click', () => {
  store.startOver();
  refresh();
});
document.getElementById('try-open').addEventListener('click', () => document.getElementById('wheel-open').click());
