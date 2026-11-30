export let AC, wind, buzz, droneO, master;
export function audio() {
  if (AC) {
    AC.resume();
    return;
  }
  try {
    AC = new AudioContext();
  } catch {
    return;
  }
  master = AC.createGain();
  master.gain.value = 0.7;
  master.connect(AC.destination);
  const nb = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate),
    d = nb.getChannelData(0);
  let l = 0;
  for (let i = 0; i < d.length; i++) {
    l = l * 0.97 + (Math.random() * 2 - 1) * 0.03;
    d[i] = l * 6;
  }
  AC.nb = nb;
  const s = AC.createBufferSource();
  s.buffer = nb;
  s.loop = true;
  const f = AC.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 420;
  wind = AC.createGain();
  wind.gain.value = 0.12;
  s.connect(f).connect(wind).connect(master);
  s.start();
  droneO = AC.createOscillator();
  droneO.type = 'sawtooth';
  droneO.frequency.value = 118;
  const df = AC.createBiquadFilter();
  df.type = 'lowpass';
  df.frequency.value = 620;
  buzz = AC.createGain();
  buzz.gain.value = 0;
  droneO.connect(df).connect(buzz).connect(master);
  droneO.start();
}
export function burst(fr, g, len, type = 'lowpass') {
  if (!AC) return;
  const s = AC.createBufferSource();
  s.buffer = AC.nb;
  s.loop = true;
  const f = AC.createBiquadFilter();
  f.type = type;
  f.frequency.value = fr;
  const a = AC.createGain(),
    t = AC.currentTime;
  a.gain.setValueAtTime(g, t);
  a.gain.exponentialRampToValueAtTime(0.0005, t + len);
  s.connect(f).connect(a).connect(master);
  s.start(t, Math.random() * 2);
  s.stop(t + len);
}
export function ping(f, g, len, del = 0) {
  if (!AC) return;
  const o = AC.createOscillator(),
    a = AC.createGain(),
    t = AC.currentTime + del;
  o.frequency.value = f;
  o.type = 'triangle';
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(g, t + 0.02);
  a.gain.exponentialRampToValueAtTime(0.0005, t + len);
  o.connect(a).connect(master);
  o.start(t);
  o.stop(t + len);
}
export function sfx(k) {
  if (k === 'take') {
    ping(440, 0.12, 0.4);
    ping(587, 0.1, 0.5, 0.09);
  }
  if (k === 'use') ping(330, 0.12, 0.35);
  if (k === 'alert') {
    ping(196, 0.2, 0.6);
    ping(185, 0.2, 0.7, 0.06);
  }
  if (k === 'caught') burst(180, 1, 1.2);
}
