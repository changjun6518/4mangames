// three.js 배경 장면: 고정 경기장 카메라, 원형 무대, 색만 다른 캐릭터 4명.
// 1단계에서는 로비/결과 화면 뒤에서 상태를 보여주는 역할만 합니다.
import * as THREE from "three";

export interface SceneActor {
  id: string;
  color: string;
  ready: boolean;
  connected: boolean;
  /** 값이 오를 때마다 깡총 */
  value: number;
  /** 최종 순위 (0 = 없음) */
  rank: number;
}

interface ActorObj {
  group: THREE.Group;
  body: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  lastValue: number;
  hop: number;
  slot: number;
}

const SLOT_X = [-2.4, -0.8, 0.8, 2.4];

export class PartyScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private actors = new Map<string, ActorObj>();
  private phase = "home";
  private clock = new THREE.Clock();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene.background = new THREE.Color("#1b1f3b");
    this.camera.position.set(0, 5.5, 8.5);
    this.camera.lookAt(0, 0.6, 0);

    this.scene.add(new THREE.HemisphereLight("#ffffff", "#3a3f6b", 1.6));
    const sun = new THREE.DirectionalLight("#ffffff", 1.4);
    sun.position.set(3, 8, 4);
    this.scene.add(sun);

    // 원형 무대
    const stage = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.5, 0.6, 40),
      new THREE.MeshStandardMaterial({ color: "#f3e9d2", roughness: 0.9 }),
    );
    stage.position.y = -0.3;
    this.scene.add(stage);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(4.25, 0.12, 8, 48),
      new THREE.MeshStandardMaterial({ color: "#ff8c42" }),
    );
    rim.rotation.x = Math.PI / 2;
    this.scene.add(rim);

    window.addEventListener("resize", () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  setPhase(phase: string) {
    this.phase = phase;
  }

  setActors(list: SceneActor[]) {
    const seen = new Set<string>();
    list.forEach((a, slot) => {
      seen.add(a.id);
      let obj = this.actors.get(a.id);
      if (!obj) {
        obj = this.createActor();
        obj.lastValue = a.value;
        this.actors.set(a.id, obj);
      }
      obj.slot = slot;
      obj.mat.color.set(a.color);
      obj.mat.opacity = a.connected ? 1 : 0.35;
      obj.mat.transparent = !a.connected;
      if (a.value > obj.lastValue) obj.hop = 1;
      obj.lastValue = a.value;
      obj.group.userData = a;
    });
    for (const [id, obj] of this.actors) {
      if (!seen.has(id)) {
        this.scene.remove(obj.group);
        this.actors.delete(id);
      }
    }
  }

  private createActor(): ActorObj {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 4, 12), mat);
    body.position.y = 0.7;
    group.add(body);
    const eyeMat = new THREE.MeshBasicMaterial({ color: "#111" });
    for (const x of [-0.15, 0.15]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), eyeMat);
      eye.position.set(x, 0.25, 0.38);
      body.add(eye);
    }
    // 바닥 그림자 동그라미 하나 (성능 예산)
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 20),
      new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.25 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    group.add(shadow);
    this.scene.add(group);
    return { group, body, mat, lastValue: 0, hop: 0, slot: 0 };
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 무대가 화면 아래쪽에 오도록 (위쪽은 HTML 패널 자리)
    const portrait = w < h;
    this.camera.position.set(0, portrait ? 5 : 3.2, portrait ? 16 : 10.5);
    this.camera.lookAt(0, portrait ? 4.2 : 2.6, 0);
    this.camera.updateProjectionMatrix();
  }

  private frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    for (const obj of this.actors.values()) {
      const a = obj.group.userData as SceneActor;
      const targetX = SLOT_X[obj.slot] ?? 0;
      obj.group.position.x += (targetX - obj.group.position.x) * Math.min(1, dt * 6);

      // 최종 화면: 순위대로 높이
      const podium = this.phase === "final" && a.rank > 0 ? (5 - a.rank) * 0.35 : 0;
      obj.group.position.y += (podium - obj.group.position.y) * Math.min(1, dt * 4);

      obj.hop = Math.max(0, obj.hop - dt * 5);
      const hopY = Math.sin(obj.hop * Math.PI) * 0.35;
      const idle = this.phase === "lobby" && a.ready ? Math.abs(Math.sin(t * 5 + obj.slot)) * 0.3 : Math.sin(t * 2 + obj.slot) * 0.04;
      obj.body.position.y = 0.7 + hopY + idle;
      obj.body.rotation.y = Math.sin(t * 0.8 + obj.slot) * 0.3;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
