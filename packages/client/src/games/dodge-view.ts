// 굴러온다! 바닥: 뒤로 흐르는 줄무늬 바닥 + 뒤쪽 레이저 톱날 줄 + 앞쪽 장애물 문 + 아래 물.
import * as THREE from "three";
import { DODGE, conveyorDistance } from "@party/shared";

const STRIPE_COLORS = ["#fff3d6", "#ffd6ec", "#d4f3ff", "#e3ffd4"];
const STRIPE_D = 2;

export class DodgeView {
  readonly group = new THREE.Group();
  private stripes: THREE.Mesh[] = [];
  private saws: THREE.Group[] = [];
  private sawRow = new THREE.Group();
  private laser: THREE.Mesh;
  private arrows: THREE.Mesh[] = [];

  constructor() {
    const g = this.group;
    const W = DODGE.width;
    const front = DODGE.front;
    const back = DODGE.sawZ + 1.2;
    const D = back - front;

    // 바닥 판 (줄무늬는 위에서 흘러감)
    const base = new THREE.Mesh(new THREE.BoxGeometry(W, 1, D), new THREE.MeshStandardMaterial({ color: "#e9dcc0", roughness: 0.9 }));
    base.position.set(0, -0.51, (front + back) / 2);
    g.add(base);
    const count = Math.ceil(D / STRIPE_D) + 1;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(W, STRIPE_D),
        new THREE.MeshStandardMaterial({ color: STRIPE_COLORS[i % STRIPE_COLORS.length], roughness: 0.8 }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.002;
      g.add(m);
      this.stripes.push(m);
    }
    // 흐르는 방향 화살표 (뒤로)
    const arrowMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5 });
    for (let i = 0; i < 6; i++) {
      for (const x of [-3, 3]) {
        const a = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 3), arrowMat);
        a.rotation.x = Math.PI / 2;
        a.position.set(x, 0.02, 0);
        a.userData.offset = i * (D / 6);
        g.add(a);
        this.arrows.push(a);
      }
    }
    // 옆 테두리
    const edgeMat = new THREE.MeshStandardMaterial({ color: "#ff8c42" });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, D), edgeMat);
      e.position.set((s * W) / 2, 0.05, (front + back) / 2);
      g.add(e);
    }

    // 뒤쪽 레이저 톱날 줄
    const bladeMat = new THREE.MeshStandardMaterial({ color: "#d9dde8", metalness: 0.9, roughness: 0.2 });
    const hubMat = new THREE.MeshStandardMaterial({ color: "#ff2d55", emissive: "#aa0022" });
    const n = 6;
    for (let i = 0; i < n; i++) {
      const saw = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 24), bladeMat);
      disc.rotation.x = Math.PI / 2;
      saw.add(disc);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 4), bladeMat);
        tooth.position.set(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0);
        tooth.rotation.z = a - Math.PI / 2;
        saw.add(tooth);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.2, 16), hubMat);
      hub.rotation.x = Math.PI / 2;
      saw.add(hub);
      // 톱날 면이 카메라 쪽을 봄 (동그란 톱날이 보이게)
      saw.position.set(-W / 2 + (W / (n - 1)) * i, 0.6, DODGE.sawZ + 0.4);
      this.sawRow.add(saw);
      this.saws.push(saw);
    }
    // 레이저 빛줄기
    this.laser = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.4, 0.12, 0.12),
      new THREE.MeshBasicMaterial({ color: "#ff2d55" }),
    );
    this.laser.position.set(0, 0.35, DODGE.sawZ);
    this.sawRow.add(this.laser);
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 0.4, 1.4),
      new THREE.MeshBasicMaterial({ color: "#ff2d55", transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
    );
    glow.position.set(0, 0.7, DODGE.sawZ);
    this.sawRow.add(glow);
    g.add(this.sawRow);

    // 앞쪽 낙하 구역 (경고 줄무늬)
    const drop = new THREE.Mesh(
      new THREE.PlaneGeometry(W, 1.6),
      new THREE.MeshBasicMaterial({ color: "#ffd84d", transparent: true, opacity: 0.45 }),
    );
    drop.rotation.x = -Math.PI / 2;
    drop.position.set(0, 0.01, DODGE.dropZ);
    g.add(drop);

    // 장애물이 나오는 커다란 문
    const postMat = new THREE.MeshStandardMaterial({ color: "#7a5cff" });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), postMat);
      post.position.set(s * (W / 2 + 0.6), 4.5, front - 0.5);
      g.add(post);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: "#ff5a8a" }));
    top.position.set(0, 9, front - 0.5);
    g.add(top);

    // 아래 물
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: "#4a5cff", emissive: "#1a1f7a", roughness: 0.25 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -5;
    g.add(water);
    this.update(0, 0);
  }

  /** t: 시작 후 경과 초 (시작 전이면 0 이하) */
  update(t: number, time: number) {
    const front = DODGE.front;
    const back = DODGE.sawZ + 1.2;
    const D = back - front;
    const dist = conveyorDistance(Math.max(0, t));
    // 줄무늬: 뒤로 흐르다 끝에 닿으면 앞으로 돌아감
    this.stripes.forEach((m, i) => {
      let z = front + ((i * STRIPE_D + dist) % (this.stripes.length * STRIPE_D)) - STRIPE_D / 2;
      if (z > back) z -= this.stripes.length * STRIPE_D;
      m.position.z = z;
      m.visible = z > front - STRIPE_D / 2 && z < back + STRIPE_D / 2;
      // 가장자리에서 넘치지 않게 잘라 보이게
      const over = Math.max(0, z + STRIPE_D / 2 - back) + Math.max(0, front - (z - STRIPE_D / 2));
      m.scale.y = Math.max(0.01, 1 - over / STRIPE_D);
    });
    for (const a of this.arrows) {
      a.position.z = front + ((a.userData.offset + dist) % D);
    }
    // 톱날: 시작하면 바닥에서 솟아오르고 계속 회전
    const rise = Math.max(0, Math.min(1, t / DODGE.sawRiseSec));
    this.sawRow.position.y = -1.6 + rise * 1.6;
    this.saws.forEach((s, i) => (s.rotation.z = time * 14 * (i % 2 ? 1 : -1)));
    (this.laser.material as THREE.MeshBasicMaterial).color.setHSL(0.97, 1, 0.5 + Math.sin(time * 20) * 0.1);
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
  }
}
