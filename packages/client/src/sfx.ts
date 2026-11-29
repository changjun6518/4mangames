// 효과음: 파일 없이 WebAudio로 합성. 첫 터치/키 입력 때 오디오를 켭니다(모바일 제한).
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
}

/** 배경음악 모듈이 같은 오디오를 쓰도록 */
export function getAudio(): AudioContext | null {
  return ctx;
}

window.addEventListener("pointerdown", unlockAudio, { passive: true });
window.addEventListener("keydown", unlockAudio);

function tone(freq: number, dur: number, opts: { type?: OscillatorType; to?: number; vol?: number; delay?: number } = {}) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + (opts.delay ?? 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = opts.type ?? "square";
  osc.frequency.setValueAtTime(freq, t);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  g.gain.setValueAtTime(opts.vol ?? 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.4, lowpass = 1200) {
  if (!ctx || !master) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = lowpass;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start();
}

export const sfx = {
  tick: () => tone(660, 0.08, { type: "sine", vol: 0.25 }),
  go: () => tone(990, 0.25, { type: "sine", vol: 0.3 }),
  jump: () => tone(300, 0.15, { type: "square", to: 700, vol: 0.12 }),
  land: () => tone(140, 0.06, { type: "sine", vol: 0.15 }),
  bonk: () => {
    tone(180, 0.2, { type: "sawtooth", to: 60, vol: 0.2 });
    noise(0.12, 0.25, 900);
  },
  boing: () => tone(200, 0.35, { type: "sine", to: 900, vol: 0.3 }),
  coin: () => {
    tone(988, 0.07, { type: "square", vol: 0.1 });
    tone(1319, 0.18, { type: "square", vol: 0.1, delay: 0.07 });
  },
  boom: () => noise(0.5, 0.5, 600),
  out: () => tone(500, 0.6, { type: "triangle", to: 80, vol: 0.3 }),
  crush: () => {
    noise(0.3, 0.5, 400);
    tone(120, 0.3, { type: "square", to: 40, vol: 0.2 });
  },
  finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: "square", vol: 0.12, delay: i * 0.09 })),
  thunder: () => noise(1.2, 0.5, 250),
  whoosh: () => noise(0.18, 0.3, 2500),
  charge: () => tone(200, 0.4, { type: "sine", to: 900, vol: 0.2 }),
  freeze: () => {
    tone(1600, 0.15, { type: "triangle", to: 2400, vol: 0.15 });
    noise(0.2, 0.25, 6000);
  },
  shield: () => tone(520, 0.12, { type: "triangle", to: 780, vol: 0.18 }),
  parry: () => {
    tone(1200, 0.25, { type: "square", to: 1800, vol: 0.15 });
    tone(600, 0.3, { type: "triangle", vol: 0.2 });
  },
  flash: () => noise(0.25, 0.4, 4000),
};
