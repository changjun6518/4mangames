// 샌드위치 만들기: 주방 맵(바닥, 벽, 가운데 테이블 6개, 좌우 팀 조리대)과 쌓인 재료, 재료 3D 모양.
import * as THREE from "three";
import { INGREDIENTS, KITCHEN_STATIONS, KITCHEN_TABLES, SANDWICH, TEAM_COLORS, type Box, type SandwichData } from "@party/shared";

const hex = (id: string) => INGREDIENTS.find((i) => i.id === id)?.hex ?? "#ccc";

/** 재료 한 장 (가운데가 원점) */
export function makeIngredient(id: string): THREE.Object3D {
  const g = new THREE.Group();
  const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  if (id === "bread") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.96), mat("#b07a3a")));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.9), mat("#e8b86d")));
  } else if (id === "lettuce") {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.5, 0.07, 9), mat(hex(id))));
  } else if (id === "tomato") {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 18), mat(hex(id))));
  } else if (id === "cheese") {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.85), mat(hex(id)));
    m.rotation.y = Math.PI / 4;
    g.add(m);
  } else if (id === "egg") {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 16), mat("#fffaf0")));
    const y = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 14), mat("#ffc21a"));
    y.position.y = 0.02;
    g.add(y);
  } else if (id === "bacon") {
    for (const z of [-0.18, 0.18]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.26), mat(hex(id)));
      m.position.z = z;
      g.add(m);
    }
  } else if (id === "cucumber") {
    for (const [x, z] of [
      [-0.2, -0.15],
      [0.22, -0.1],
      [0, 0.22],
    ]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 14), mat(hex(id)));
      m.position.set(x, 0, z);
      g.add(m);
    }
  } else {
    // 햄
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 20), mat(hex(id))));
  }
  return g;
}

const THICK: Record<string, number> = { bread: 0.22, tomato: 0.12, lettuce: 0.07, cheese: 0.06, egg: 0.07, bacon: 0.06, cucumber: 0.08, ham: 0.08 };

function counter(b: Box, top: string, body: string, h: number) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(b.hx * 2 - 0.08, h - 0.1, b.hz * 2 - 0.08), new THREE.MeshStandardMaterial({ color: body }));
  base.position.y = (h - 0.1) / 2;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(b.hx * 2 + 0.06, 0.12, b.hz * 2 + 0.06), new THREE.MeshStandardMaterial({ color: top }));
  slab.position.y = h - 0.06;
  g.add(base, slab);
  g.position.set(b.x, 0, b.z);
  return g;
}

export class SandwichView {
  readonly group = new THREE.Group();
  private stacks: THREE.Group[] = [];
  private ghosts: THREE.Group[] = [];
  private shown = "";
  private t = 0;

  constructor() {
    const W = SANDWICH.halfW;
    const D = SANDWICH.halfD;
    // 바닥: 체크 타일
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    x.fillStyle = "#f4efe6";
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = "#d9cdb8";
    x.fillRect(0, 0, 32, 32);
    x.fillRect(32, 32, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(W, D);
    tex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 0.4, D * 2), [
      new THREE.MeshStandardMaterial({ color: "#c9b79a" }),
      new THREE.MeshStandardMaterial({ color: "#c9b79a" }),
      new THREE.MeshStandardMaterial({ map: tex }),
      new THREE.MeshStandardMaterial({ color: "#c9b79a" }),
      new THREE.MeshStandardMaterial({ color: "#c9b79a" }),
      new THREE.MeshStandardMaterial({ color: "#c9b79a" }),
    ]);
    floor.position.y = -0.2;
    this.group.add(floor);
    // 낮은 벽 (앞쪽은 카메라를 가리지 않게 아주 낮게)
    const wallMat = new THREE.MeshStandardMaterial({ color: "#8fb8de" });
    for (const [wx, wz, w, d, h] of [
      [0, -D - 0.15, W * 2 + 0.6, 0.3, 0.9],
      [0, D + 0.15, W * 2 + 0.6, 0.3, 0.25],
      [-W - 0.15, 0, 0.3, D * 2, 0.6],
      [W + 0.15, 0, 0.3, D * 2, 0.6],
    ]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(wx, h / 2, wz);
      this.group.add(m);
    }
    // 가운데 테이블 (나무)
    for (const b of KITCHEN_TABLES) this.group.add(counter(b, "#e9d3ae", "#a0703c", SANDWICH.tableH));
    // 팀 조리대
    for (const t of [0, 1] as const) {
      const b = KITCHEN_STATIONS[t];
      this.group.add(counter(b, "#ffffff", TEAM_COLORS[t], SANDWICH.tableH));
      // 도마
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 1.2), new THREE.MeshStandardMaterial({ color: "#d4a060" }));
      board.position.set(b.x, SANDWICH.tableH + 0.02, b.z);
      this.group.add(board);
      // 앞 바닥에 팀 색 매트 (여기 닿으면 쌓임)
      const mat = new THREE.Mesh(
        new THREE.PlaneGeometry(0.7, b.hz * 2 + 0.4),
        new THREE.MeshBasicMaterial({ color: TEAM_COLORS[t], transparent: true, opacity: 0.45 }),
      );
      mat.rotation.x = -Math.PI / 2;
      mat.position.set(b.x - Math.sign(b.x) * (b.hx + 0.35), 0.02, b.z);
      this.group.add(mat);
      const stack = new THREE.Group();
      stack.position.set(b.x, SANDWICH.tableH + 0.05, b.z);
      this.group.add(stack);
      this.stacks.push(stack);
      const ghost = new THREE.Group();
      ghost.position.set(b.x, 3, b.z);
      this.group.add(ghost);
      this.ghosts.push(ghost);
    }
  }

  setState(json: string) {
    let d: SandwichData;
    try {
      d = JSON.parse(json);
    } catch {
      return;
    }
    if (!d.recipes) return;
    const key = JSON.stringify([d.recipes, d.stacks]);
    if (key === this.shown) return;
    this.shown = key;
    for (const t of [0, 1] as const) {
      const st = this.stacks[t];
      for (const c of [...st.children]) st.remove(c);
      let y = 0;
      for (let i = 0; i < d.stacks[t]; i++) {
        const id = d.recipes[t][i];
        const th = THICK[id] ?? 0.08;
        const m = makeIngredient(id);
        m.position.y = y + th / 2;
        m.rotation.y = i * 0.4;
        st.add(m);
        y += th;
      }
      const gh = this.ghosts[t];
      for (const c of [...gh.children]) gh.remove(c);
      const next = d.recipes[t][d.stacks[t]];
      if (next) {
        const m = makeIngredient(next);
        m.traverse((o) => {
          const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (mm) {
            mm.transparent = true;
            mm.opacity = 0.6;
          }
        });
        gh.add(m);
      }
    }
  }

  update(dt: number) {
    this.t += dt;
    for (const g of this.ghosts) {
      g.position.y = 2.8 + Math.sin(this.t * 3) * 0.12;
      g.rotation.y += dt * 1.5;
    }
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mm of mats) {
        (mm as THREE.MeshStandardMaterial).map?.dispose();
        mm.dispose();
      }
    });
  }
}
