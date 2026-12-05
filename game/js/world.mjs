// world.mjs — the star map: every planet, station, asteroid rock and discovery.
// All names, colours and discoveries are original to this game. The map is
// generated once from a fixed seed, so the galaxy is identical on every load.
import { mulberry32, randomRange, clamp } from './rng.mjs';

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1800;
export const WORLD_SEED = 20261204;
export const SCAN_RANGE = 175;
export const DOCK_RANGE = 150;
export const FUEL_MAX = 100;

// Each site's discovery: what the scan finds, and what it pays. A discovery
// changes the next move — fuel caches let the ship fly further, charts reveal
// the far anomaly, credits buy the next refuel.
export const SITE_DEFS = [
  {
    id: 'harborlight', name: 'Harborlight Station', kind: 'station',
    x: 300, y: 900, radius: 46,
    palette: ['#c8d4e0', '#7e93a8', '#f2c14e'],
    blurb: 'Home port. Dock to refuel and sell minerals.',
    discovery: { title: 'Home Port', text: 'Harborlight keeps the lights on. Dock (E) to refuel and sell.', fuel: 0, minerals: 0, credits: 0, survey: 0 },
  },
  {
    id: 'thessa', name: 'Thessa', kind: 'ocean',
    x: 820, y: 520, radius: 58,
    palette: ['#2e7fb8', '#7fd4e8', '#e8f7ff'],
    blurb: 'A blue ocean world, warm rain on a shallow sea.',
    discovery: { title: 'Fuel Algae', text: 'The shallows bloom with algae that refines into ship fuel.', fuel: 30, minerals: 0, credits: 0, survey: 10 },
  },
  {
    id: 'korvath', name: 'Korvath', kind: 'volcanic',
    x: 1180, y: 1120, radius: 52,
    palette: ['#b83a1e', '#f28c2e', '#ffd23e'],
    blurb: 'A volcanic world, rivers of lava under black glass.',
    discovery: { title: 'Thermal Vent', text: 'A vent field that can charge the fuel cells straight from the rock.', fuel: 25, minerals: 4, credits: 0, survey: 10 },
  },
  {
    id: 'ilyndra', name: 'Ilyndra', kind: 'ice',
    x: 690, y: 1420, radius: 50,
    palette: ['#bfe8ff', '#5f9fd4', '#ffffff'],
    blurb: 'An ice world, silent under a pale aurora.',
    discovery: { title: 'Frozen Archive', text: 'A probe from a forgotten survey, its memory banks intact and valuable.', fuel: 0, minerals: 0, credits: 40, survey: 10 },
  },
  {
    id: 'pell', name: 'Pell', kind: 'desert',
    x: 1560, y: 420, radius: 56,
    palette: ['#d8a45a', '#a8763e', '#f2ddb0'],
    blurb: 'A desert world, dunes like frozen waves.',
    discovery: { title: 'Buried Cache', text: 'A supply cache under the dunes: ore, tools, and a little luck.', fuel: 0, minerals: 8, credits: 10, survey: 10 },
  },
  {
    id: 'varkesh', name: 'Varkesh', kind: 'gas',
    x: 1980, y: 980, radius: 84,
    palette: ['#c98a4b', '#e8c07a', '#8a5a2e'],
    blurb: 'A banded gas giant, storms the size of moons.',
    discovery: { title: 'Storm Harvest', text: 'Skimming the storm tops pulls hydrogen straight into the tanks.', fuel: 35, minerals: 0, credits: 0, survey: 10 },
  },
  {
    id: 'mirell', name: 'Mirell', kind: 'jungle',
    x: 2080, y: 1480, radius: 54,
    palette: ['#3f9e4d', '#8fd45a', '#d8f2a0'],
    blurb: 'A jungle world, green from orbit to the forest floor.',
    discovery: { title: 'Spore Bloom', text: 'Spores that glow when scanned — a biologist back home will pay well.', fuel: 0, minerals: 0, credits: 35, survey: 10 },
  },
  {
    id: 'belt', name: 'The Shattered Belt', kind: 'belt',
    x: 1560, y: 880, radius: 60,
    palette: ['#8a8f96', '#c8ccd2', '#5a5e64'],
    blurb: 'A broken world, still tumbling. Rich, and rude to ships.',
    discovery: { title: 'Rich Seam', text: 'A nickel-iron seam wide enough to mine by hand. The rocks disagree.', fuel: 0, minerals: 10, credits: 0, survey: 10 },
  },
  {
    id: 'choir', name: 'The Hollow Choir', kind: 'anomaly',
    x: 2350, y: 420, radius: 44,
    palette: ['#b07fe8', '#e8b0ff', '#5a2e8a'],
    blurb: 'A signal with no source, singing in numbers.',
    hidden: true,
    discovery: { title: 'The Choir Sings', text: 'A beacon that answers in prime numbers. The survey of a lifetime.', fuel: 10, minerals: 0, credits: 50, survey: 20 },
  },
];

export function createWorld(seed = WORLD_SEED) {
  const rng = mulberry32(seed);
  const sites = SITE_DEFS.map((def) => ({
    ...def,
    discovery: { ...def.discovery },
    surveyed: false,
    revealed: !def.hidden,
    pulse: randomRange(rng, 0, Math.PI * 2),
  }));

  // Drifting rocks inside the Shattered Belt: they bounce the ship and cost fuel.
  const rocks = [];
  const belt = sites.find((site) => site.id === 'belt');
  for (let i = 0; i < 26; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = randomRange(rng, 20, 210);
    rocks.push({
      x: belt.x + Math.cos(angle) * dist,
      y: belt.y + Math.sin(angle) * dist * 0.8,
      radius: randomRange(rng, 7, 18),
      vx: randomRange(rng, -14, 14),
      vy: randomRange(rng, -14, 14),
      spin: randomRange(rng, -0.6, 0.6),
      rot: randomRange(rng, 0, Math.PI * 2),
      shade: randomRange(rng, 0.55, 1),
    });
  }

  // Background stars in three parallax layers.
  const starLayers = [0.25, 0.5, 0.85].map((depth, layerIndex) => {
    const stars = [];
    const count = 130 - layerIndex * 30;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng() * WORLD_WIDTH,
        y: rng() * WORLD_HEIGHT,
        size: randomRange(rng, 0.6, 1.6 + layerIndex * 0.5),
        twinkle: randomRange(rng, 0, Math.PI * 2),
        depth,
      });
    }
    return stars;
  });

  // Soft nebula clouds, placed once per seed.
  const nebulae = [];
  const nebulaPalette = ['#2a1a5e', '#0e3a5e', '#5e1a3a', '#1a4a3a'];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rng() * WORLD_WIDTH,
      y: rng() * WORLD_HEIGHT,
      radius: randomRange(rng, 260, 520),
      color: nebulaPalette[i % nebulaPalette.length],
    });
  }

  return { sites, rocks, starLayers, nebulae, width: WORLD_WIDTH, height: WORLD_HEIGHT };
}

export function nearestSite(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const site of world.sites) {
    if (!site.revealed) continue;
    const dx = site.x - x;
    const dy = site.y - y;
    const dist = Math.sqrt(dx * dx + dy * dy) - site.radius;
    if (dist < bestDist) {
      bestDist = dist;
      best = site;
    }
  }
  return { site: best, distance: bestDist };
}

export function surveyedCount(world) {
  return world.sites.filter((site) => site.surveyed).length;
}

export function surveyableCount(world) {
  return world.sites.filter((site) => site.id !== 'harborlight').length;
}

export function clampToWorld(value, min, max) {
  return clamp(value, min, max);
}
