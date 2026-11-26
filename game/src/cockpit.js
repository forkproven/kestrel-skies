// cockpit.js — the Kestrel's cockpit: a glareshield, yoke and a live
// instrument panel. The six-pack is drawn on a canvas texture and redrawn
// a few times a second, so every gauge the pilot sees is really lit.

import * as THREE from '../vendor/three.module.min.js';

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

    // Dashboard block ahead of the pilot.
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 0.3), shell);
    dash.position.set(0, -0.49, -1.45);
    dash.rotation.x = 0.22;
    this.group.add(dash);
    // Glareshield brow over the panel — below the pilot's eye line, so the
    // runway stays visible over the nose on approach.
    const brow = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.07, 0.5), trim);
    brow.position.set(0, -0.22, -1.38);
    brow.rotation.x = 0.22;
    this.group.add(brow);
    // The panel face itself, carrying the gauge texture.
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.55),
      new THREE.MeshBasicMaterial({ map: this.texture }),
    );
    face.position.set(0, -0.49, -1.24);
    face.rotation.x = 0.1; // a slight tilt up toward the pilot's eyes
    this.group.add(face);
    // Centre pedestal with the throttle quadrant.
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.7), shell);
    pedestal.position.set(0, -0.82, -1.05);
    pedestal.rotation.x = 0.5;
    this.group.add(pedestal);
    // Yoke column and wheel.
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), trim);
    column.rotation.x = Math.PI / 2.6;
    column.position.set(0, -0.66, -1.0);
    this.group.add(column);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 20), shell);
    wheel.position.set(0, -0.55, -0.88);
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
    g.fillStyle = '#14171c';
    g.fillRect(0, 0, PANEL_W, PANEL_H);
    g.strokeStyle = '#05070a';
    // Two rows of three gauges: ASI, attitude, ALT / HDG, VSI, RPM+FUEL.
    this.gauge(120, 130, 105, 'AIRSPEED', 'kt', state.speedKt, 0, 180, state.speedKt.toFixed(0));
    this.attitude(360, 130, 105, state.pitchDeg, state.rollDeg);
    this.gauge(600, 130, 105, 'ALTIMETER', 'ft', state.altitudeFt, 0, 3000, Math.round(state.altitudeFt).toString());
    this.compass(840, 130, 105, state.headingDeg);
    this.gauge(240, 320, 72, 'VERT SPEED', 'fpm', state.verticalFpm, -2000, 2000, Math.round(state.verticalFpm).toString());
    this.gauge(500, 320, 72, 'TACH', '%', state.rpmPct, 0, 110, state.rpmPct.toString());
    this.fuelGauge(760, 320, 72, state.fuelPct);
    // Warning lamps.
    this.lamp(930, 300, state.stalled, '#ff3b30', 'STALL');
    this.lamp(930, 345, state.fuelPct < 20, '#ffb340', 'FUEL');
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
