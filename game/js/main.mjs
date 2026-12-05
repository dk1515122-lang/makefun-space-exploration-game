// main.mjs — bootstrap: build the state, wire the buttons, start the loop.
import { createGameState, startLoop, bindInput, exposeTestHook, logEvent } from './game.mjs';
import { bindUi, showTitle, setHint } from './ui.mjs';
import { VIEW_WIDTH, VIEW_HEIGHT } from './render.mjs';

const canvas = document.getElementById('game-canvas');
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;

const ui = bindUi();
const state = createGameState();
const input = {};

bindInput(state, ui, canvas, input);
exposeTestHook(state, ui);
startLoop(state, ui, canvas, input);
showTitle(ui);
setHint(ui, 'WASD / arrows: thrust · Click: autopilot · SPACE: scan · E: dock at Harborlight · P: pause · M: mute');

document.getElementById('start-button').addEventListener('click', () => {
  document.getElementById('title-screen').classList.add('hidden');
  state.status = 'playing';
  logEvent(state, ui, 'SOL 0.0 — Departed Harborlight Station. Chart the unknown, mind your fuel.', 'info');
});

document.getElementById('restart-button').addEventListener('click', () => {
  window.StarlightSurvey.start();
});

document.getElementById('scan-button').addEventListener('click', () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
});

document.getElementById('dock-button').addEventListener('click', () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
});
