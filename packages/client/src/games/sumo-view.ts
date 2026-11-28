// 밀어내기 아레나 바닥: 고리 모양 타일이 바깥부터 흔들리다 떨어짐. 반지름은 경과 시간으로 계산.
import * as THREE from "three";
import { SUMO, sumoRadius } from "@party/shared";

const RING_COLORS = ["#ffd84d", "#ff7fbf", "#5cc8ff", "#7ee05c", "#b48cff", "#ff9a4d", "#4de0c8"];

interface Tile {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  base: THREE.Color;
  /** 타일 안쪽 반지름 (이 값보다 바닥 반지름이 작아지면 떨어짐) */
  inner: number;
  outer: number;
  fallT: number;
  angle: number;
}

export class SumoView {
  readonly group = new THREE.Group();
  private tiles: Tile[] = [];
  private warn = new THREE.Color("#ff3030");

  constructor() {
    const R = SUMO.radiusStart;
    const rings = SUMO.rings;
    // 가운데 원판 (끝까지 남음)
    const coreR = SUMO.radiusEnd;
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(coreR, coreR, 0.8, 40),
      new THREE.MeshStandardMaterial({ color: "#fff3d6", roughness: 0.6 }),
    );
    core.position.y = -0.4;
    this.group.add(core);
    const star = new THREE.Mesh(new THREE.CircleGeometry(0.9, 5), new THREE.MeshBasicMaterial({ color: "#ff8c42" }));
    star.rotation.x = -Math.PI / 2;
    star.position.y = 0.01;
    this.group.add(star);

    for (let r = 0; r < rings; r++) {
      const inner = coreR + ((R - coreR) * r) / rings;
      const outer = coreR + ((R - coreR) * (r + 1)) / rings;
      const segs = Math.round(SUMO.segments * (outer / R)) + 6;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        const shape = new THREE.Shape();
        shape.absarc(0, 0, outer - 0.03, a0 + 0.01, a1 - 0.01, false);
        shape.absarc(0, 0, inner + 0.03, a1 - 0.01, a0 + 0.01, true);
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.8, bevelEnabled: false, curveSegments: 4 });
        geo.rotateX(Math.PI / 2);
        const base = new THREE.Color(RING_COLORS[r % RING_COLORS.length]);
        if (s % 2) base.offsetHSL(0, 0, -0.06);
        const mat = new THREE.MeshStandardMaterial({ color: base.clone(), roughness: 0.55 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = 0;
        this.group.add(mesh);
        this.tiles.push({ mesh, mat, base, inner, outer, fallT: 0, angle: (a0 + a1) / 2 });
      }
    }

    // 아래 물
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(60, 48),
      new THREE.MeshStandardMaterial({ color: "#4a5cff", emissive: "#1a1f7a", roughness: 0.25 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = -5;
    this.group.add(water);
  }

  update(t: number, dt: number, time: number) {
    const radius = sumoRadius(t);
    const soon = sumoRadius(t + SUMO.warnSec);
    for (const tile of this.tiles) {
      const mid = (tile.inner + tile.outer) / 2;
      if (radius < mid) {
        // 떨어지는 중
        tile.fallT += dt;
        tile.mesh.position.y = -tile.fallT * tile.fallT * 9;
        tile.mesh.rotation.z = Math.sin(tile.angle) * tile.fallT * 0.6;
        tile.mesh.visible = tile.mesh.position.y > -8;
      } else if (soon < mid) {
        // 곧 떨어짐: 빨갛게 깜빡이며 흔들림
        const blink = (Math.sin(time * 18) + 1) / 2;
        tile.mat.color.copy(tile.base).lerp(this.warn, 0.3 + blink * 0.5);
        tile.mesh.position.y = Math.sin(time * 40 + tile.angle * 5) * 0.04;
      } else {
        tile.mat.color.copy(tile.base);
        tile.mesh.position.y = 0;
        tile.mesh.rotation.z = 0;
        tile.fallT = 0;
        tile.mesh.visible = true;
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
