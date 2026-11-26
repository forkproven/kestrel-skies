// cockpit.js — the Kestrel's cockpit: a glareshield, yoke and a live
// instrument panel. The six-pack is drawn on a canvas texture and redrawn
// a few times a second, so every gauge the pilot sees is really lit.

import * as THREE from '../vendor/three.module.min.js';
import { RINGS } from './config.js';

const PANEL_W = 1024, PANEL_H = 400;

export class Cockpit {
  constructor() {
    this.group = new THREE.Group();
    this.canvas = document.createElement('canvas');
    this.canvas.width = PANEL_W;
    this.canvas.height = PANEL_H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.redrawTimer = 0;
    this.buildFrame();
    this.group.visible = false;
  }

  buildFrame() {
    const shell = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.85 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x494f58, roughness: 0.6, metalness: 0.25 });

    // Dashboard block ahead of the pilot, kept low and behind the panel
    // face so its top edge can never swallow the upper gauges.
    const dash = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.62, 0.32), shell);
    dash.position.set(0, -0.57, -1.52);
    dash.rotation.x = 0.22;
    this.group.add(dash);
    // Glareshield brow over the panel — below the pilot's eye line, so the
    // runway stays visible over the nose on approach.
    const brow = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.06, 0.46), trim);
    brow.position.set(0, -0.14, -1.38);
    brow.rotation.x = 0.22;
    this.group.add(brow);
    // The standby compass rides on the glareshield, silhouetted against
    // the windscreen as in any real tourer.
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.07, 6), shell);
    stalk.position.set(0, -0.1, -1.3);
    this.group.add(stalk);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), new THREE.MeshStandardMaterial({ color: 0x14181e, roughness: 0.25, metalness: 0.2 }));
    ball.position.set(0, -0.05, -1.3);
    this.group.add(ball);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 6, 18), new THREE.MeshBasicMaterial({ color: 0xf0ead8 }));
    band.position.copy(ball.position);
    band.rotation.x = Math.PI / 2;
    this.group.add(band);
    // The panel face itself, carrying the gauge texture. It stands proud
    // of the dashboard block, so the whole six-pack stays lit and legible
    // from the seat instead of sinking behind the glareshield.
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.92, 0.75),
      new THREE.MeshBasicMaterial({ map: this.texture }),
    );
    face.position.set(0, -0.44, -1.12);
    face.rotation.x = 0.1; // a slight tilt up toward the pilot's eyes
    this.group.add(face);
    // Centre pedestal with the throttle quadrant.
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.7), shell);
    pedestal.position.set(0, -0.82, -1.05);
    pedestal.rotation.x = 0.5;
    this.group.add(pedestal);
    // Throttle and mixture levers standing out of the quadrant.
    const leverMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5 });
    const throttleLever = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), leverMat);
    throttleLever.position.set(0.03, -0.6, -1.08);
    throttleLever.rotation.x = -0.4;
    this.group.add(throttleLever);
    const throttleKnob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), leverMat);
    throttleKnob.position.set(0.03, -0.52, -1.12);
    this.group.add(throttleKnob);
    const mixtureKnob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshStandardMaterial({ color: 0xb03024, roughness: 0.5 }));
    mixtureKnob.position.set(-0.06, -0.55, -1.1);
    this.group.add(mixtureKnob);
    // Yoke column and wheel.
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), trim);
    column.rotation.x = Math.PI / 2.6;
    column.position.set(0, -0.66, -1.0);
    this.group.add(column);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.028, 8, 20), shell);
    wheel.position.set(0, -0.58, -0.86);
    this.group.add(wheel);
    // Side walls and window posts frame the view.
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.1, 0.07), shell);
      post.position.set(sx * 0.92, 0.28, -0.78);
      post.rotation.z = sx * -0.18;
      this.group.add(post);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 1.7), shell);
      wall.position.set(sx * 0.98, -0.55, 0.1);
      this.group.add(wall);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.09, 0.6), shell);
    header.position.set(0, 0.78, -0.6);
    this.group.add(header);
  }

  // Redraw the six-pack from live flight state.
  draw(state) {
    const g = this.ctx;
    // Brushed dark metal with a soft sheen from the top, as a real
    // panel catches the light — never a flat fill.
    const sheen = g.createLinearGradient(0, 0, 0, PANEL_H);
    sheen.addColorStop(0, '#1b2027');
    sheen.addColorStop(0.5, '#14171c');
    sheen.addColorStop(1, '#101318');
    g.fillStyle = sheen;
    g.fillRect(0, 0, PANEL_W, PANEL_H);
    g.strokeStyle = 'rgba(255,255,255,0.025)';
    g.lineWidth = 1;
    for (let x = 6; x < PANEL_W; x += 9) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 14, PANEL_H); g.stroke();
    }
    // Two rows of three gauges: ASI, attitude, ALT / HDG, VSI, RPM+FUEL.
    this.gauge(120, 130, 105, 'AIRSPEED', 'kt', state.speedKt, 0, 180, state.speedKt.toFixed(0));
    this.attitude(360, 130, 105, state.pitchDeg, state.rollDeg);
    this.gauge(600, 130, 105, 'ALTIMETER', 'ft', state.altitudeFt, 0, 3000, Math.round(state.altitudeFt).toString());
    this.compass(840, 130, 105, state.headingDeg);
    this.gauge(240, 320, 72, 'VERT SPEED', 'fpm', state.verticalFpm, -2000, 2000, Math.round(state.verticalFpm).toString());
    this.gauge(500, 320, 72, 'TACH', '%', state.rpmPct, 0, 110, state.rpmPct.toString());
    this.fuelGauge(760, 320, 72, state.fuelPct);
    // The GPS moving map fills the right of the lower row.
    this.gps(state);
    // Warning lamps, right of the compass where the panel has room.
    this.lamp(950, 58, state.stalled, '#ff3b30', 'STALL');
    this.lamp(950, 100, state.fuelPct < 20, '#ffb340', 'FUEL');
  }

  // A moving map: the island, the circuit, the field and the aeroplane,
  // drawn from the same numbers the game itself flies by.
  gps(state) {
    const g = this.ctx;
    const gx = 838, gy = 252, gw = 168, gh = 132;
    g.fillStyle = '#0a1410';
    g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#3d5a4a'; g.lineWidth = 2;
    g.strokeRect(gx, gy, gw, gh);
    const mx = (x) => gx + (x / 6400 + 0.5) * gw;
    const mz = (z) => gy + (z / 6400 + 0.5) * gh;
    // The island as a soft green landmass.
    g.fillStyle = '#2c5a34';
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = 2750 + 260 * Math.sin(a * 3 + 1.2) + 150 * Math.sin(a * 7);
      const x = mx(Math.cos(a) * r), y = mz(Math.sin(a) * r);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fill();
    // The runway: a pale slash in the island's south.
    g.strokeStyle = '#e8e4d8'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(mx(0), mz(100)); g.lineTo(mx(0), mz(950)); g.stroke();
    // The circuit: flown rings green, the next one amber, the rest dim.
    RINGS.forEach((ring, i) => {
      g.fillStyle = i < state.ringsPassed ? '#39e07a' : i === state.ringsPassed ? '#ffb340' : '#7a8a80';
      g.beginPath(); g.arc(mx(ring.pos[0]), mz(ring.pos[2]), 3.2, 0, Math.PI * 2); g.fill();
    });
    // The aeroplane, a white triangle pointing where the nose points.
    const px = mx(state.posX || 0), py = mz(state.posZ || 0);
    g.save();
    g.translate(px, py);
    g.rotate((state.headingDeg || 0) * Math.PI / 180);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(0, -6); g.lineTo(4.4, 5); g.lineTo(-4.4, 5);
    g.closePath(); g.fill();
    g.restore();
    g.fillStyle = '#8fa3ba'; g.font = '11px system-ui'; g.textAlign = 'left';
    g.fillText('GPS · ISLAND CIRCUIT', gx + 6, gy + 14);
    g.fillStyle = '#ffd98c'; g.font = 'bold 12px ui-monospace, monospace';
    g.fillText('RING ' + Math.min(state.ringsPassed + 1, RINGS.length) + '/' + RINGS.length, gx + 6, gy + gh - 8);
  }

  // Four screw heads at the corners of a gauge bezel.
  screws(cx, cy, r) {
    const g = this.ctx;
    for (const [dx, dy] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
      const x = cx + dx * r, y = cy + dy * r;
      g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2);
      g.fillStyle = '#59626e'; g.fill();
      g.strokeStyle = '#20242a'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.stroke();
    }
  }

  gauge(cx, cy, r, label, unit, value, min, max, digital) {
    const g = this.ctx;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = '#0b0e13'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#3d4654'; g.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    g.fillStyle = '#cfd8e3'; g.font = `${Math.round(r * 0.16)}px system-ui`;
    g.textAlign = 'center';
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (a1 - a0) * i / 6;
      const x1 = cx + Math.cos(a) * r * 0.8, y1 = cy + Math.sin(a) * r * 0.8;
      const x2 = cx + Math.cos(a) * r * 0.93, y2 = cy + Math.sin(a) * r * 0.93;
      g.strokeStyle = '#cfd8e3'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
    const a = a0 + (a1 - a0) * t;
    g.strokeStyle = '#ffb340'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); g.stroke();
    g.beginPath(); g.arc(cx, cy, r * 0.09, 0, Math.PI * 2); g.fillStyle = '#e8edf3'; g.fill();
    this.screws(cx, cy, r);
    g.fillStyle = '#8fa3ba'; g.font = `${Math.round(r * 0.15)}px system-ui`;
    g.fillText(label, cx, cy - r * 0.42);
    g.fillStyle = '#ffd98c'; g.font = `bold ${Math.round(r * 0.24)}px ui-monospace, monospace`;
    g.fillText(digital, cx, cy + r * 0.52);
    g.fillStyle = '#8fa3ba'; g.font = `${Math.round(r * 0.13)}px system-ui`;
    g.fillText(unit, cx, cy + r * 0.72);
  }

  attitude(cx, cy, r, pitchDeg, rollDeg) {
    const g = this.ctx;
    g.save();
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
    g.translate(cx, cy);
    g.rotate(-rollDeg * Math.PI / 180);
    const pitchPx = Math.max(-r, Math.min(r, pitchDeg * 2.2));
    g.fillStyle = '#3d7ac2'; g.fillRect(-r, -r + pitchPx, r * 2, r * 2);
    g.fillStyle = '#8a6642'; g.fillRect(-r, pitchPx, r * 2, r * 2);
    g.fillStyle = '#ffffff'; g.fillRect(-r, pitchPx - 1.5, r * 2, 3);
    for (const p of [-20, -10, 10, 20]) {
      const y = pitchPx - p * 2.2;
      g.fillRect(-r * 0.3, y, r * 0.6, 2);
    }
    g.restore();
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.lineWidth = 4; g.strokeStyle = '#3d4654'; g.stroke();
    this.screws(cx, cy, r);
    // Fixed aircraft symbol.
    g.strokeStyle = '#ffd23e'; g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx - r * 0.55, cy); g.lineTo(cx - r * 0.16, cy); g.lineTo(cx - r * 0.16, cy + r * 0.12);
    g.moveTo(cx + r * 0.55, cy); g.lineTo(cx + r * 0.16, cy); g.lineTo(cx + r * 0.16, cy + r * 0.12);
    g.stroke();
    g.fillStyle = '#8fa3ba'; g.font = `${Math.round(r * 0.15)}px system-ui`; g.textAlign = 'center';
    g.fillText('ATTITUDE', cx, cy - r * 1.12);
  }

  compass(cx, cy, r, headingDeg) {
    const g = this.ctx;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = '#0b0e13'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#3d4654'; g.stroke();
    this.screws(cx, cy, r);
    g.save();
    g.translate(cx, cy);
    g.rotate(-headingDeg * Math.PI / 180);
    g.fillStyle = '#cfd8e3'; g.font = `bold ${Math.round(r * 0.3)}px system-ui`; g.textAlign = 'center';
    const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    for (let d = 0; d < 360; d += 30) {
      const a = d * Math.PI / 180;
      const x = Math.sin(a) * r * 0.74, y = -Math.cos(a) * r * 0.74;
      if (card[d] !== undefined) g.fillText(card[d], x, y + r * 0.1);
      else {
        g.fillRect(x - 1.5, y - r * 0.08, 3, r * 0.16);
      }
    }
    g.restore();
    // Lubber line and plane marker.
    g.strokeStyle = '#ffb340'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx, cy - r * 0.98); g.lineTo(cx, cy - r * 0.8); g.stroke();
    g.fillStyle = '#ffd23e';
    g.beginPath();
    g.moveTo(cx, cy - r * 0.3); g.lineTo(cx + r * 0.12, cy + r * 0.22); g.lineTo(cx - r * 0.12, cy + r * 0.22);
    g.closePath(); g.fill();
    g.fillStyle = '#8fa3ba'; g.font = `${Math.round(r * 0.15)}px system-ui`; g.textAlign = 'center';
    g.fillText('HEADING', cx, cy - r * 1.12);
    g.fillStyle = '#ffd98c'; g.font = `bold ${Math.round(r * 0.24)}px ui-monospace, monospace`;
    g.fillText(String(Math.round(headingDeg)).padStart(3, '0') + '°', cx, cy + r * 0.62);
  }

  fuelGauge(cx, cy, r, pct) {
    const g = this.ctx;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = '#0b0e13'; g.fill();
    g.lineWidth = 4; g.strokeStyle = '#3d4654'; g.stroke();
    this.screws(cx, cy, r);
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    const a = a0 + (a1 - a0) * Math.max(0, Math.min(1, pct / 100));
    g.strokeStyle = pct < 20 ? '#ff3b30' : '#ffb340'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); g.stroke();
    g.fillStyle = '#8fa3ba'; g.font = `${Math.round(r * 0.17)}px system-ui`; g.textAlign = 'center';
    g.fillText('FUEL', cx, cy - r * 0.4);
    g.fillStyle = '#ffd98c'; g.font = `bold ${Math.round(r * 0.26)}px ui-monospace, monospace`;
    g.fillText(Math.round(pct) + '%', cx, cy + r * 0.55);
  }

  lamp(x, y, on, colour, label) {
    const g = this.ctx;
    g.fillStyle = on ? colour : '#232830';
    g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8fa3ba'; g.font = '13px system-ui'; g.textAlign = 'left';
    g.fillText(label, x + 20, y + 4);
  }

  update(dt, state) {
    this.redrawTimer -= dt;
    if (this.redrawTimer <= 0) {
      this.redrawTimer = 0.12;
      this.draw(state);
      this.texture.needsUpdate = true;
    }
  }
}
