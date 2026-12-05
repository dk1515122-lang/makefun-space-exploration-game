// ship.mjs — the survey ship: inertia, thrust, drift and autopilot.
// Physics are simple and visible: thrust accelerates, drag is light, so the
// ship keeps drifting after the engines cut — flying is a decision.
import { clamp, distanceBetween } from './rng.mjs';

export const SHIP_THRUST = 300;
export const SHIP_MAX_SPEED = 330;
export const SHIP_RADIUS = 14;
export const FUEL_BURN_PER_SECOND = 6;

export function createShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    thrustAngle: 0,
    autopilot: null,
    trail: [],
  };
}

// thrust: {x, y} unit vector from input, or null. Returns fuel burned this step.
export function stepShip(ship, thrust, dt, fuel) {
  let burned = 0;
  ship.thrusting = false;
  if (thrust && fuel > 0) {
    const length = Math.hypot(thrust.x, thrust.y);
    if (length > 0.01) {
      const nx = thrust.x / length;
      const ny = thrust.y / length;
      ship.vx += nx * SHIP_THRUST * dt;
      ship.vy += ny * SHIP_THRUST * dt;
      ship.angle = Math.atan2(ny, nx);
      ship.thrusting = true;
      burned = FUEL_BURN_PER_SECOND * dt;
    }
  }
  // Light drag: the ship drifts, it never stops dead.
  const drag = Math.pow(0.55, dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Exhaust trail, newest first, capped for the renderer.
  if (ship.thrusting) {
    ship.trail.unshift({ x: ship.x, y: ship.y, life: 1 });
  }
  for (const puff of ship.trail) puff.life -= dt * 1.8;
  ship.trail = ship.trail.filter((puff) => puff.life > 0).slice(0, 40);
  return burned;
}

export function setAutopilot(ship, targetX, targetY, label) {
  ship.autopilot = { x: targetX, y: targetY, label: label || 'waypoint' };
}

export function clearAutopilot(ship) {
  ship.autopilot = null;
}

// Autopilot steers toward its target and brakes as it closes in. It returns
// the thrust vector for this step, or null when it has arrived.
export function autopilotThrust(ship, dt) {
  const target = ship.autopilot;
  if (!target) return null;
  const dist = distanceBetween(ship.x, ship.y, target.x, target.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < 26) {
    if (speed < 40) {
      ship.autopilot = null;
      return null;
    }
    // Brake: thrust against the velocity.
    return { x: -ship.vx / speed, y: -ship.vy / speed };
  }
  const desired = Math.min(SHIP_MAX_SPEED, 90 + dist * 0.9);
  const wantX = ((target.x - ship.x) / dist) * desired;
  const wantY = ((target.y - ship.y) / dist) * desired;
  const steerX = wantX - ship.vx;
  const steerY = wantY - ship.vy;
  const steerLength = Math.hypot(steerX, steerY);
  if (steerLength < 8) return null;
  return { x: steerX / steerLength, y: steerY / steerLength };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

export function clampShipToWorld(ship, width, height) {
  ship.x = clamp(ship.x, SHIP_RADIUS, width - SHIP_RADIUS);
  ship.y = clamp(ship.y, SHIP_RADIUS, height - SHIP_RADIUS);
}
