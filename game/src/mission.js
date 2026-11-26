// mission.js — the sortie: take off, thread every ring, come home and land.
// Owns the clock, the score and the verdict at the end of the flight.

import { MISSION } from './config.js';

export class Mission {
  constructor(course, flight) {
    this.course = course;
    this.flight = flight;
    this.state = 'ready'; // ready | flying | landed | crashed
    this.time = 0;
    this.startedAt = null;
    this.ringTimes = [];
    this.result = null;
    this.message = '';
    this.messageTimer = 0;
  }

  reset() {
    this.course.reset();
    this.state = 'ready';
    this.time = 0;
    this.startedAt = null;
    this.ringTimes = [];
    this.result = null;
    this.message = 'Throttle up and take off north. First ring: ' + this.course.rings[0].label + '.';
    this.messageTimer = 6;
  }

  say(text, seconds = 4) {
    this.message = text;
    this.messageTimer = seconds;
  }

  update(dt) {
    if (this.messageTimer > 0) this.messageTimer -= dt;
    if (this.state === 'ready' && this.flight.wasAirborne) {
      this.state = 'flying';
      this.startedAt = 0;
      this.say('Airborne. Chase the green ring.', 3.5);
    }
    if (this.state !== 'flying') return;
    this.time += dt;

    const passed = this.course.checkPass(this.flight.pos);
    if (passed >= 0) {
      this.ringTimes.push(this.time);
      const next = this.course.nextRing();
      if (next) this.say(`Ring ${passed + 1} cleared. Next: ${next.label}.`, 3.5);
      else this.say('All rings cleared. Bring her home and land on the runway.', 6);
    }

    if (this.flight.crashed) {
      this.state = 'crashed';
      this.result = this.score(true);
      return;
    }

    // A landing ends the sortie, one way or another.
    if (this.flight.wasAirborne && this.flight.onGround && this.flight.speed < 2.5) {
      this.state = 'landed';
      this.result = this.score(false);
    }
  }

  score(crashed) {
    const f = this.flight;
    const rings = this.course.passedCount;
    const ringPoints = rings * MISSION.ringScore;
    let landing = 0, soft = 0, fuelBonus = 0, timeBonus = 0;
    const onStrip = f.lastTouchdown ? f.lastTouchdown.onRunway : false;
    if (!crashed && onStrip) {
      landing = MISSION.landingBonus;
      if (f.lastTouchdown && f.lastTouchdown.sink > -2.5) soft = MISSION.softLandingBonus;
      fuelBonus = Math.round(f.fuel * MISSION.fuelBonusPerUnit);
      if (this.course.done) timeBonus = Math.max(0, Math.round((620 - this.time) * 2));
    }
    const damagePenalty = Math.round((100 - f.integrity) * 10);
    const total = Math.max(0, ringPoints + landing + soft + fuelBonus + timeBonus - damagePenalty);
    return {
      crashed,
      complete: !crashed && this.course.done && onStrip,
      rings,
      ringPoints, landing, soft, fuelBonus, timeBonus, damagePenalty,
      total,
      time: this.time,
      sink: f.lastTouchdown ? f.lastTouchdown.sink : null,
      onRunway: onStrip,
    };
  }
}
