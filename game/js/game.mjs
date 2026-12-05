// game.mjs — the rules and the loop: fuel, scanning, discoveries, docking,
// winning and losing. The state machine is: title → playing ⇄ paused →
// won / lost, with restart back to playing.
import { createWorld, nearestSite, surveyedCount, surveyableCount, SCAN_RANGE, DOCK_RANGE, FUEL_MAX, WORLD_WIDTH, WORLD_HEIGHT } from './world.mjs';
import { createShip, stepShip, setAutopilot, clearAutopilot, autopilotThrust, shipSpeed, clampShipToWorld, SHIP_RADIUS } from './ship.mjs';
import { drawFrame, VIEW_WIDTH, VIEW_HEIGHT } from './render.mjs';
import { createAudio, playScanPing, playDiscoveryChime, playBumpThud, playDockClunk, playVictoryFanfare, playDefeatDrone, toggleMute } from './audio.mjs';
import { bindUi, updateHud, renderLogEntry, showBanner, hideBanner, showTitle, hideTitle, showEnd, hideEnd, setHint } from './ui.mjs';
import { clamp, distanceBetween } from './rng.mjs';

export const REFUEL_COST = 15;
export const MINERAL_PRICE = 10;
export const SCAN_DURATION = 1.2;
export const SCAN_FUEL_COST = 2;
export const BUMP_FUEL_COST = 4;

export function createGameState() {
  const world = createWorld();
  const station = world.sites.find((site) => site.id === 'harborlight');
  const ship = createShip(station.x + 120, station.y + 60);
  return {
    status: 'title',
    world,
    ship,
    camera: { x: 0, y: 0 },
    fuel: FUEL_MAX,
    fuelMax: FUEL_MAX,
    minerals: 0,
    credits: 20,
    elapsed: 0,
    scan: null,
    bumpCooldown: 0,
    shake: 0,
    time: 0,
    choirRevealed: false,
    audio: createAudio(),
    logEntries: [],
  };
}

// The survey log lives in the state, so the rules run headless in Node as
// well as in the browser; renderLogEntry only mirrors an entry into the DOM.
export function logEvent(state, ui, text, kind) {
  state.logEntries.push({ sol: stateSol(state), text, kind: kind || 'info' });
  if (ui && typeof ui.renderLogEntry === 'function') ui.renderLogEntry(text, kind);
  else if (ui && ui.logList) renderLogEntry(ui, text, kind);
}

export function stateSol(state) {
  return state.elapsed / 60;
}

export function stateSurveyed(state) {
  return surveyedCount(state.world);
}

export function stateSurveyTotal(state) {
  return surveyableCount(state.world);
}

function logState(ui, state) {
  updateHud(ui, {
    fuel: state.fuel,
    fuelMax: state.fuelMax,
    minerals: state.minerals,
    credits: state.credits,
    surveyed: stateSurveyed(state),
    surveyTotal: stateSurveyTotal(state),
    sol: stateSol(state),
  });
}

function resetGame(state, ui) {
  const fresh = createGameState();
  state.world = fresh.world;
  state.ship = fresh.ship;
  state.camera = fresh.camera;
  state.fuel = fresh.fuel;
  state.minerals = 0;
  state.credits = 20;
  state.elapsed = 0;
  state.scan = null;
  state.bumpCooldown = 0;
  state.shake = 0;
  state.choirRevealed = false;
  state.status = 'playing';
  hideEnd(ui);
  hideTitle(ui);
  hideBanner(ui);
  state.logEntries = [];
  if (ui.logList) ui.logList.innerHTML = '';
  logEvent(state, ui, 'SOL 0.0 — Departed Harborlight Station. Chart the unknown, mind your fuel.', 'info');
  setHint(ui, 'WASD / arrows: thrust · Click: autopilot · SPACE: scan · E: dock at Harborlight · P: pause · M: mute');
}

function surveyRank(state) {
  const fuel = state.fuel;
  const sol = stateSol(state);
  if (fuel >= 50 && sol <= 6) return 'S — Master Surveyor';
  if (fuel >= 30) return 'A — Seasoned Surveyor';
  if (fuel >= 10) return 'B — Solid Surveyor';
  return 'C — Surveyor, barely';
}

