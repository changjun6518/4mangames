// 배경음악: 파일 없이 WebAudio로 합성하는 루프 (직접 만든 짧은 패턴이라 저작권 걱정 없음).
// - 로비/결과: 느긋한 루프
// - 게임 중: 빠르고 긴박한 루프 (베이스 + 아르페지오 + 드럼)
// - 남은 시간 10초 이하: 템포가 더 빨라지고 경고음 추가
import { getAudio, unlockAudio } from "./sfx.ts";

type Mood = "off" | "calm" | "tense";

/** 이 기기에서 직접 켜거나 끈 선택 ("on" | "off"). 없으면 방장 폰만 재생 */
const PREF_KEY = "party.music";
const LOOKAHEAD = 0.12; // 초
const TICK_MS = 40;

// 16스텝 패턴 (반음 단위, null = 쉼). 단조 느낌으로 긴장감
const TENSE_BASS = [0, null, 0, null, 0, null, 3, null, 5, null, 5, null, 3, null, 2, null];
const TENSE_ARP = [12, 15, 19, 15, 12, 15, 19, 22, 17, 20, 24, 20, 15, 19, 22, 19];
const CALM_BASS = [0, null, null, null, 7, null, null, null, 5, null, null, null, 3, null, null, null];
const CALM_ARP = [12, null, 16, null, 19, null, 16, null, 17, null, 21, null, 19, null, 16, null];

export class Music {
  private mood: Mood = "off";
  private hurry = false;
  private step = 0;
  private nextTime = 0;
  private out: GainNode | null = null;
  private pref = localStorage.getItem(PREF_KEY) as "on" | "off" | null;
  /** 방장 기기인지 (기본값 결정용). 같은 방 폰들에서 음악이 겹쳐 들리지 않게 기본은 방장만 */
  private isHost = true;
  private get muted() {
    return this.pref ? this.pref === "off" : !this.isHost;
  }
  private root = 45; // A2 (MIDI)

  constructor() {
    setInterval(() => this.schedule(), TICK_MS);
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.pref = this.muted ? "on" : "off";
    localStorage.setItem(PREF_KEY, this.pref);
    this.applyGain();
    unlockAudio();
  }

  /** 방장 여부가 바뀌면 기본 재생 여부도 바뀜 (직접 고른 적 있으면 그대로) */
  setHost(isHost: boolean) {
    if (this.isHost === isHost) return;
    this.isHost = isHost;
    this.applyGain();
  }

  private applyGain() {
    if (this.out) this.out.gain.value = this.muted ? 0 : 0.22;
  }

  /** 분위기와 '시간 얼마 안 남음' 여부 */
  set(mood: Mood, hurry = false) {
    if (mood !== this.mood) {
      this.mood = mood;
      this.step = 0;
      // 판마다 조성을 살짝 바꿔 지루하지 않게
      if (mood === "tense") this.root = [45, 43, 47, 41][Math.floor(Math.random() * 4)];
    }
    this.hurry = hurry;
  }

  private ensureOut(ac: AudioContext) {
    if (this.out) return this.out;
    this.out = ac.createGain();
    this.out.gain.value = this.muted ? 0 : 0.22;
    this.out.connect(ac.destination);
    return this.out;
  }

  private schedule() {
    const ac = getAudio();
    if (!ac || ac.state !== "running" || this.mood === "off") {
      if (ac) this.nextTime = ac.currentTime + 0.05;
      return;
    }
    const out = this.ensureOut(ac);
    const bpm = this.mood === "calm" ? 96 : this.hurry ? 172 : 148;
    const stepDur = 60 / bpm / 4; // 16분음표
    if (this.nextTime < ac.currentTime) this.nextTime = ac.currentTime + 0.02;
    while (this.nextTime < ac.currentTime + LOOKAHEAD) {
      this.playStep(ac, out, this.step, this.nextTime, stepDur);
      this.step = (this.step + 1) % 16;
      this.nextTime += stepDur;
    }
  }

  private playStep(ac: AudioContext, out: GainNode, i: number, t: number, dur: number) {
    const tense = this.mood === "tense";
    const bass = (tense ? TENSE_BASS : CALM_BASS)[i];
    const arp = (tense ? TENSE_ARP : CALM_ARP)[i];
    const root = tense ? this.root : 45;
    if (bass !== null) this.note(ac, out, root + bass, t, dur * (tense ? 1.6 : 3.5), tense ? "sawtooth" : "triangle", tense ? 0.32 : 0.28, 700);
    if (arp !== null) this.note(ac, out, root + arp, t, dur * 0.9, "square", tense ? 0.1 : 0.07, 2600);
    if (tense) {
      // 킥 (박마다), 하이햇 (8분), 스네어 (2, 4박)
      if (i % 4 === 0) this.kick(ac, out, t);
      if (i % 2 === 1) this.hat(ac, out, t, 0.08);
      if (i === 4 || i === 12) this.snare(ac, out, t);
      // 시간 얼마 안 남았을 때 경고음
      if (this.hurry && i % 8 === 0) this.note(ac, out, root + 36, t, dur * 0.6, "square", 0.08, 5000);
    } else if (i % 4 === 2) this.hat(ac, out, t, 0.04);
  }

  private note(ac: AudioContext, out: GainNode, midi: number, t: number, dur: number, type: OscillatorType, vol: number, cutoff: number) {
    const osc = ac.createOscillator();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    f.type = "lowpass";
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(f).connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private kick(ac: AudioContext, out: GainNode, t: number) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.6, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  private noiseBuf: AudioBuffer | null = null;
  private noise(ac: AudioContext) {
    if (!this.noiseBuf) {
      const len = Math.floor(ac.sampleRate * 0.2);
      this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf;
    return src;
  }

  private hat(ac: AudioContext, out: GainNode, t: number, vol: number) {
    const src = this.noise(ac);
    const f = ac.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7000;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(f).connect(g).connect(out);
    src.start(t);
    src.stop(t + 0.05);
  }

  private snare(ac: AudioContext, out: GainNode, t: number) {
    const src = this.noise(ac);
    const f = ac.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1800;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(f).connect(g).connect(out);
    src.start(t);
    src.stop(t + 0.13);
  }
}
