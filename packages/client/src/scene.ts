// three.js 장면: 고정 경기장 카메라, 원형 무대, 색만 다른 캐릭터 4명, 미니게임 물건과 연출.
// 서버 상태를 그리기만 합니다. 위치는 서버 값으로 부드럽게 따라갑니다(보간).
import * as THREE from "three";
import { ARENA_RADIUS, DODGE, FAKE, FAKE_PADS, PLAYER_RADIUS, parseDodgeKind } from "@party/shared";
import { DodgeView } from "./games/dodge-view.ts";
import { CrumbleView } from "./games/crumble-view.ts";
import { SumoView } from "./games/sumo-view.ts";
import { MemoryView } from "./games/memory-view.ts";
import { SandwichView, makeIngredient } from "./games/sandwich-view.ts";

export interface SceneActor {
  id: string;
  color: string;
  ready: boolean;
  connected: boolean;
  /** 값이 오를 때마다 깡총 */
  value: number;
  /** 최종 순위 (0 = 없음) */
  rank: number;
  x: number;
  y: number;
  z: number;
  rot: number;
  stun: boolean;
  flag: string;
  /** "crown" = 왕관을 쓰고 있음, "bomb" = 폭탄을 들고 있음 */
  role: string;
  /** 폭탄 돌리기: 1이면 곧 터짐 */
  react: number;
  isMe: boolean;
}

export interface SceneItem {
  kind: string;
  x: number;
  y: number;
  z: number;
}

/** lobby: 캐릭터가 한 줄로 서 있음, arena: 서버 위치대로 */
export type SceneMode = "lobby" | "arena";

interface ActorObj {
  group: THREE.Group;
  body: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  stars: THREE.Group;
  meRing: THREE.Mesh;
  lastValue: number;
  hop: number;
  slot: number;
  fall: number;
  /** 착지 찌그러짐 */
  squash: number;
  lastY: number;
  vy: number;
  feet: THREE.Mesh[];
  shield: THREE.Mesh;
  crown: THREE.Group;
  bombHat: THREE.Group;
  snowHat: THREE.Mesh;
  shadow: THREE.Mesh;
  meRingBase: number;
  ice: THREE.Mesh;
  windT: number;
  /** 내 캐릭터 예측 위치 (서버보다 먼저 움직임) */
  pred: { x: number; z: number } | null;
  /** 서버 위치를 부드럽게 만든 값 (30번/초로 오는 계단을 없앰) */
  srv: { x: number; z: number } | null;
  localDashUntil: number;
  localDashDir: { x: number; z: number };
  localBlockUntil: number;
  localJumpAt: number;
  data: SceneActor;
}

interface ItemObj {
  mesh: THREE.Object3D;
  marker: THREE.Mesh;
  data: SceneItem;
  target: THREE.Vector3;
}

interface Effect {
  obj: THREE.Mesh;
  age: number;
  life: number;
  grow: number;
}

const SLOT_X = [-2.4, -0.8, 0.8, 2.4];
const DODGE_KINDS = /^(boulder|log|wall)/;

/** 굴러오는 장애물 모양 (첫 자식이 구르는 부분) */
function makeDodgeObstacle(kind: string): THREE.Group {
  const { type, param } = parseDodgeKind(kind);
  const g = new THREE.Group();
  if (type === "boulder") {
    const ball = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(DODGE.boulderR, 1),
      new THREE.MeshStandardMaterial({ color: "#ff5a8a", roughness: 0.4, flatShading: true }),
    );
    ball.add(core);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(DODGE.boulderR * 0.98, 0.09, 8, 24),
      new THREE.MeshStandardMaterial({ color: "#ffffff" }),
    );
    band.rotation.y = Math.PI / 2;
    ball.add(band);
    g.add(ball);
  } else if (type === "log") {
    const roll = new THREE.Group();
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(DODGE.logR, DODGE.logR, param, 16),
      new THREE.MeshStandardMaterial({ color: "#ffb020", roughness: 0.5 }),
    );
    log.rotation.z = Math.PI / 2;
    roll.add(log);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(DODGE.logR + 0.06, DODGE.logR + 0.06, 0.18, 16),
        new THREE.MeshStandardMaterial({ color: "#7a5cff" }),
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.x = (s * param) / 2;
      roll.add(cap);
    }
    g.add(roll);
  } else {
    // 벽: 틈(param 위치)을 빼고 양쪽 두 덩어리
    const walls = new THREE.Group();
    const hw = DODGE.width / 2;
    const gap0 = param - DODGE.gapW / 2;
    const gap1 = param + DODGE.gapW / 2;
    const mat = new THREE.MeshStandardMaterial({ color: "#22c3a6", roughness: 0.5 });
    const capMat = new THREE.MeshStandardMaterial({ color: "#ffffff" });
    for (const [a, b] of [
      [-hw - 0.3, gap0],
      [gap1, hw + 0.3],
    ]) {
      const w = b - a;
      if (w <= 0.05) continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, DODGE.wallH, DODGE.wallD), mat);
      m.position.set((a + b) / 2, DODGE.wallH / 2, 0);
      walls.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.16, DODGE.wallD + 0.1), capMat);
      cap.position.set((a + b) / 2, DODGE.wallH, 0);
      walls.add(cap);
    }
    g.add(walls);
  }
  return g;
}
const BG_NORMAL = new THREE.Color("#8fd8ff");
const BG_STORM = new THREE.Color("#0b0d1c");
const BG_FLASH = new THREE.Color("#f4f6ff");

