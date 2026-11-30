// procedural WebAudio: every sound is synthesised at play time, no files loaded.
// shared design: master gain 0.35 // master, fire = filtered noise, wolf growl = low sawtooth.

const MASTER = 0.35; // master gain ceiling (per shared design)

export function createAudio() {
  let ctx = null,
    master = null,
    fireGain = null,
    droneGain = null,
    noiseBuf = null,
    muted = false,
    nightOn = false;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch (e) {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER;
    master.connect(ctx.destination);
    noiseBuf = makeNoise();
    startFire();
    return true;
  }

  function makeNoise() {
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function now() {
    return ctx.currentTime;
  }

  // soft filtered knock used for chopping.
  function thunk(freq, dur, vol) {
    if (!ctx) return;
    const t = now();
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // rising triangle blip for pickups.
  function blip(f0, f1, dur, vol) {
    if (!ctx) return;
    const t = now();
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // quick two-toned craft chime.
  function chime(f0, f1) {
    blip(f0, f0, 0.08, 0.22);
    blip(f1, f1, 0.16, 0.18);
  }

  // short low thud for a wolf bite.
  function thud() {
    if (!ctx) return;
    const t = now();
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + 0.26);
  }

  function tone(freq, dur, vol, type, at) {
    if (!ctx) return;
    const t = at ?? now();
    const o = ctx.createOscillator();
    o.type = type || 'triangle';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // continuous campfire: looped noise through a band-pass.
  function startFire() {
    if (!ctx || fireGain) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1900;
    f.Q.value = 0.7;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 8;
    const lf = ctx.createGain();
    lf.gain.value = 700;
    lfo.connect(lf);
    lf.connect(f.frequency);
    fireGain = ctx.createGain();
    fireGain.gain.value = 0.12;
    src.connect(f);
    f.connect(fireGain);
    fireGain.connect(master);
    src.start();
    lfo.start();
  }

  // continuous night drone: two detuned low sines.
  function startDrone() {
    if (!ctx || droneGain) return;
    droneGain = ctx.createGain();
    droneGain.gain.value = 0.05;
    droneGain.connect(master);
    [55, 55.8].forEach((fr) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = fr;
      o.connect(droneGain);
      o.start();
    });
  }

  function stopDrone() {
    if (!droneGain) return;
    const t = now();
    droneGain.gain.cancelScheduledValues(t);
    droneGain.gain.setValueAtTime(droneGain.gain.value, t);
    droneGain.gain.linearRampToValueAtTime(0.0001, t + 0.8);
    const g = droneGain;
    setTimeout(() => {
      try {
        g.disconnect();
      } catch (e) {}
    }, 900);
    droneGain = null;
  }

  return {
    unlock() {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume();
    },
    mute: () => muted,
    get muted() { return muted; },
    setMuted(m) {
      muted = !!m;
      if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER, now(), 0.05);
    },
    setNight(on) {
      if (!ctx) return;
      nightOn = !!on;
      if (nightOn) startDrone();
      else stopDrone();
    },
    chop() {
      thunk(420, 0.12, 0.28);
    },
    pickup() {
      blip(520, 880, 0.12, 0.2);
    },
    craft() {
      chime(660, 990);
    },
    eat() {
      blip(300, 180, 0.09, 0.22);
      blip(220, 140, 0.11, 0.16);
    },
    // fire crackle: a fresh noise burst per call, plus boost the loop level.
    fire() {
      if (!ctx) return;
      const t = now();
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2400;
      f.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + 0.3);
      if (fireGain) fireGain.gain.setTargetAtTime(0.2, now(), 0.1);
    },
    growl() {
      if (!ctx) return;
      const t = now();
      // sustained low sawtooth with a slow tremolo + lowpass.
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(70, t);
      o.frequency.linearRampToValueAtTime(55, t + 0.7);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 400;
      const trem = ctx.createOscillator();
      trem.frequency.value = 9;
      const tg = ctx.createGain();
      tg.gain.value = 10;
      trem.connect(tg);
      tg.connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.1);
      g.gain.setValueAtTime(0.18, t + 0.5);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
      o.connect(lp);
      lp.connect(g);
      g.connect(master);
      o.start(t);
      trem.start(t);
      o.stop(t + 0.85);
      trem.stop(t + 0.85);
    },
    bite() {
      thud();
    },
    yelp() {
      // quick descending cry: sawtooth flick through a band-pass.
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(720, t);
      o.frequency.exponentialRampToValueAtTime(240, t + 0.22);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      o.connect(f);
      f.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + 0.32);
    },
    dawn() {
      const t = now();
      [523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.5, 0.18, 'triangle', t + i * 0.09));
    },
    night() {
      if (!ctx) return;
      const t = now();
      tone(98, 1.4, 0.2, 'sine', t);
      tone(147, 1.2, 0.12, 'sine', t + 0.1);
    },
    win() {
      const t = now();
      [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, 0.5, 0.2, 'triangle', t + i * 0.12)
      );
    },
    over() {
      if (!ctx) return;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 1.3);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.25, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      o.connect(lp);
      lp.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + 1.55);
    }
  };
}
