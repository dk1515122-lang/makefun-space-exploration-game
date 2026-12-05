// render.mjs — everything the player sees: the starfield, the planets, the
// ship, the scan pulse and the minimap. All art is drawn in code; the game
// ships no image files at all.
import { clamp } from './rng.mjs';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

function circle(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx, x, y, radius, width, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawNebulae(ctx, world, camera) {
  for (const cloud of world.nebulae) {
    const sx = cloud.x - camera.x;
    const sy = cloud.y - camera.y;
    if (sx < -cloud.radius || sx > VIEW_WIDTH + cloud.radius) continue;
    if (sy < -cloud.radius || sy > VIEW_HEIGHT + cloud.radius) continue;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, cloud.radius);
    glow.addColorStop(0, cloud.color + '55');
    glow.addColorStop(1, cloud.color + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - cloud.radius, sy - cloud.radius, cloud.radius * 2, cloud.radius * 2);
  }
}

function drawStarLayers(ctx, world, camera, time) {
  for (const layer of world.starLayers) {
    for (const star of layer) {
      const sx = star.x - camera.x * star.depth;
      const sy = star.y - camera.y * star.depth;
      const wrappedX = ((sx % VIEW_WIDTH) + VIEW_WIDTH) % VIEW_WIDTH;
      const wrappedY = ((sy % VIEW_HEIGHT) + VIEW_HEIGHT) % VIEW_HEIGHT;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.4 + star.twinkle);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#dfeaff';
      ctx.fillRect(wrappedX, wrappedY, star.size, star.size);
    }
  }
  ctx.globalAlpha = 1;
}

function planetGradient(ctx, x, y, radius, palette) {
  const glow = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
  glow.addColorStop(0, palette[2]);
  glow.addColorStop(0.45, palette[1]);
  glow.addColorStop(1, palette[0]);
  return glow;
}

function drawPlanet(ctx, site, camera, time) {
  const sx = site.x - camera.x;
  const sy = site.y - camera.y;
  const r = site.radius;
  ctx.save();
  ctx.fillStyle = planetGradient(ctx, sx, sy, r, site.palette);
  circle(ctx, sx, sy, r);
  ctx.clip();
  if (site.kind === 'gas') {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 5; i++) {
      const bandY = sy - r + ((i + 0.5) * (r * 2)) / 5;
      ctx.fillRect(sx - r, bandY, r * 2, r * 0.22);
    }
    ctx.strokeStyle = 'rgba(232,192,122,0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.55, r * 0.32, -0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232,192,122,0.35)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.7, r * 0.4, -0.28, 0, Math.PI * 2);
    ctx.stroke();
  } else if (site.kind === 'volcanic') {
    ctx.strokeStyle = 'rgba(255,210,62,0.8)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const yy = sy - r * 0.6 + i * r * 0.38;
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.7, yy);
      ctx.bezierCurveTo(sx - r * 0.2, yy + 9, sx + r * 0.2, yy - 9, sx + r * 0.7, yy + 4);
      ctx.stroke();
    }
  } else if (site.kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 6; i++) {
      const cx = sx - r * 0.7 + i * r * 0.28;
      const cy = sy + Math.sin(i * 1.7) * r * 0.4;
      circle(ctx, cx, cy, r * 0.1);
    }
  } else if (site.kind === 'ocean') {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(sx - r * 0.2, sy - r * 0.25, r * 0.5, r * 0.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.3, sy + r * 0.35, r * 0.4, r * 0.16, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'desert') {
    ctx.fillStyle = 'rgba(90,50,20,0.28)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(sx, sy - r * 0.5 + i * r * 0.5, r * 0.85, r * 0.13, 0.12 * i, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (site.kind === 'jungle') {
    ctx.fillStyle = 'rgba(20,70,25,0.35)';
    for (let i = 0; i < 7; i++) {
      const cx = sx - r * 0.8 + i * r * 0.26;
      const cy = sy - r * 0.5 + ((i * 37) % 100) / 100 * r;
      circle(ctx, cx, cy, r * 0.13);
    }
  } else if (site.kind === 'anomaly') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2 + site.pulse);
    ctx.fillStyle = `rgba(232,176,255,${0.25 + pulse * 0.3})`;
    circle(ctx, sx, sy, r * (0.55 + pulse * 0.25));
    ctx.fillStyle = '#ffffff';
    circle(ctx, sx, sy, r * 0.12);
  }
  ctx.restore();
  // Atmosphere rim and survey ring.
  ctx.strokeStyle = site.palette[1] + '66';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, r + 1.5, 0, Math.PI * 2);
  ctx.stroke();
  if (site.surveyed) {
    ctx.strokeStyle = 'rgba(120,255,170,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, r + 9, time * 0.4, time * 0.4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawStation(ctx, site, camera, time) {
  const sx = site.x - camera.x;
  const sy = site.y - camera.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.sin(time * 0.3) * 0.06);
  ctx.fillStyle = '#c8d4e0';
  ctx.fillRect(-34, -8, 68, 16);
  ctx.fillStyle = '#7e93a8';
  ctx.fillRect(-12, -22, 24, 44);
  ctx.fillStyle = '#f2c14e';
  circle(ctx, 0, 0, 10);
  ctx.fillStyle = '#2e4a66';
  ctx.fillRect(-46, -4, 12, 8);
  ctx.fillRect(34, -4, 12, 8);
  const blink = 0.5 + 0.5 * Math.sin(time * 3);
  ctx.fillStyle = `rgba(255,80,80,${0.4 + blink * 0.6})`;
  circle(ctx, -34, -12, 3);
  circle(ctx, 34, 12, 3);
  ctx.restore();
  ring(ctx, sx, sy, site.radius + 6, 1.5, 'rgba(242,193,78,0.5)');
}

