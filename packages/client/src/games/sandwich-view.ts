// 샌드위치 만들기: 팀 테이블 두 개와 쌓인 재료, 재료 3D 모양.
import * as THREE from "three";
import { INGREDIENTS, SANDWICH, TEAM_COLORS, type SandwichData } from "@party/shared";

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

export class SandwichView {
  readonly group = new THREE.Group();
  private stacks: THREE.Group[] = [];
  private ghosts: THREE.Group[] = [];
  private shown = "";
  private t = 0;

  constructor() {
    for (const t of [0, 1]) {
      const x = (t === 0 ? -1 : 1) * SANDWICH.tableX;
      const table = new THREE.Group();
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(SANDWICH.tableR + 0.15, SANDWICH.tableR + 0.15, 0.14, 28),
        new THREE.MeshStandardMaterial({ color: "#ffffff" }),
      );
      top.position.y = 0.75;
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(SANDWICH.tableR + 0.15, 0.06, 8, 28),
        new THREE.MeshStandardMaterial({ color: TEAM_COLORS[t], emissive: TEAM_COLORS[t], emissiveIntensity: 0.3 }),
      );
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.82;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.75, 12), new THREE.MeshStandardMaterial({ color: TEAM_COLORS[t] }));
      leg.position.y = 0.37;
      // 내려놓는 범위
      const zone = new THREE.Mesh(
        new THREE.RingGeometry(SANDWICH.deliverR - 0.08, SANDWICH.deliverR, 40),
        new THREE.MeshBasicMaterial({ color: TEAM_COLORS[t], transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
      );
      zone.rotation.x = -Math.PI / 2;
      zone.position.y = 0.04;
      table.add(top, rim, leg, zone);
      table.position.x = x;
      this.group.add(table);
      const stack = new THREE.Group();
      stack.position.set(x, 0.82, 0);
      this.group.add(stack);
      this.stacks.push(stack);
      // 다음에 필요한 재료 (반투명, 둥실)
      const ghost = new THREE.Group();
      ghost.position.set(x, 2.6, 0);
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
            mm.opacity = 0.55;
          }
        });
        gh.add(m);
      }
    }
  }

  update(dt: number) {
    this.t += dt;
    for (const g of this.ghosts) {
      g.position.y = 2.6 + Math.sin(this.t * 3) * 0.12;
      g.rotation.y += dt * 1.5;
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