function applyDiscovery(state, ui, site) {
  const found = site.discovery;
  site.surveyed = true;
  state.fuel = clamp(state.fuel + found.fuel, 0, state.fuelMax);
  state.minerals += found.minerals;
  state.credits += found.credits;
  const gains = [];
  if (found.fuel) gains.push('+' + found.fuel + ' fuel');
  if (found.minerals) gains.push('+' + found.minerals + ' minerals');
  if (found.credits) gains.push('+' + found.credits + ' credits');
  logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — ' + site.name + ': ' + found.title + (gains.length ? ' (' + gains.join(', ') + ')' : ''), 'find');
  showBanner(ui, 'DISCOVERY — ' + site.name, found.title + ': ' + found.text);
  playDiscoveryChime(state.audio);
  if (!state.choirRevealed && stateSurveyed(state) >= 5) {
    state.choirRevealed = true;
    const choir = state.world.sites.find((entry) => entry.id === 'choir');
    choir.revealed = true;
    logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — New signal on the long-range scope: The Hollow Choir, far spinward.', 'info');
    showBanner(ui, 'NEW SIGNAL', 'The Hollow Choir has appeared on the star chart.');
  }
  if (stateSurveyed(state) >= stateSurveyTotal(state)) {
    finishGame(state, ui, true);
  }
}

function finishGame(state, ui, won) {
  if (won) {
    state.status = 'won';
    playVictoryFanfare(state.audio);
    const rank = surveyRank(state);
    showEnd(ui, 'SURVEY COMPLETE', 'Every world charted. The Hollow Choir sang, and you wrote it down. Rank: ' + rank + '.',
      'Survey ' + stateSurveyed(state) + '/' + stateSurveyTotal(state) + ' · Fuel ' + Math.round(state.fuel) + '% · ' + state.minerals + ' minerals · ' + state.credits + ' credits · SOL ' + stateSol(state).toFixed(1));
    logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — Survey complete. Rank: ' + rank + '.', 'find');
  } else {
    state.status = 'lost';
    playDefeatDrone(state.audio);
    showEnd(ui, 'ADRIFT', 'The tanks are dry and Harborlight is too far to call. The survey ends here — for now.',
      'Survey ' + stateSurveyed(state) + '/' + stateSurveyTotal(state) + ' · SOL ' + stateSol(state).toFixed(1));
    logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — Out of fuel. The ship drifts, silent.', 'bad');
  }
}

export function tryStartScan(state, ui) {
  if (state.status !== 'playing' || state.scan) return false;
  const { site, distance } = nearestSite(state.world, state.ship.x, state.ship.y);
  if (!site || site.kind === 'station' || site.surveyed) return false;
  if (distance > SCAN_RANGE) return false;
  state.fuel = Math.max(0, state.fuel - SCAN_FUEL_COST);
  state.scan = { site, x: site.x, y: site.y, siteRadius: site.radius, elapsed: 0, duration: SCAN_DURATION };
  playScanPing(state.audio);
  return true;
}

export function tryDock(state, ui) {
  if (state.status !== 'playing') return false;
  const station = state.world.sites.find((site) => site.id === 'harborlight');
  const distance = distanceBetween(state.ship.x, state.ship.y, station.x, station.y) - station.radius;
  if (distance > DOCK_RANGE) return false;
  state.ship.vx = 0;
  state.ship.vy = 0;
  clearAutopilot(state.ship);
  const sold = state.minerals;
  const earned = sold * MINERAL_PRICE;
  state.minerals = 0;
  state.credits += earned;
  if (state.fuel < state.fuelMax) {
    if (state.credits >= REFUEL_COST) {
      state.credits -= REFUEL_COST;
      state.fuel = state.fuelMax;
      logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — Docked at Harborlight: refuelled to 100% (−' + REFUEL_COST + ' credits)' + (sold ? ', sold ' + sold + ' minerals (+' + earned + ' credits)' : '') + '.', 'info');
    } else {
      state.fuel = Math.max(state.fuel, 40);
      logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — Harborlight extends emergency credit: tanks at ' + Math.round(state.fuel) + '%' + (sold ? ', sold ' + sold + ' minerals (+' + earned + ' credits)' : '') + '.', 'info');
    }
  } else if (sold) {
    logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — Docked at Harborlight: sold ' + sold + ' minerals (+' + earned + ' credits). Tanks already full.', 'info');
  } else {
    logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — Docked at Harborlight. Tanks full, hold empty.', 'info');
  }
  playDockClunk(state.audio);
  return true;
}