function drawRocks(ctx, world, camera, time) {
  for (const rock of world.rocks) {
    const sx = rock.x - camera.x;
    const sy = rock.y - camera.y;
    if (sx < -30 || sx > VIEW_WIDTH + 30 || sy < -30 || sy > VIEW_HEIGHT + 30) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.rot + time * rock.spin * 0.2);
    ctx.fillStyle = `rgba(150,156,164,${rock.shade})`;
    ctx.beginPath();
    ctx.moveTo(-rock.radius, -rock.radius * 0.4);
    ctx.lineTo(-rock.radius * 0.3, -rock.radius);
    ctx.lineTo(rock.radius, -rock.radius * 0.5);
    ctx.lineTo(rock.radius * 0.7, rock.radius * 0.6);
    ctx.lineTo(-rock.radius * 0.5, rock.radius * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(40,42,48,0.5)';
    circle(ctx, -rock.radius * 0.2, rock.radius * 0.1, rock.radius * 0.25);
    ctx.restore();
  }
}

function drawShip(ctx, ship, camera) {
  const sx = ship.x - camera.x;
  const sy = ship.y - camera.y;
  // Exhaust trail.
  for (const puff of ship.trail) {
    const px = puff.x - camera.x;
    const py = puff.y - camera.y;
    ctx.globalAlpha = puff.life * 0.5;
    ctx.fillStyle = '#ffb347';
    circle(ctx, px, py, 2 + puff.life * 3);
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  if (ship.thrusting) {
    const flicker = 12 + Math.random() * 8;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + flicker);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.moveTo(-3, 12);
    ctx.lineTo(0, 12 + flicker * 0.6);
    ctx.lineTo(3, 12);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a slim survey dart with swept wings.
  ctx.fillStyle = '#e8eef4';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(5, 4);
  ctx.lineTo(15, 12);
  ctx.lineTo(5, 8);
  ctx.lineTo(0, 12);
  ctx.lineTo(-5, 8);
  ctx.lineTo(-15, 12);
  ctx.lineTo(-5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2e7fb8';
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(3.5, 0);
  ctx.lineTo(-3.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  circle(ctx, 0, 4, 2);
  ctx.restore();
}

function drawScanPulse(ctx, scan, camera) {
  if (!scan) return;
  const sx = scan.x - camera.x;
  const sy = scan.y - camera.y;
  const progress = scan.elapsed / scan.duration;
  const radius = 20 + progress * 190;
  ctx.strokeStyle = `rgba(120,220,255,${1 - progress})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(120,220,255,${(1 - progress) * 0.6})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, radius * 0.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCANNING… ' + Math.round(progress * 100) + '%', sx, sy - scan.siteRadius - 42);
}

function drawAutopilot(ctx, ship, camera) {
  const target = ship.autopilot;
  if (!target) return;
  const sx = ship.x - camera.x;
  const sy = ship.y - camera.y;
  const tx = target.x - camera.x;
  const ty = target.y - camera.y;
  ctx.strokeStyle = 'rgba(242,193,78,0.65)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('▸ ' + target.label, tx + 10, ty - 10);
}

function drawSiteLabels(ctx, world, ship, camera, scan) {
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const site of world.sites) {
    if (!site.revealed) continue;
    const sx = site.x - camera.x;
    const sy = site.y - camera.y;
    if (sx < -80 || sx > VIEW_WIDTH + 80 || sy < -80 || sy > VIEW_HEIGHT + 80) continue;
    const dist = Math.max(0, Math.round(Math.hypot(site.x - ship.x, site.y - ship.y) - site.radius));
    const labelX = clamp(sx, 70, VIEW_WIDTH - 70);
    ctx.fillStyle = site.surveyed ? '#78ffaa' : '#dfeaff';
    ctx.fillText(site.name + (site.surveyed ? ' ✓' : ''), labelX, sy - site.radius - 22);
    ctx.fillStyle = 'rgba(223,234,255,0.65)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(dist + ' km', labelX, sy - site.radius - 8);
    ctx.font = 'bold 13px system-ui, sans-serif';
    // Scan prompt when in range and unsurveyed (hidden while a scan runs).
    if (!site.surveyed && site.kind !== 'station' && dist <= 175 && !(scan && scan.site === site)) {
      ctx.fillStyle = '#78dcff';
      ctx.fillText('PRESS SPACE TO SCAN', labelX, sy + site.radius + 26);
    }
    if (site.kind === 'station' && dist <= 150) {
      ctx.fillStyle = '#f2c14e';
      ctx.fillText('PRESS E TO DOCK', labelX, sy + site.radius + 26);
    }
  }
}

function drawEdgeArrows(ctx, world, ship, camera) {
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const site of world.sites) {
    if (!site.revealed || site.surveyed) continue;
    const sx = site.x - camera.x;
    const sy = site.y - camera.y;
    if (sx >= 0 && sx <= VIEW_WIDTH && sy >= 0 && sy <= VIEW_HEIGHT) continue;
    const cx = clamp(sx, 40, VIEW_WIDTH - 40);
    const cy = clamp(sy, 40, VIEW_HEIGHT - 60);
    const angle = Math.atan2(sy - cy, sx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(223,234,255,0.8)';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(223,234,255,0.75)';
    ctx.fillText(site.name, cx, cy + 24);
  }
}

function drawMinimap(ctx, world, ship) {
  const mw = 168;
  const mh = 116;
  const mx = VIEW_WIDTH - mw - 14;
  const my = VIEW_HEIGHT - mh - 44;
  ctx.fillStyle = 'rgba(8,14,28,0.72)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(223,234,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx, my, mw, mh);
  const scaleX = mw / world.width;
  const scaleY = mh / world.height;
  for (const site of world.sites) {
    if (!site.revealed) continue;
    ctx.fillStyle = site.surveyed ? '#78ffaa' : (site.kind === 'station' ? '#f2c14e' : '#dfeaff');
    circle(ctx, mx + site.x * scaleX, my + site.y * scaleY, site.kind === 'station' ? 4 : 3);
  }
  ctx.fillStyle = '#ffffff';
  circle(ctx, mx + ship.x * scaleX, my + ship.y * scaleY, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.strokeRect(mx + (ship.x - VIEW_WIDTH / 2) * scaleX, my + (ship.y - VIEW_HEIGHT / 2) * scaleY, VIEW_WIDTH * scaleX, VIEW_HEIGHT * scaleY);
  ctx.fillStyle = 'rgba(223,234,255,0.8)';
  ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STAR CHART', mx + 6, my + 12);
}

// One frame. `view` carries the canvas context, the world, the ship, the
// camera, the active scan (or null) and the clock.
export function drawFrame(view) {
  const { ctx, world, ship, camera, scan, time } = view;
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  drawNebulae(ctx, world, camera);
  drawStarLayers(ctx, world, camera, time);
  drawRocks(ctx, world, camera, time);
  for (const site of world.sites) {
    if (!site.revealed) continue;
    const sx = site.x - camera.x;
    const sy = site.y - camera.y;
    if (sx < -160 || sx > VIEW_WIDTH + 160 || sy < -160 || sy > VIEW_HEIGHT + 160) continue;
    if (site.kind === 'station') drawStation(ctx, site, camera, time);
    else drawPlanet(ctx, site, camera, time);
  }
  drawAutopilot(ctx, ship, camera);
  drawShip(ctx, ship, camera);
  drawScanPulse(ctx, scan, camera);
  drawSiteLabels(ctx, world, ship, camera, scan);
  drawEdgeArrows(ctx, world, ship, camera);
  drawMinimap(ctx, world, ship);
}
