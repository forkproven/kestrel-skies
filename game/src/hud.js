// hud.js — everything the pilot reads that is not in the 3D world: the lit
// gauge cluster, the compass ribbon, the big ALT / SPD / HDG readouts, the
// mission panel, messages, and the menu and debrief overlays.

export class Hud {
  constructor() {
    this.el = {};
    for (const id of ['hud-alt', 'hud-spd', 'hud-hdg', 'hud-vs', 'mission-panel', 'ring-line',
      'next-line', 'time-line', 'score-line', 'fuel-fill', 'hull-fill', 'message',
      'stall-warn', 'menu', 'endcard', 'end-title', 'end-lines', 'gauge-canvas', 'ribbon-canvas']) {
      this.el[id] = document.getElementById(id);
    }
    this.gaugeCtx = this.el['gauge-canvas'].getContext('2d');
    this.ribbonCtx = this.el['ribbon-canvas'].getContext('2d');
  }

  update(f, mission) {
    this.el['hud-alt'].textContent = Math.round(f.altitudeFt).toLocaleString('en-US');
    this.el['hud-spd'].textContent = Math.round(f.speedKt).toString();
    this.el['hud-hdg'].textContent = String(Math.round(f.headingDeg())).padStart(3, '0');
    const vs = Math.round(f.verticalFpm);
    this.el['hud-vs'].textContent = (vs >= 0 ? '+' : '') + vs.toLocaleString('en-US');

    const c = mission.course;
    this.el['ring-line'].textContent = `RINGS ${c.passedCount} / ${c.rings.length}`;
    const next = c.nextRing();
    if (next && mission.state !== 'landed') {
      const d = Math.round(f.pos.distanceTo(next.centre));
      const bearing = bearingTo(f, next.centre);
      this.el['next-line'].textContent = `NEXT ${next.label.toUpperCase()} · ${d} m · ${bearing}`;
    } else if (c.done) {
      this.el['next-line'].textContent = 'LAND ON THE RUNWAY';
    } else {
      this.el['next-line'].textContent = '';
    }
    const t = mission.time;
    this.el['time-line'].textContent = `TIME ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const live = mission.result ? mission.result.total : liveScore(mission);
    this.el['score-line'].textContent = `SCORE ${live.toLocaleString('en-US')}`;
    this.el['fuel-fill'].style.width = `${Math.max(0, f.fuel)}%`;
    this.el['fuel-fill'].style.background = f.fuel < 20 ? '#ff5147' : '#ffc44d';
    this.el['hull-fill'].style.width = `${Math.max(0, f.integrity)}%`;
    this.el['message'].textContent = mission.messageTimer > 0 ? mission.message : '';
    this.el['stall-warn'].style.opacity = f.stalled ? '1' : '0';

    this.drawGauges(f);
    this.drawRibbon(f);
  }

  drawGauges(f) {
    const g = this.gaugeCtx;
    const W = 330, H = 128;
    g.clearRect(0, 0, W, H);
    this.miniGauge(g, 52, 58, 44, f.speedKt, 0, 180, 'SPD', Math.round(f.speedKt) + '');
    this.miniGauge(g, 158, 58, 44, f.altitudeFt, 0, 3000, 'ALT', Math.round(f.altitudeFt) + '');
    this.miniGauge(g, 264, 58, 44, f.verticalFpm, -2000, 2000, 'V/S', (f.verticalFpm >= 0 ? '+' : '') + Math.round(f.verticalFpm / 100) + '');
  }

  miniGauge(g, cx, cy, r, value, min, max, label, digital) {
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(8,12,18,0.82)'; g.fill();
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(140,180,220,0.75)'; g.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    g.strokeStyle = 'rgba(220,235,250,0.9)'; g.lineWidth = 2;
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (a1 - a0) * i / 6;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
      g.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
      g.stroke();
    }
    const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
    const a = a0 + (a1 - a0) * t;
    g.strokeStyle = '#ffb340'; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * r * 0.76, cy + Math.sin(a) * r * 0.76); g.stroke();
    g.fillStyle = '#9fc3e8'; g.font = '11px system-ui'; g.textAlign = 'center';
    g.fillText(label, cx, cy - r * 0.38);
    g.fillStyle = '#ffd98c'; g.font = 'bold 15px ui-monospace, monospace';
    g.fillText(digital, cx, cy + r * 0.52);
  }

  drawRibbon(f) {
    const g = this.ribbonCtx;
    const W = 420, H = 34;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(8,12,18,0.55)';
    g.fillRect(0, 0, W, H);
    const hdg = f.headingDeg();
    const pxPerDeg = 3.2;
    g.font = 'bold 13px ui-monospace, monospace';
    g.textAlign = 'center';
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (let d = -60; d <= 60; d += 5) {
      let deg = Math.round((hdg + d) / 5) * 5;
      const shown = ((deg % 360) + 360) % 360;
      const x = W / 2 + (shown - hdg + 540) % 360 * 0 + (d) * pxPerDeg;
      if (x < 8 || x > W - 8) continue;
      if (names[shown] !== undefined) {
        g.fillStyle = shown === 0 ? '#ff5147' : '#eaf3ff';
        g.fillText(names[shown], W / 2 + d * pxPerDeg, 15);
      } else if (shown % 30 === 0) {
        g.fillStyle = '#9fc3e8';
        g.fillText(String(shown / 10).padStart(2, '0'), W / 2 + d * pxPerDeg, 15);
      } else {
        g.fillStyle = 'rgba(200,220,245,0.6)';
        g.fillRect(W / 2 + d * pxPerDeg - 1, 4, 2, 7);
      }
    }
    // Lubber mark.
    g.fillStyle = '#ffb340';
    g.beginPath();
    g.moveTo(W / 2 - 6, 24); g.lineTo(W / 2 + 6, 24); g.lineTo(W / 2, 32);
    g.closePath(); g.fill();
  }

  showMenu(show) {
    this.el['menu'].style.display = show ? 'flex' : 'none';
  }

  showEnd(result, crashedTitle) {
    const el = this.el['endcard'];
    if (!result) { el.style.display = 'none'; return; }
    el.style.display = 'flex';
    this.el['end-title'].textContent = result.crashed
      ? 'SORTIE LOST'
      : result.complete ? 'CIRCUIT COMPLETE' : 'SORTIE OVER';
    const rows = [
      ['Rings threaded', `${result.rings} — ${result.ringPoints.toLocaleString('en-US')}`],
      ['Time', `${Math.floor(result.time / 60)}:${String(Math.floor(result.time % 60)).padStart(2, '0')}`],
    ];
    if (result.crashed) rows.push(['Fate', crashedTitle || 'The Kestrel did not come home.']);
    if (result.landing) rows.push(['Runway landing', result.landing.toLocaleString('en-US')]);
    if (result.soft) rows.push(['Greased touchdown', result.soft.toLocaleString('en-US')]);
    if (result.timeBonus) rows.push(['Speed bonus', result.timeBonus.toLocaleString('en-US')]);
    if (result.fuelBonus) rows.push(['Fuel saved', result.fuelBonus.toLocaleString('en-US')]);
    if (result.damagePenalty) rows.push(['Damage', '−' + result.damagePenalty.toLocaleString('en-US')]);
    if (!result.complete && !result.crashed && !result.onRunway) rows.push(['Note', 'You landed off the runway: no landing points.']);
    if (!result.complete && !result.crashed && result.onRunway && result.rings < 8) rows.push(['Note', 'Home safe, but rings were left unflown.']);
    rows.push(['TOTAL', result.total.toLocaleString('en-US')]);
    this.el['end-lines'].innerHTML = rows.map(([k, v]) =>
      `<div class="end-row"><span>${k}</span><b>${v}</b></div>`).join('');
  }

  hideEnd() {
    this.el['endcard'].style.display = 'none';
  }
}

function bearingTo(f, target) {
  const dx = target.x - f.pos.x, dz = target.z - f.pos.z;
  const deg = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
  const rel = ((deg - f.headingDeg() + 540) % 360) - 180;
  const arrow = Math.abs(rel) < 12 ? '▲' : rel > 0 ? '▶' : '◀';
  return `${String(Math.round(deg)).padStart(3, '0')}° ${arrow}`;
}

function liveScore(mission) {
  return mission.course.passedCount * 1000;
}