function collideWithRocks(state, ui) {
  if (state.bumpCooldown > 0) return;
  for (const rock of state.world.rocks) {
    const dist = distanceBetween(state.ship.x, state.ship.y, rock.x, rock.y);
    const minDist = rock.radius + SHIP_RADIUS;
    if (dist >= minDist || dist === 0) continue;
    const nx = (state.ship.x - rock.x) / dist;
    const ny = (state.ship.y - rock.y) / dist;
    state.ship.x = rock.x + nx * (minDist + 1);
    state.ship.y = rock.y + ny * (minDist + 1);
    const into = state.ship.vx * nx + state.ship.vy * ny;
    if (into < 0) {
      state.ship.vx -= 1.6 * into * nx;
      state.ship.vy -= 1.6 * into * ny;
    }
    state.fuel = Math.max(0, state.fuel - BUMP_FUEL_COST);
    state.shake = 9;
    state.bumpCooldown = 0.6;
    logEvent(state, ui, 'SOL ' + stateSol(state).toFixed(1) + ' — Rock strike in the Shattered Belt (−' + BUMP_FUEL_COST + ' fuel).', 'bad');
    playBumpThud(state.audio);
    return;
  }
}

function updateRocks(world, dt) {
  const belt = world.sites.find((site) => site.id === 'belt');
  for (const rock of world.rocks) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    const dx = rock.x - belt.x;
    const dy = rock.y - belt.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 215) {
      rock.vx -= (dx / dist) * 22 * dt;
      rock.vy -= (dy / dist) * 22 * dt;
    }
    if (dist < 24) {
      rock.vx += (dx / (dist || 1)) * 10 * dt;
      rock.vy += (dy / (dist || 1)) * 10 * dt;
    }
  }
}

function updateCamera(state) {
  const targetX = clamp(state.ship.x - VIEW_WIDTH / 2, 0, WORLD_WIDTH - VIEW_WIDTH);
  const targetY = clamp(state.ship.y - VIEW_HEIGHT / 2, 0, WORLD_HEIGHT - VIEW_HEIGHT);
  state.camera.x += (targetX - state.camera.x) * 0.12;
  state.camera.y += (targetY - state.camera.y) * 0.12;
  if (state.shake > 0) {
    state.shake = Math.max(0, state.shake - 0.5);
  }
}

export function updateGame(state, ui, input, dt) {
  if (state.status !== 'playing') return;
  state.elapsed += dt;
  state.time += dt;
  state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);

  let thrust = null;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) thrust = { x: 0, y: -1 };
  else if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) thrust = { x: 0, y: 1 };
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) thrust = { x: (thrust ? thrust.x : 0) - 1, y: thrust ? thrust.y : 0 };
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) thrust = { x: (thrust ? thrust.x : 0) + 1, y: thrust ? thrust.y : 0 };
  if (thrust) clearAutopilot(state.ship);
  if (!thrust) thrust = autopilotThrust(state.ship, dt);

  const burned = stepShip(state.ship, thrust, dt, state.fuel);
  state.fuel = Math.max(0, state.fuel - burned);
  clampShipToWorld(state.ship, WORLD_WIDTH, WORLD_HEIGHT);
  collideWithRocks(state, ui);
  updateRocks(state.world, dt);
  updateCamera(state);

  if (state.scan) {
    state.scan.elapsed += dt;
    if (state.scan.elapsed >= state.scan.duration) {
      const site = state.scan.site;
      state.scan = null;
      applyDiscovery(state, ui, site);
    }
  }

  if (state.fuel <= 0 && state.status === 'playing') {
    const station = state.world.sites.find((site) => site.id === 'harborlight');
    const distance = distanceBetween(state.ship.x, state.ship.y, station.x, station.y) - station.radius;
    if (distance > DOCK_RANGE && shipSpeed(state.ship) < 25) {
      finishGame(state, ui, false);
    }
  }
  logState(ui, state);
}

