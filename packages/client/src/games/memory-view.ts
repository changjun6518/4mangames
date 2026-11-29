// 기억력 O/X 바닥: 왼쪽 절반 파랑 O, 오른쪽 절반 빨강 X, 가운데 흰 줄. 정답 공개 때 맞는 쪽이 빛남.
import * as THREE from "three";
import { ARENA_RADIUS, MEMORY } from "@party/shared";

export class MemoryView {
  readonly group = new THREE.Group();
  private oMat = new THREE.MeshStandardMaterial({ color: "#2f7bff", emissive: "#2f7bff", emissiveIntensity: 0.15 });
  private xMat = new THREE.MeshStandardMaterial({ color: "#ff3b4e", emissive: "#ff3b4e", emissiveIntensity: 0.15 });
  private t = 0;
  private reveal: boolean | null = null;

  constructor() {
    const r = ARENA_RADIUS - 0.05;
    // CircleGeometry는 XY 평면 → 바닥에 눕히면 (x, y) → (x, -z)
    const left = new THREE.Mesh(new THREE.CircleGeometry(r, 48, Math.PI / 2, Math.PI), this.oMat);
    const right = new THREE.Mesh(new THREE.CircleGeometry(r, 48, -Math.PI / 2, Math.PI), this.xMat);
    for (const m of [left, right]) {
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.03;
      this.group.add(m);
    }
    const white = new THREE.MeshStandardMaterial({ color: "#ffffff" });
    const mid = new THREE.Mesh(new THREE.BoxGeometry(MEMORY.midHalf * 2, 0.05, r * 2), new THREE.MeshStandardMaterial({ color: "#f3f3f3", transparent: true, opacity: 0.85 }));
    mid.position.y = 0.04;
    this.group.add(mid);
    const o = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.32, 12, 40), white);
    o.rotation.x = -Math.PI / 2;
    o.position.set(-3, 0.1, -0.5);
    this.group.add(o);
    for (const a of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.62), white);
      bar.rotation.y = a;
      bar.position.set(3, 0.1, -0.5);
      this.group.add(bar);
    }
  }

  /** 정답 공개: true = O, false = X, null = 공개 안 함 */
  setReveal(ans: boolean | null) {
    this.reveal = ans;
  }

  update(dt: number) {
    this.t += dt;
    const pulse = 0.55 + Math.sin(this.t * 10) * 0.3;
    this.oMat.emissiveIntensity = this.reveal === null ? 0.15 : this.reveal ? pulse : 0;
    this.xMat.emissiveIntensity = this.reveal === null ? 0.15 : this.reveal ? 0 : pulse;
    this.oMat.color.set(this.reveal === false ? "#3a4660" : "#2f7bff");
    this.xMat.color.set(this.reveal === true ? "#5a3a46" : "#ff3b4e");
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
  }
}