export class PartyScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private actors = new Map<string, ActorObj>();
  private items = new Map<string, ItemObj>();
  private effects: Effect[] = [];
  private phase = "home";
  private mode: SceneMode = "lobby";
  private gameId = "";
  private clock = new THREE.Clock();
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private shake = 0;
  private flash = 0;
  private bolt: THREE.Group;
  private clouds: THREE.Group;
  private hemi: THREE.HemisphereLight;
  private stage = new THREE.Group();
  private dodge: DodgeView | null = null;
  private crumble: CrumbleView | null = null;
  private pads: THREE.Group | null = null;
  private snowField: THREE.Group | null = null;
  private flakes: THREE.Points | null = null;
  private sumo: SumoView | null = null;
  private memory: MemoryView | null = null;
  private sandwich: SandwichView | null = null;
  /** 미니게임 경과 시간(초), 서버 시계 기준 */
  private gameTime = 0;
  private timeFn: () => number = () => 0;

  // 재사용 자원
  private coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.08, 20);
  private coinMat = new THREE.MeshStandardMaterial({ color: "#ffcc33", metalness: 0.6, roughness: 0.3, emissive: "#664400" });
  private bigMat = new THREE.MeshStandardMaterial({ color: "#ffe680", metalness: 0.7, roughness: 0.2, emissive: "#aa7700" });
  private bombGeo = new THREE.SphereGeometry(0.36, 16, 12);
  private bombMat = new THREE.MeshStandardMaterial({ color: "#222", roughness: 0.5, emissive: "#300" });
  private fuseMat = new THREE.MeshBasicMaterial({ color: "#ff4422" });
  private markerGeo = new THREE.RingGeometry(0.25, 0.4, 24);
  private boomGeo = new THREE.SphereGeometry(1, 16, 12);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene.background = BG_NORMAL.clone();

    this.hemi = new THREE.HemisphereLight("#ffffff", "#8a7fb8", 1.5);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight("#ffffff", 1.4);
    sun.position.set(3, 8, 4);
    this.scene.add(sun);

    // 원형 경기장 (서버 판정과 같은 반지름)
    const R = ARENA_RADIUS;
    const stage = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R + 0.3, 0.6, 48),
      new THREE.MeshStandardMaterial({ color: "#f3e9d2", roughness: 0.9 }),
    );
    stage.position.y = -0.3;
    this.stage.add(stage);
    const inner = new THREE.Mesh(
      new THREE.RingGeometry(R * 0.45, R * 0.47, 48),
      new THREE.MeshBasicMaterial({ color: "#e6d8b8" }),
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.005;
    this.stage.add(inner);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.05, 0.14, 8, 64), new THREE.MeshStandardMaterial({ color: "#ff8c42" }));
    rim.rotation.x = Math.PI / 2;
    this.stage.add(rim);
    this.scene.add(this.stage);

    this.bolt = this.makeBolt();
    this.scene.add(this.bolt);
    this.clouds = this.makeClouds();
    this.scene.add(this.clouds);

    window.addEventListener("resize", () => this.resize());
    this.resize();
    this.camPos.copy(this.cameraTarget().pos);
    this.camLook.copy(this.cameraTarget().look);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  setView(phase: string, mode: SceneMode, gameId: string) {
    this.phase = phase;
    this.mode = mode;
    this.gameId = gameId;
  }

  /** 눈싸움: 눈밭과 떨어지는 눈 */
  setSnow(on: boolean) {
    if (on && !this.snowField) {
      const g = new THREE.Group();
      const field = new THREE.Mesh(
        new THREE.CircleGeometry(ARENA_RADIUS - 0.05, 48),
        new THREE.MeshStandardMaterial({ color: "#f4fbff", roughness: 1 }),
      );
      field.rotation.x = -Math.PI / 2;
      field.position.y = 0.01;
      g.add(field);
      // 눈더미 몇 개 (장식)
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.5 + (i % 3) * 0.2, 12, 8), new THREE.MeshStandardMaterial({ color: "#ffffff" }));
        m.scale.y = 0.45;
        m.position.set(Math.sin(a) * (ARENA_RADIUS + 0.6), 0, Math.cos(a) * (ARENA_RADIUS + 0.6));
        g.add(m);
      }
      const n = 400;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 30;
        pos[i * 3 + 1] = Math.random() * 14;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      this.flakes = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#ffffff", size: 0.12 }));
      g.add(this.flakes);
      this.snowField = g;
      this.scene.add(g);
    } else if (!on && this.snowField) {
      this.scene.remove(this.snowField);
      this.snowField.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      this.snowField = null;
      this.flakes = null;
    }
  }

  /** 가짜 찾기: 색 발판 4개 */
  setPads(on: boolean) {
    if (on && !this.pads) {
      this.pads = new THREE.Group();
      for (const p of FAKE_PADS) {
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(FAKE.padRadius, FAKE.padRadius, 0.12, 32),
          new THREE.MeshStandardMaterial({ color: p.hex, emissive: p.hex, emissiveIntensity: 0.25 }),
        );
        pad.position.set(p.x, 0.06, p.z);
        this.pads.add(pad);
      }
      this.scene.add(this.pads);
    } else if (!on && this.pads) {
      this.scene.remove(this.pads);
      this.pads.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      this.pads = null;
    }
  }

  /** 무너지는 바닥: 켜기/끄기와 타일 상태 */
  setCrumble(on: boolean, tiles: string) {
    if (on && !this.crumble) {
      this.crumble = new CrumbleView();
      this.scene.add(this.crumble.group);
    } else if (!on && this.crumble) {
      this.scene.remove(this.crumble.group);
      this.crumble.dispose();
      this.crumble = null;
    }
    this.crumble?.setState(tiles);
  }

  /** 굴러온다! 바닥 켜기/끄기 */
  setDodge(on: boolean) {
    if (on && !this.dodge) {
      this.dodge = new DodgeView();
      this.scene.add(this.dodge.group);
    } else if (!on && this.dodge) {
      this.scene.remove(this.dodge.group);
      this.dodge.dispose();
      this.dodge = null;
    }
  }

  private localInput = { x: 0, z: 0, speed: 0 };
  /** 내 입력이 서버 위치에 반영되기까지 걸리는 시간(초) 추정 */
  private lead = 0.12;

  setLatency(rttMs: number) {
    // 입력이 서버에 가는 시간(왕복의 절반) + 서버 틱/전송 간격 정도
    this.lead = Math.min(0.4, rttMs / 2000 + 0.05);
  }

  /** 내가 지금 누르는 방향과 그 게임의 걷는 속도 (예측 이동용) */
  setLocalInput(x: number, z: number, speed: number) {
    this.localInput = { x, z, speed };
  }

  /** 버튼을 누른 순간 화면에서 바로 보여 줄 동작 (서버 확인을 기다리지 않음) */
  localAction(fx: "dash" | "jump" | "block") {
    const me = [...this.actors.values()].find((o) => o.data?.isMe);
    if (!me) return;
    const now = performance.now();
    if (fx === "dash") {
      const { x, z } = this.localInput;
      const l = Math.hypot(x, z);
      const rot = me.body.rotation.y;
      me.localDashDir = l > 0.2 ? { x: x / l, z: z / l } : { x: Math.sin(rot), z: Math.cos(rot) };
      me.localDashUntil = now + 200;
    } else if (fx === "block") me.localBlockUntil = now + 650;
    else if (fx === "jump" && me.group.position.y < 0.15 && now - me.localJumpAt > 500) me.localJumpAt = now;
  }

  /** 미니게임 경과 시간(초)을 매 프레임 물어볼 함수 */
  /** 밀어내기 아레나 바닥 켜기/끄기 */
  setSumo(on: boolean) {
    if (on && !this.sumo) {
      this.sumo = new SumoView();
      this.scene.add(this.sumo.group);
    } else if (!on && this.sumo) {
      this.scene.remove(this.sumo.group);
      this.sumo.dispose();
      this.sumo = null;
    }
  }

  /** 기억력 O/X 바닥. reveal: 정답 공개 중이면 true(O)/false(X) */
  setMemory(on: boolean, reveal: boolean | null) {
    if (on && !this.memory) {
      this.memory = new MemoryView();
      this.scene.add(this.memory.group);
    } else if (!on && this.memory) {
      this.scene.remove(this.memory.group);
      this.memory.dispose();
      this.memory = null;
    }
    this.memory?.setReveal(reveal);
  }

  /** 샌드위치 만들기 테이블 */
  setSandwich(on: boolean, data: string) {
    if (on && !this.sandwich) {
      this.sandwich = new SandwichView();
      this.scene.add(this.sandwich.group);
    } else if (!on && this.sandwich) {
      this.scene.remove(this.sandwich.group);
      this.sandwich.dispose();
      this.sandwich = null;
    }
    if (this.sandwich && data) this.sandwich.setState(data);
  }

  /** 부딪힘 연출: kind = hit | parry | block | clash */
  impact(kind: string, x: number, z: number) {
    if (kind === "smash") {
      // 장애물이 톱날에 박살: 폭발 두 번 + 흔들림
      this.explosion(x, z);
      this.explosion(x + (Math.random() - 0.5) * 1.5, z);
      return;
    }
    if (kind === "freeze" || kind === "ko" || kind === "splat") {
      const color = kind === "splat" ? "#ffffff" : "#9be7ff";
      const puff = new THREE.Mesh(this.boomGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      puff.position.set(x, 0.8, z);
      this.scene.add(puff);
      this.effects.push({ obj: puff, age: 0, life: kind === "ko" ? 0.6 : 0.35, grow: kind === "ko" ? 2.4 : 1.2 });
      if (kind !== "splat") this.shake = Math.max(this.shake, kind === "ko" ? 0.8 : 0.4);
      return;
    }
    if (kind === "windup" || kind === "throw") return;
    if (kind === "boom") {
      this.explosion(x, z);
      this.explosion(x + 0.6, z - 0.4);
      this.shake = Math.max(this.shake, 0.9);
      return;
    }
    if (kind === "thud") {
      this.shake = Math.max(this.shake, 0.15);
      return;
    }
    const color = kind === "parry" ? "#7fd4ff" : kind === "block" ? "#ffffff" : "#ffd84d";
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.12, 8, 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.6, z);
    this.scene.add(ring);
    this.effects.push({ obj: ring, age: 0, life: kind === "parry" ? 0.45 : 0.3, grow: kind === "parry" ? 2.6 : 1.6 });
    const boom = new THREE.Mesh(this.boomGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }));
    boom.position.set(x, 0.7, z);
    this.scene.add(boom);
    this.effects.push({ obj: boom, age: 0, life: 0.2, grow: 0.7 });
    this.shake = Math.max(this.shake, kind === "parry" || kind === "clash" ? 0.6 : 0.4);
  }

  setTimeSource(fn: () => number) {
    this.timeFn = fn;
  }

  /** 화면 흔들기 (부딪힘 등) */
  bump(amount: number) {
    this.shake = Math.max(this.shake, amount);
  }

  /** 미니게임 신호에 맞춘 연출 */
  cue(cue: string) {
    if (cue === "flash") {
      this.flash = 1;
      this.shake = 0.5;
      this.bolt.visible = true;
      this.bolt.position.x = (Math.random() - 0.5) * 6;
      this.bolt.rotation.y = Math.random() * Math.PI;
    } else if (cue === "thunder") {
      this.shake = 0.8;
      this.flash = -1; // 어둡게 깜빡
    }
  }

  setActors(list: SceneActor[]) {
    const seen = new Set<string>();
    list.forEach((a, slot) => {
      seen.add(a.id);
      let obj = this.actors.get(a.id);
      if (!obj) {
        obj = this.createActor();
        obj.lastValue = a.value;
        obj.group.position.set(a.x, 0, a.z);
        this.actors.set(a.id, obj);
      }
      obj.slot = slot;
      obj.mat.color.set(a.color);
      obj.mat.opacity = a.connected ? 1 : 0.35;
      obj.mat.transparent = !a.connected;
      // 물에 풍덩 (떨어지다가 탈락 판정된 순간)
      if (a.flag === "fell" && obj.data && obj.data.flag === "falling") this.splash(a.x, a.z);
      if (a.value > obj.lastValue) obj.hop = 1;
      obj.lastValue = a.value;
      obj.data = a;
    });
    for (const [id, obj] of this.actors) {
      if (!seen.has(id)) {
        this.scene.remove(obj.group);
        this.actors.delete(id);
      }
    }
  }

  setItems(items: Record<string, SceneItem>) {
    for (const [id, it] of Object.entries(items)) {
      let obj = this.items.get(id);
      if (!obj) {
        obj = this.createItem(it);
        this.items.set(id, obj);
      }
      obj.data = it;
      obj.target.set(it.x, it.y, it.z);
    }
    for (const [id, obj] of this.items) {
      if (items[id]) continue;
      // 폭탄이 땅에 닿아 사라지면 폭발
      if (obj.data.kind === "bomb" && obj.mesh.position.y < 1.5) this.explosion(obj.target.x, obj.target.z);
      else if (obj.data.kind === "proj") this.sparkle(obj.mesh.position);
      else if (obj.data.kind !== "bomb" && obj.data.kind !== "snow" && !DODGE_KINDS.test(obj.data.kind)) this.sparkle(obj.mesh.position);
      this.scene.remove(obj.mesh);
      this.scene.remove(obj.marker);
      this.items.delete(id);
    }
  }

  // ------------------------------------------------------------------ 만들기

  private createActor(): ActorObj {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45 });
    // 통통한 젤리빈 몸통
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.44, 0.5, 6, 16), mat);
    body.position.y = 0.7;
    group.add(body);
    // 얼굴: 흰자 + 눈동자 + 볼터치 + 입
    const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const pupil = new THREE.MeshBasicMaterial({ color: "#1b1b2a" });
    for (const x of [-0.15, 0.15]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), white);
      eye.scale.set(1, 1.2, 0.5);
      eye.position.set(x, 0.24, 0.4);
      body.add(eye);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), pupil);
      p.position.set(x, 0.23, 0.46);
      body.add(p);
      const cheek = new THREE.Mesh(
        new THREE.CircleGeometry(0.06, 12),
        new THREE.MeshBasicMaterial({ color: "#ff8fb0", transparent: true, opacity: 0.7 }),
      );
      cheek.position.set(x * 1.7, 0.08, 0.425);
      cheek.rotation.y = x * 1.2;
      body.add(cheek);
    }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 12, Math.PI), pupil);
    mouth.position.set(0, 0.07, 0.44);
    mouth.rotation.z = Math.PI;
    body.add(mouth);
    // 발 두 개
    // 방어 방패 (앞쪽 반투명 원판)
    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 20, 12, 0, Math.PI, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color: "#7fd4ff", transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    shield.position.y = 0.7;
    shield.visible = false;
    body.add(shield);
    shield.position.set(0, 0, 0.05);
    // 머리 위 폭탄
    const bombHat = new THREE.Group();
    const bombBall = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), new THREE.MeshStandardMaterial({ color: "#222", roughness: 0.4 }));
    bombHat.add(bombBall);
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.25, 6), new THREE.MeshStandardMaterial({ color: "#8b5a2b" }));
    fuse.position.y = 0.42;
    bombHat.add(fuse);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffcc22" }));
    spark.position.y = 0.58;
    bombHat.add(spark);
    bombHat.visible = false;
    group.add(bombHat);
    // 머리 위 눈덩이 (눈싸움) + 얼음 덩어리
    const snowHat = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 18, 14),
      new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#9fd8ff", emissiveIntensity: 0.15, roughness: 0.8 }),
    );
    snowHat.visible = false;
    group.add(snowHat);
    const ice = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.7, 1.15),
      new THREE.MeshStandardMaterial({ color: "#9be7ff", transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0.1 }),
    );
    ice.position.y = 0.8;
    ice.visible = false;
    group.add(ice);
    // 머리 위 왕관
    const crown = this.makeCrown();
    crown.position.y = 1.55;
    crown.visible = false;
    group.add(crown);
    const feet: THREE.Mesh[] = [];
    const footMat = new THREE.MeshStandardMaterial({ color: "#2b2b3a" });
    for (const x of [-0.17, 0.17]) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), footMat);
      f.scale.set(1, 0.6, 1.3);
      f.position.set(x, 0.07, 0.05);
      group.add(f);
      feet.push(f);
    }
    // 바닥 그림자 동그라미 하나 (성능 예산)
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 20),
      new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.25 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    group.add(shadow);
    // 내 캐릭터 표시 고리
    const meRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 32),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 }),
    );
    meRing.rotation.x = -Math.PI / 2;
    meRing.position.y = 0.02;
    group.add(meRing);
    // 기절 별
    const stars = new THREE.Group();
    const starMat = new THREE.MeshBasicMaterial({ color: "#ffe14d" });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), starMat);
      const a = (i / 3) * Math.PI * 2;
      s.position.set(Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45);
      stars.add(s);
    }
    stars.position.y = 1.65;
    stars.visible = false;
    group.add(stars);
    this.scene.add(group);
    return {
      group,
      body,
      mat,
      stars,
      meRing,
      lastValue: 0,
      hop: 0,
      slot: 0,
      fall: 0,
      squash: 0,
      lastY: 0,
      vy: 0,
      feet,
      shield,
      crown,
      bombHat,
      snowHat,
      ice,
      windT: 0,
      pred: null,
      srv: null,
      localDashUntil: 0,
      localDashDir: { x: 0, z: 1 },
      localBlockUntil: 0,
      localJumpAt: 0,
      shadow,
      meRingBase: 0.02,
      data: null as unknown as SceneActor,
    };
  }

  private makeCrown() {
    const g = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: "#ffcc22", metalness: 0.7, roughness: 0.25, emissive: "#664400" });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.22, 16, 1, true), gold);
    band.material.side = THREE.DoubleSide;
    g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), gold);
      spike.position.set(Math.sin(a) * 0.32, 0.2, Math.cos(a) * 0.32);
      g.add(spike);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? "#ff3b6b" : "#3bc8ff" }));
      gem.position.set(Math.sin(a) * 0.35, 0.0, Math.cos(a) * 0.35);
      g.add(gem);
    }
    return g;
  }

  private createItem(it: SceneItem): ItemObj {
    let mesh: THREE.Object3D;
    if (it.kind === "crown") {
      const g = new THREE.Group();
      const c = this.makeCrown();
      c.scale.setScalar(1.5);
      g.add(c);
      // 빛나는 기둥 (어디 떨어졌는지 잘 보이게)
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 6, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: "#ffe14d", transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
      );
      beam.position.y = 3;
      g.add(beam);
      mesh = g;
    } else if (it.kind === "snow" || it.kind === "proj") {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(it.kind === "snow" ? 0.45 : 0.45, 18, 14),
        new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#bfe6ff", emissiveIntensity: it.kind === "proj" ? 0.6 : 0.2, roughness: 0.8 }),
      );
      g.add(ball);
      if (it.kind === "snow") {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.7, 24),
          new THREE.MeshBasicMaterial({ color: "#7fd4ff", transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -0.45;
        g.add(ring);
      }
      mesh = g;
    } else if (DODGE_KINDS.test(it.kind)) {
      mesh = makeDodgeObstacle(it.kind);
    } else if (it.kind.startsWith("ing:")) {
      const g = new THREE.Group();
      const m = makeIngredient(it.kind.slice(4));
      m.rotation.x = 0.35;
      m.scale.setScalar(1.3);
      g.add(m);
      mesh = g;
    } else if (it.kind === "bomb") {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(this.bombGeo, this.bombMat));
      const fuse = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), this.fuseMat);
      fuse.position.y = 0.4;
      g.add(fuse);
      mesh = g;
    } else {
      const m = new THREE.Mesh(this.coinGeo, it.kind === "big" ? this.bigMat : this.coinMat);
      if (it.kind === "big") m.scale.setScalar(1.7);
      m.rotation.x = Math.PI / 2;
      m.position.y = 0.32;
      const g = new THREE.Group();
      g.add(m);
      mesh = g;
    }
    mesh.position.set(it.x, it.y, it.z);
    this.scene.add(mesh);
    const marker = new THREE.Mesh(
      this.markerGeo,
      new THREE.MeshBasicMaterial({ color: it.kind === "bomb" ? "#ff3b30" : "#ffcc33", transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(it.x, 0.03, it.z);
    this.scene.add(marker);
    return { mesh, marker, data: it, target: new THREE.Vector3(it.x, it.y, it.z) };
  }

  private makeBolt() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: "#fffbe0" });
    let x = 0;
    let y = 14;
    for (let i = 0; i < 6; i++) {
      const nx = x + (Math.random() - 0.5) * 2.2;
      const ny = y - 2.3;
      const len = Math.hypot(nx - x, ny - y);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.18, len, 0.18), mat);
      seg.position.set((x + nx) / 2, (y + ny) / 2, -4);
      seg.rotation.z = Math.atan2(-(nx - x), ny - y);
      g.add(seg);
      x = nx;
      y = ny;
    }
    g.visible = false;
    return g;
  }

  private makeClouds() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: "#3a3f5c", roughness: 1 });
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(1 + Math.random() * 0.8, 12, 8), mat);
        s.position.set(j * 1.3 - 2, Math.random() * 0.6, Math.random() * 0.8);
        c.add(s);
      }
      c.position.set(-14 + i * 4.5 + Math.random() * 2, 6.5 + Math.random() * 1.5, -9 - Math.random() * 3);
      g.add(c);
    }
    g.visible = false;
    return g;
  }

  private explosion(x: number, z: number) {
    const mesh = new THREE.Mesh(this.boomGeo, new THREE.MeshBasicMaterial({ color: "#ff7a1a", transparent: true, opacity: 0.85 }));
    mesh.position.set(x, 0.3, z);
    mesh.scale.setScalar(0.3);
    this.scene.add(mesh);
    this.effects.push({ obj: mesh, age: 0, life: 0.45, grow: 1.8 });
    this.shake = Math.max(this.shake, 0.35);
  }

  /** 물에 빠질 때 물보라 */
  private splash(x: number, z: number) {
    for (const [r, life, grow] of [[0.6, 0.6, 3], [0.3, 0.45, 1.8]] as const) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r, r + 0.25, 24),
        new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, -4.9, z);
      this.scene.add(ring);
      this.effects.push({ obj: ring, age: 0, life, grow });
    }
    const drop = new THREE.Mesh(this.boomGeo, new THREE.MeshBasicMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.8 }));
    drop.position.set(x, -4.6, z);
    this.scene.add(drop);
    this.effects.push({ obj: drop, age: 0, life: 0.4, grow: 1.2 });
  }

  /** 점프/착지 먼지 (발밑에 퍼지는 하얀 고리) */
  private dust(x: number, z: number) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.45, 20),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.05, z);
    this.scene.add(ring);
    this.effects.push({ obj: ring, age: 0, life: 0.35, grow: 1.6 });
  }

  private sparkle(pos: THREE.Vector3) {
    const mesh = new THREE.Mesh(this.boomGeo, new THREE.MeshBasicMaterial({ color: "#fff2a8", transparent: true, opacity: 0.9 }));
    mesh.position.copy(pos);
    mesh.position.y = Math.max(0.5, pos.y);
    mesh.scale.setScalar(0.15);
    this.scene.add(mesh);
    this.effects.push({ obj: mesh, age: 0, life: 0.25, grow: 0.6 });
  }

  // ------------------------------------------------------------------ 카메라와 매 프레임

  /**
   * 화면이 좁으면(세로 폰) 경기장 좌우가 잘리지 않도록 카메라를 뒤로 뺌.
   * halfWidth: 화면 가로에 다 들어와야 하는 경기장 반폭(m)
   */
  private fit(cam: { pos: THREE.Vector3; look: THREE.Vector3 }, halfWidth: number) {
    const offset = cam.pos.clone().sub(cam.look);
    const d = offset.length();
    const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const hHalfTan = Math.tan(vHalf) * this.camera.aspect;
    // 가까운 쪽 가장자리는 더 넓게 보이므로 여유 1.2배
    const need = (halfWidth * 1.2) / hHalfTan;
    if (need > d) cam.pos = cam.look.clone().add(offset.multiplyScalar(need / d));
    return cam;
  }

  private cameraTarget() {
    const c = this.cameraTargetRaw();
    if (this.mode !== "arena") return c;
    const half = this.crumble ? 6.6 : this.sumo ? 7.3 : this.sandwich ? 7.4 : this.dodge ? 5.8 : ARENA_RADIUS + 0.3;
    return this.fit(c, half);
  }

  private cameraTargetRaw() {
    const portrait = window.innerWidth < window.innerHeight;
    if (this.mode === "arena" && this.crumble) {
      return portrait
        ? { pos: new THREE.Vector3(0, 31, 14), look: new THREE.Vector3(0, 0, 1.5) }
        : { pos: new THREE.Vector3(0, 15.5, 9.5), look: new THREE.Vector3(0, 0, 1) };
    }
    if (this.mode === "arena" && this.dodge) {
      // 굴러온다!: 플레이어 뒤에서 앞쪽(장애물 오는 쪽)을 봄
      return portrait
        ? { pos: new THREE.Vector3(0, 16, 18), look: new THREE.Vector3(0, 0, -1.2) }
        : { pos: new THREE.Vector3(0, 10, 13.5), look: new THREE.Vector3(0, 0, -1) };
    }
    if (this.mode === "arena" && this.sumo) {
      return portrait
        ? { pos: new THREE.Vector3(0, 30, 14), look: new THREE.Vector3(0, 0, 2) }
        : { pos: new THREE.Vector3(0, 16, 9), look: new THREE.Vector3(0, 0, 1.4) };
    }
    if (this.mode === "arena") {
      // 경기장 전체가 보이는 비스듬한 고정 카메라
      return portrait
        ? { pos: new THREE.Vector3(0, 19, 13), look: new THREE.Vector3(0, 0, 0.8) }
        : { pos: new THREE.Vector3(0, 12, 9.5), look: new THREE.Vector3(0, 0, 0.6) };
    }
    // 로비: 무대가 화면 아래쪽 (위쪽은 HTML 패널 자리)
    return portrait
      ? { pos: new THREE.Vector3(0, 5, 16), look: new THREE.Vector3(0, 4.2, 0) }
      : { pos: new THREE.Vector3(0, 3.2, 10.5), look: new THREE.Vector3(0, 2.6, 0) };
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    const follow = 1 - Math.exp(-dt * 14);

    // 카메라
    const target = this.cameraTarget();
    this.camPos.lerp(target.pos, 1 - Math.exp(-dt * 4));
    this.camLook.lerp(target.look, 1 - Math.exp(-dt * 4));
    this.shake = Math.max(0, this.shake - dt * 2);
    const sh = this.shake * this.shake * 0.4;
    this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * sh, this.camPos.y + (Math.random() - 0.5) * sh, this.camPos.z);
    this.camera.lookAt(this.camLook);

    // 레이스 코스
    this.gameTime = this.timeFn();

    if (this.sumo) this.sumo.update(this.gameTime, dt, t);
    if (this.memory) this.memory.update(dt);
    if (this.sandwich) this.sandwich.update(dt);
    if (this.dodge) this.dodge.update(this.gameTime, t);
    if (this.crumble) this.crumble.update(dt, t);
    if (this.flakes) {
      const arr = this.flakes.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < arr.count; i++) {
        let y = arr.getY(i) - dt * 1.6;
        if (y < 0) y += 14;
        arr.setY(i, y);
        arr.setX(i, arr.getX(i) + Math.sin(t + i) * dt * 0.2);
      }
      arr.needsUpdate = true;
    }
    this.stage.visible = !((this.dodge || this.sumo || this.crumble || this.sandwich) && this.mode === "arena");

    // 하늘: 번개 게임은 폭풍
    const storm = false;
    this.clouds.visible = storm;
    const bg = this.scene.background as THREE.Color;
    if (this.flash > 0) {
      bg.copy(BG_FLASH).lerp(BG_STORM, 1 - this.flash);
      this.flash = Math.max(0, this.flash - dt * 2.5);
      this.bolt.visible = this.flash > 0.5;
    } else if (this.flash < 0) {
      // 천둥: 살짝 밝아졌다 어두워짐
      bg.copy(BG_STORM).lerp(new THREE.Color("#3b3550"), Math.sin(-this.flash * Math.PI));
      this.flash = Math.min(0, this.flash + dt * 3);
      this.bolt.visible = false;
    } else {
      bg.lerp(storm ? BG_STORM : BG_NORMAL, 1 - Math.exp(-dt * 3));
      this.bolt.visible = false;
    }
    this.hemi.intensity = storm ? 0.9 + Math.max(0, this.flash) * 2 : 1.6;

    // 캐릭터
    for (const obj of this.actors.values()) {
      const a = obj.data;
      let tx: number;
      let tz: number;
      let ty = 0;
      // 내 캐릭터는 누르는 즉시 먼저 움직이고, 서버 위치로 부드럽게 끌려감 (예측 + 보정)
      const nowMs = performance.now();
      const canPredict =
        this.mode === "arena" &&
        a.isMe &&
        (this.phase === "playing" || this.phase === "practice") &&
        this.localInput.speed > 0 &&
        !a.stun &&
        // 돌진/넉백처럼 서버가 빠르게 움직이는 동안은 예측하지 않고 서버를 그대로 따라감 (앞뒤로 튀는 것 방지)
        !["fell", "falling", "sawed", "crushed", "out", "boom", "frozen", "windup", "finish", "dash"].includes(a.flag);
      if (canPredict) {
        if (!obj.pred) obj.pred = { x: obj.group.position.x, z: obj.group.position.z };
        let vx = this.localInput.x * this.localInput.speed;
        let vz = this.localInput.z * this.localInput.speed;
        // 돌진은 위치를 예측하지 않음 (기울기만 바로 보여 줌). 서버 돌진이 오면 위에서 예측을 끔
        if (nowMs < obj.localDashUntil) {
          vx *= 0.3;
          vz *= 0.3;
        }
        obj.pred.x += vx * dt;
        obj.pred.z += vz * dt;
        // 서버 위치는 조금 늦게 오므로, "서버 위치 + 그동안 내가 더 간 거리"를 목표로 아주 살살 맞춤.
        // (늦은 서버 위치로 바로 당기면 걷는 내내 뒤로 끌려 버벅거림)
        if (!obj.srv) obj.srv = { x: a.x, z: a.z };
        const ks = 1 - Math.exp(-dt * 20);
        obj.srv.x += (a.x - obj.srv.x) * ks;
        obj.srv.z += (a.z - obj.srv.z) * ks;
        const tgtX = obj.srv.x + vx * this.lead;
        const tgtZ = obj.srv.z + vz * this.lead;
        const k = 1 - Math.exp(-dt * 3);
        obj.pred.x += (tgtX - obj.pred.x) * k;
        obj.pred.z += (tgtZ - obj.pred.z) * k;
        if (Math.hypot(a.x - obj.pred.x, a.z - obj.pred.z) > 2.5) obj.pred = { x: a.x, z: a.z };
        // 다른 캐릭터와 부딪히면 화면에서도 뚫고 지나가지 않게 밀어냄 (서버와 같은 반지름)
        for (const other of this.actors.values()) {
          if (other === obj || !other.data) continue;
          if (["fell", "falling", "sawed", "crushed", "out", "boom"].includes(other.data.flag)) continue;
          if (Math.abs(other.group.position.y - obj.group.position.y) > 1) continue;
          const dx = obj.pred.x - other.group.position.x;
          const dz = obj.pred.z - other.group.position.z;
          const d = Math.hypot(dx, dz);
          const min = PLAYER_RADIUS * 2;
          if (d < min && d > 1e-4) {
            obj.pred.x = other.group.position.x + (dx / d) * min;
            obj.pred.z = other.group.position.z + (dz / d) * min;
          }
        }
      } else {
        obj.pred = null;
        obj.srv = null;
      }
      if (this.mode === "arena") {
        tx = obj.pred ? obj.pred.x : a.x;
        tz = obj.pred ? obj.pred.z : a.z;
        ty = a.y;
        // 점프도 누르는 순간 바로 (서버 높이와 둘 중 높은 쪽)
        if (obj.pred && obj.localJumpAt) {
          const jt = (nowMs - obj.localJumpAt) / 1000;
          const localY = jt < 0.7 ? Math.max(0, 7.8 * jt - 12 * jt * jt) : 0;
          ty = Math.max(ty, localY);
        }
      } else {
        tx = SLOT_X[obj.slot] ?? 0;
        tz = 0;
        if (this.phase === "final" && a.rank > 0) ty = (5 - a.rank) * 0.35;
      }
      if (obj.pred) {
        // 예측 위치는 이미 부드러우니 그대로
        obj.group.position.x = tx;
        obj.group.position.z = tz;
      } else {
        obj.group.position.x += (tx - obj.group.position.x) * follow;
        obj.group.position.z += (tz - obj.group.position.z) * follow;
      }
      const prevX = obj.group.position.x;
      obj.group.position.y += (ty - obj.group.position.y) * (this.mode === "arena" ? follow : Math.min(1, dt * 4));
      // 착지하면 납작, 위로 뜨면 길쭉
      const vy = (obj.group.position.y - obj.lastY) / Math.max(dt, 1e-3);
      obj.lastY = obj.group.position.y;
      if (obj.vy < -2 && Math.abs(vy) < 0.5 && obj.group.position.y < 0.2) {
        obj.squash = 0.45;
        this.dust(obj.group.position.x, obj.group.position.z);
      }
      // 뛰어오르는 순간에도 먼지
      if (this.mode === "arena" && obj.vy <= 0.5 && vy > 4 && obj.group.position.y < 0.5) this.dust(obj.group.position.x, obj.group.position.z);
      // 그림자와 내 표시 고리는 바닥에 붙어 있고, 높이 뜰수록 작고 흐려짐 → 점프가 잘 보임
      const h = Math.max(0, obj.group.position.y);
      obj.shadow.position.y = 0.012 - obj.group.position.y;
      obj.shadow.scale.setScalar(Math.max(0.35, 1 - h * 0.25));
      (obj.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.08, 0.3 - h * 0.08);
      obj.shadow.visible = obj.group.position.y > -0.5;
      obj.meRing.position.y = 0.02 - obj.group.position.y;
      obj.vy = vy;
      const stretch = Math.max(-0.35, Math.min(0.3, -vy * 0.055));
      obj.squash = Math.max(0, obj.squash - dt * 3);
      const sq = obj.squash * Math.cos(obj.squash * 9) + stretch;
      const crushed = a.flag === "crushed" || a.flag === "sawed";
      obj.body.scale.set(crushed ? 1.6 : 1 + sq * 0.6, crushed ? 0.18 : 1 - sq, crushed ? 1.6 : 1 + sq * 0.6);
      obj.group.visible = !(a.flag === "fell" && obj.group.position.y < -4.6);
      // 떨어지는 중: 버둥버둥
      if (a.flag === "falling") obj.body.rotation.x = Math.sin(t * 18) * 0.4;
      // 달릴 때 발 동동
      const moving = this.mode === "arena" && Math.abs(tx - prevX) + Math.abs(tz - obj.group.position.z) > 0.03;
      const step = moving && obj.group.position.y < 0.1 ? Math.sin(t * 22) * 0.14 : 0;
      obj.feet[0].position.z = 0.05 + step;
      obj.feet[1].position.z = 0.05 - step;

      // 방향
      const li = this.localInput;
      const wantRot =
        this.mode === "arena"
          ? obj.pred && Math.hypot(li.x, li.z) > 0.2
            ? Math.atan2(li.x, li.z)
            : a.rot
          : Math.sin(t * 0.8 + obj.slot) * 0.3;
      let dr = wantRot - obj.body.rotation.y;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      obj.body.rotation.y += dr * Math.min(1, dt * (obj.pred ? 22 : 12));

      // 깡총, 기절, 넘어짐
      obj.hop = Math.max(0, obj.hop - dt * 5);
      const hopY = Math.sin(obj.hop * Math.PI) * 0.35;
      const cheer = (this.phase === "lobby" && a.ready) || a.flag === "best" ? Math.abs(Math.sin(t * 6 + obj.slot)) * 0.3 : 0;
      const idle = Math.sin(t * 2 + obj.slot) * 0.04;
      const cheer2 = a.flag === "finish" ? Math.abs(Math.sin(t * 7 + obj.slot)) * 0.4 : 0;
      obj.body.position.y = (crushed ? 0.12 : 0.7) + hopY + cheer + cheer2 + idle;
      obj.feet.forEach((f) => (f.visible = !crushed));
      // 방어: 방패 + 웅크림, 돌진: 앞으로 기울임
      obj.shield.visible = a.flag === "block" || (a.isMe && performance.now() < obj.localBlockUntil && !a.stun);
      obj.crown.visible = a.role === "crown";
      obj.bombHat.visible = a.role === "bomb";
      // 눈싸움: 들고 있는 눈덩이, 원기옥(머리 위로 커짐), 얼음, 아웃
      obj.snowHat.visible = a.role === "snow";
      if (a.flag === "windup") obj.windT = Math.min(1, obj.windT + dt / 0.4);
      else obj.windT = Math.max(0, obj.windT - dt * 6);
      if (obj.snowHat.visible) {
        obj.snowHat.position.y = obj.body.position.y + 0.95 + obj.windT * 0.9;
        obj.snowHat.scale.setScalar(1 + obj.windT * 1.2 + Math.sin(t * 30) * 0.04 * obj.windT);
        (obj.snowHat.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.15 + obj.windT * 1.2;
      }
      obj.ice.visible = a.flag === "frozen";
      if (obj.ice.visible) obj.ice.rotation.y = Math.sin(t * 2) * 0.05;
      if (a.flag === "out") {
        obj.mat.transparent = true;
        obj.mat.opacity = 0.35;
        obj.body.rotation.z = 1.4;
      }
      if (obj.bombHat.visible) {
        obj.bombHat.position.y = obj.body.position.y + 0.95;
        // 심지 깜빡임: 곧 터지면 빠르게
        const spark = obj.bombHat.children[2] as THREE.Mesh;
        spark.visible = Math.sin(t * (a.react ? 40 : 10)) > 0;
        obj.bombHat.scale.setScalar(1 + (a.react ? Math.abs(Math.sin(t * 20)) * 0.15 : 0));
      }
      // 폭탄에 탈락: 까맣게 그을림
      obj.mat.emissive.set(a.flag === "boom" ? "#000000" : "#000000");
      if (a.flag === "boom") obj.mat.color.set("#333333");
      if (obj.crown.visible) {
        obj.crown.position.y = obj.body.position.y + 0.85;
        obj.crown.rotation.y += dt * 1.5;
      }
      if (a.flag === "block") obj.shield.scale.setScalar(1 + Math.sin(t * 20) * 0.04);
      const lean = a.flag === "dash" || (a.isMe && performance.now() < obj.localDashUntil) ? 0.5 : 0;
      obj.body.rotation.x += (lean - obj.body.rotation.x) * Math.min(1, dt * 18);

      obj.stars.visible = a.stun;
      if (a.stun) obj.stars.rotation.y += dt * 6;
      const wantFall = a.flag === "early" ? 1 : 0;
      obj.fall += (wantFall - obj.fall) * Math.min(1, dt * 8);
      obj.body.rotation.z = obj.fall * 1.4 + (a.stun ? Math.sin(t * 14) * 0.25 : 0);
      if (obj.fall > 0.01) obj.body.position.y = 0.7 - obj.fall * 0.3;

      obj.meRing.visible = a.isMe && this.mode === "arena";
    }

    // 물건
    for (const it of this.items.values()) {
      const prevZ = it.mesh.position.z;
      it.mesh.position.lerp(it.target, follow);
      if (it.data.kind === "snow" || it.data.kind === "proj") {
        it.marker.visible = false;
        if (it.data.kind === "snow") (it.mesh.children[0] as THREE.Object3D).position.y = Math.sin(t * 3 + it.mesh.position.x) * 0.08;
        else it.mesh.position.copy(it.target); // 빠르니까 보간 없이
        continue;
      }
      if (DODGE_KINDS.test(it.data.kind)) {
        // 굴러오는 장애물: 앞으로 구르는 회전
        const { type } = parseDodgeKind(it.data.kind);
        const rad = type === "boulder" ? DODGE.boulderR : DODGE.logR;
        if (type !== "wall") (it.mesh.children[0] as THREE.Object3D).rotation.x += (it.mesh.position.z - prevZ) / rad;
        it.marker.visible = type === "boulder" && it.mesh.position.y > 1.2;
        it.marker.position.set(it.mesh.position.x, 0.03, it.mesh.position.z);
        it.marker.scale.setScalar(2.4);
        continue;
      }
      if (it.data.kind.startsWith("ing:")) {
        // 바닥이면 둥실 돌고, 들고 있으면(머리 위) 캐릭터를 바로 따라감
        it.mesh.rotation.y += dt * 1.6;
        it.marker.visible = false;
        if (it.target.y > 1) it.mesh.position.copy(it.target);
        (it.mesh.children[0] as THREE.Object3D).position.y = it.target.y < 1 ? 0.1 + Math.sin(t * 3 + it.target.x) * 0.06 : 0;
        continue;
      }
      it.mesh.rotation.y += dt * (it.data.kind === "bomb" ? 1 : it.data.kind === "crown" ? 2 : 4);
      if (it.data.kind === "crown") {
        it.mesh.visible = it.target.y > -5;
        if (it.target.y < -5) it.mesh.position.copy(it.target);
      }
      // 떨어지는 중이면 바닥 표시가 커지며 진해짐
      const h = it.mesh.position.y;
      const k = Math.max(0, Math.min(1, 1 - h / 9));
      it.marker.visible = h > 0.4 && it.data.kind !== "crown";
      it.marker.position.set(it.mesh.position.x, 0.03, it.mesh.position.z);
      it.marker.scale.setScalar((it.data.kind === "bomb" ? 4 : 1.2) * (0.5 + k * 0.6));
      (it.marker.material as THREE.MeshBasicMaterial).opacity = 0.25 + k * 0.6;
      if (it.data.kind === "bomb") {
        const fuse = (it.mesh as THREE.Group).children[1] as THREE.Mesh;
        fuse.visible = Math.sin(t * 20) > 0;
      }
    }

    // 효과
    this.effects = this.effects.filter((e) => {
      e.age += dt;
      const k = e.age / e.life;
      e.obj.scale.setScalar(0.2 + k * e.grow);
      (e.obj.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - k));
      if (k >= 1) {
        this.scene.remove(e.obj);
        (e.obj.material as THREE.Material).dispose();
        return false;
      }
      return true;
    });

    this.renderer.render(this.scene, this.camera);
  }
}