export function drawGame(state, canvas) {
  const ctx = canvas.getContext('2d');
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  drawFrame({
    ctx,
    world: state.world,
    ship: state.ship,
    camera: { x: state.camera.x + shakeX, y: state.camera.y + shakeY },
    scan: state.scan,
    time: state.time,
  });
}

export function startLoop(state, ui, canvas, input) {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    updateGame(state, ui, input, dt);
    drawGame(state, canvas);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export function bindInput(state, ui, canvas, input) {
  input.keys = new Set();
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    input.keys.add(event.code);
    if (event.code === 'Space') tryStartScan(state, ui);
    if (event.code === 'KeyE') tryDock(state, ui);
    if (event.code === 'KeyR' && (state.status === 'won' || state.status === 'lost')) resetGame(state, ui);
    if (event.code === 'KeyP' && state.status === 'playing') {
      state.status = 'paused';
      setHint(ui, 'Paused — press P to resume.');
    } else if (event.code === 'KeyP' && state.status === 'paused') {
      state.status = 'playing';
      setHint(ui, 'WASD / arrows: thrust · Click: autopilot · SPACE: scan · E: dock at Harborlight · P: pause · M: mute');
    }
    if (event.code === 'KeyM') {
      const muted = toggleMute(state.audio);
      logEvent(state, ui, muted ? 'Sound muted.' : 'Sound on.', 'info');
    }
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.code));
  canvas.addEventListener('click', (event) => {
    if (state.status !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const viewX = ((event.clientX - rect.left) / rect.width) * VIEW_WIDTH;
    const viewY = ((event.clientY - rect.top) / rect.height) * VIEW_HEIGHT;
    const worldX = state.camera.x + viewX;
    const worldY = state.camera.y + viewY;
    const { site } = nearestSite(state.world, worldX, worldY);
    if (site && distanceBetween(worldX, worldY, site.x, site.y) <= site.radius + 40) {
      setAutopilot(state.ship, site.x, site.y, site.name);
    } else {
      setAutopilot(state.ship, worldX, worldY, 'waypoint');
    }
  });
}

// Test hook for scripted playtests and screenshots. It drives the same code
// paths a player uses — warpToSite moves the ship, scanNearest presses the
// same scan button, surveyAll finishes the game through real discoveries.
export function exposeTestHook(state, ui) {
  window.StarlightSurvey = {
    state,
    start() { resetGame(state, ui); },
    warpToSite(id) {
      const site = state.world.sites.find((entry) => entry.id === id);
      if (!site) return false;
      site.revealed = true;
      state.ship.x = site.x + site.radius + 60;
      state.ship.y = site.y;
      state.ship.vx = 0;
      state.ship.vy = 0;
      clearAutopilot(state.ship);
      state.camera.x = clamp(state.ship.x - VIEW_WIDTH / 2, 0, WORLD_WIDTH - VIEW_WIDTH);
      state.camera.y = clamp(state.ship.y - VIEW_HEIGHT / 2, 0, WORLD_HEIGHT - VIEW_HEIGHT);
      return true;
    },
    scanNearest() { return tryStartScan(state, ui); },
    dock() { return tryDock(state, ui); },
    surveyAll() {
      for (const site of state.world.sites) {
        if (site.kind === 'station' || site.surveyed) continue;
        site.revealed = true;
        applyDiscovery(state, ui, site);
        if (state.status !== 'playing') break;
      }
      // The loop stops updating the HUD once the game is won, so refresh it
      // here to match the victory panel's numbers.
      updateHud(ui, {
        fuel: state.fuel, fuelMax: state.fuelMax, minerals: state.minerals,
        credits: state.credits, surveyed: stateSurveyed(state),
        surveyTotal: stateSurveyTotal(state), sol: stateSol(state),
      });
      return state.status;
    },
  };
}
