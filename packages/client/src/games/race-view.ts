// 추격 레이스 코스 그리기. 코스 데이터(서버가 한 번 보냄)로 만들고, 움직이는 것은 경과 시간으로 계산.
import * as THREE from "three";
import { RACE, sliderX, sweeperAngle, wallZ, type Course } from "@party/shared";

const TONES = [
  { top: "#fff3d6", side: "#ffb36b" }, // 출발/결승
  { top: "#ffd6ec", side: "#ff7fbf" },
  { top: "#d4f3ff", side: "#5cc8ff" },
  { top: "#e3ffd4", side: "#7ee05c" },
];
const CANDY = ["#ff5a8a", "#ffb020", "#7a5cff", "#22c3a6", "#ff7a3d"];

export class RaceView {
  readonly group = new THREE.Group();
  private sliders: { mesh: THREE.Object3D; o: Extract<Course["obstacles"][number], { type: "slider" }> }[] = [];
  private sweepers: { mesh: THREE.Object3D; o: Extract<Course["obstacles"][number], { type: "sweeper" }> }[] = [];
  private pads: THREE.Mesh[] = [];
  private roller: THREE.Group;
  private rollerDrum: THREE.Mesh;

  constructor(readonly course: Course) {
    const g = this.group;

    // 바닥 (두께 있는 블록, 위는 밝은 색, 옆은 진한 색)
    course.floors.forEach((f, i) => {
      const w = f.x1 - f.x0;
      const d = f.zMax - f.zMin;
      const tone = TONES[f.tone % TONES.length];
      const mats = [
        new THREE.MeshStandardMaterial({ color: tone.side }),
        new THREE.MeshStandardMaterial({ color: tone.side }),
        new THREE.MeshStandardMaterial({ color: i % 2 ? tone.top : shade(tone.top, -0.03) }),
        new THREE.MeshStandardMaterial({ color: tone.side }),
        new THREE.MeshStandardMaterial({ color: tone.side }),
        new THREE.MeshStandardMaterial({ color: tone.side }),
      ];
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), mats);
      m.position.set((f.x0 + f.x1) / 2, -0.6, (f.zMin + f.zMax) / 2);
      g.add(m);
    });

    // 바닥 줄무늬 (속도감)
    const stripeMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35 });
    for (let z = -2; z > course.endZ; z -= 3) {
      for (const f of course.floors) {
        if (z < f.zMin || z > f.zMax) continue;
        const s = new THREE.Mesh(new THREE.PlaneGeometry(f.x1 - f.x0 - 0.2, 0.25), stripeMat);
        s.rotation.x = -Math.PI / 2;
        s.position.set((f.x0 + f.x1) / 2, 0.01, z);
        g.add(s);
      }
    }

    let ci = 0;
    for (const o of course.obstacles) {
      const color = CANDY[ci++ % CANDY.length];
      if (o.type === "box") {
        const m = roundedBlock(o.w, o.h, o.d, color);
        m.position.set(o.x, 0, o.z);
        g.add(m);
      } else if (o.type === "slider") {
        const m = roundedBlock(o.w, o.h, o.d, color, true);
        m.position.set(o.x, 0, o.z);
        g.add(m);
        this.sliders.push({ mesh: m, o });
      } else if (o.type === "sweeper") {
        const arm = new THREE.Group();
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.22, o.len * 2, 16),
          new THREE.MeshStandardMaterial({ color: "#ff3b6b", roughness: 0.4 }),
        );
        bar.rotation.x = Math.PI / 2;
        bar.position.y = o.h * 0.6;
        arm.add(bar);
        // 막대 끝 공
        for (const s of [-1, 1]) {
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: "#ffe14d" }));
          ball.position.set(0, o.h * 0.6, s * o.len);
          arm.add(ball);
        }
        arm.position.set(o.x, 0, o.z);
        g.add(arm);
        this.sweepers.push({ mesh: arm, o });
      } else if (o.type === "pad") {
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(o.w, 0.16, o.d),
          new THREE.MeshStandardMaterial({ color: "#3dff8a", emissive: "#0a7a3a" }),
        );
        pad.position.set(o.x, 0.08, o.z);
        g.add(pad);
        this.pads.push(pad);
        // 화살표
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 3), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
        arrow.rotation.x = -Math.PI / 2;
        arrow.position.set(o.x, 0.2, o.z);
        g.add(arrow);
      }
    }

    // 결승 아치
    const arch = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: "#ffffff" });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4, 12), postMat);
      post.position.set((s * course.width) / 2, 2, course.finishZ);
      arch.add(post);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(course.width + 0.6, 0.9, 0.2), checkerMaterial());
    banner.position.set(0, 4, course.finishZ);
    arch.add(banner);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(course.width, 0.6), checkerMaterial());
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, course.finishZ);
    arch.add(line);
    g.add(arch);

    // 추격 롤러: 줄무늬 원통 + 가시
    this.roller = new THREE.Group();
    this.rollerDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, course.width + 2, 24, 1), stripedMaterial());
    this.rollerDrum.rotation.z = Math.PI / 2;
    this.rollerDrum.position.y = 1.1;
    this.roller.add(this.rollerDrum);
    const spikeMat = new THREE.MeshStandardMaterial({ color: "#ffffff" });
    // 가시: 드럼 기준 좌표 (원통 축 = 드럼의 y축)
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 6; i++) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + i * 0.4;
        const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 6), spikeMat);
        sp.position.set(dir.x * 1.3, -course.width / 2 + i * (course.width / 5), dir.z * 1.3);
        sp.quaternion.setFromUnitVectors(up, dir);
        this.rollerDrum.add(sp);
      }
    }
    g.add(this.roller);

    // 아래 바다 (떨어지면 퐁당)
    const goo = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 400),
      new THREE.MeshStandardMaterial({ color: "#4a5cff", emissive: "#1a1f7a", roughness: 0.25 }),
    );
    goo.rotation.x = -Math.PI / 2;
    goo.position.set(0, -6, course.endZ / 2);
    g.add(goo);

    // 멀리 떠 있는 장식 (풍선 같은 공들)
    const decoColors = ["#ffd84d", "#5cc8ff", "#ff7fbf", "#7ee05c", "#b48cff"];
    for (let i = 0; i < 40; i++) {
      const side = i % 2 ? 1 : -1;
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.8 + (i % 3) * 0.5, 16, 12),
        new THREE.MeshStandardMaterial({ color: decoColors[i % decoColors.length], roughness: 0.35 }),
      );
      ball.position.set(side * (9 + (i * 7) % 8), 1 + ((i * 13) % 7), 6 - i * ((-course.endZ + 10) / 40));
      g.add(ball);
    }
  }

  update(t: number) {
    for (const s of this.sliders) s.mesh.position.x = sliderX(s.o, t);
    for (const s of this.sweepers) s.mesh.rotation.y = sweeperAngle(s.o, t);
    const wz = this.wallZ(t);
    this.roller.position.z = wz + 1.1;
    this.rollerDrum.rotation.x = -wz / 1.1;
    for (const p of this.pads) p.scale.y = 1 + Math.sin(t * 10) * 0.3;
  }

  wallZ(t: number) {
    return t <= 0 ? RACE.wall.z0 : wallZ(this.course, t);
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amt);
  return c;
}

/** 위가 둥근 느낌의 블록 (본체 + 위 테두리) */
function roundedBlock(w: number, h: number, d: number, color: string, striped = false) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), striped ? stripedMaterial(color) : new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
  body.position.y = h / 2;
  g.add(body);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.18, d + 0.12), new THREE.MeshStandardMaterial({ color: "#ffffff" }));
  cap.position.y = h;
  g.add(cap);
  return g;
}

function canvasTexture(draw: (ctx: CanvasRenderingContext2D) => void, size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function checkerMaterial() {
  const tex = canvasTexture((ctx) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 ? "#111" : "#fff";
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  tex.magFilter = THREE.NearestFilter;
  return new THREE.MeshBasicMaterial({ map: tex });
}

function stripedMaterial(color = "#ff4d4d") {
  const tex = canvasTexture((ctx) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = "#ffffff";
    for (let i = -64; i < 64; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 8, 0);
      ctx.lineTo(i + 72, 64);
      ctx.lineTo(i + 64, 64);
      ctx.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
}
