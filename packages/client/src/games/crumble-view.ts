// 무너지는 바닥: 타일 격자. 상태 문자열('0' 멀쩡, '1' 금 감, '2' 흔들림, '3' 떨어짐)을 받아 그림.
import * as THREE from "three";
import { CRUMBLE, crumbleTileCenter } from "@party/shared";

const COLORS = ["#ffd84d", "#ff7fbf", "#5cc8ff", "#7ee05c"];

interface Tile {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  base: THREE.Color;
  crack: THREE.Mesh;
  state: number;
  fallT: number;
}

export class CrumbleView {
  readonly group = new THREE.Group();
  private tiles: Tile[] = [];
  private red = new THREE.Color("#ff3030");

  constructor() {
    const s = CRUMBLE.size - 0.06;
    const geo = new THREE.BoxGeometry(s, 0.6, s);
    const crackGeo = new THREE.PlaneGeometry(s * 0.8, 0.06);
    const crackMat = new THREE.MeshBasicMaterial({ color: "#3a2a1a" });
    for (let j = 0; j < CRUMBLE.n; j++) {
      for (let i = 0; i < CRUMBLE.n; i++) {
        const base = new THREE.Color(COLORS[(i + j) % COLORS.length]);
        const mat = new THREE.MeshStandardMaterial({ color: base.clone(), roughness: 0.6 });
        const mesh = new THREE.Mesh(geo, mat);
        const c = crumbleTileCenter(i, j);
        mesh.position.set(c.x, -0.3, c.z);
        // 금 (한 번 밟히면 보임)
        const crack = new THREE.Group() as unknown as THREE.Mesh;
        for (const r of [0.6, -0.5]) {
          const line = new THREE.Mesh(crackGeo, crackMat);
          line.rotation.set(-Math.PI / 2, 0, r);
          line.position.y = 0.301;
          crack.add(line);
        }
        crack.visible = false;
        mesh.add(crack);
        this.group.add(mesh);
        this.tiles.push({ mesh, mat, base, crack, state: 0, fallT: 0 });
      }
    }
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: "#4a5cff", emissive: "#1a1f7a", roughness: 0.25 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -5;
    this.group.add(water);
  }

  setState(str: string) {
    for (let k = 0; k < this.tiles.length; k++) {
      const v = Number(str[k] ?? 0);
      this.tiles[k].state = v;
    }
  }

  update(dt: number, time: number) {
    for (const t of this.tiles) {
      const c = t.mesh.position;
      if (t.state === 3) {
        t.fallT += dt;
        c.y = -0.3 - t.fallT * t.fallT * 10;
        t.mesh.visible = c.y > -8;
        continue;
      }
      t.fallT = 0;
      t.mesh.visible = true;
      t.crack.visible = t.state >= 1;
      if (t.state === 2) {
        const blink = (Math.sin(time * 22) + 1) / 2;
        t.mat.color.copy(t.base).lerp(this.red, 0.35 + blink * 0.45);
        c.y = -0.3 + Math.sin(time * 50 + c.x * 3) * 0.05;
      } else {
        t.mat.color.copy(t.base);
        if (t.state === 1) t.mat.color.offsetHSL(0, -0.15, -0.12);
        c.y = -0.3;
      }
    }
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
  }
}
