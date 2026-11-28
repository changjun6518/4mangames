// 굴러온다! 바닥: 직사각형 무대 + 앞쪽 낙하 구역 표시 + 아래 물.
import * as THREE from "three";
import { DODGE } from "@party/shared";

export function makeDodgeField(): THREE.Group {
  const g = new THREE.Group();
  const W = DODGE.width;
  const D = DODGE.back - DODGE.front;
  const cz = (DODGE.back + DODGE.front) / 2;

  // 줄무늬 바닥 (가로 띠)
  const stripes = 7;
  const colors = ["#fff3d6", "#ffd6ec", "#d4f3ff", "#e3ffd4"];
  for (let i = 0; i < stripes; i++) {
    const d = D / stripes;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(W, 1, d),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.8 }),
    );
    m.position.set(0, -0.5, DODGE.front + d * (i + 0.5));
    g.add(m);
  }
  // 테두리 (위험! 가장자리)
  const edgeMat = new THREE.MeshStandardMaterial({ color: "#ff8c42" });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, D), edgeMat);
    e.position.set((s * W) / 2, 0.04, cz);
    g.add(e);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, 0.08, 0.15), new THREE.MeshStandardMaterial({ color: "#ff3b30" }));
  back.position.set(0, 0.04, DODGE.back);
  g.add(back);

  // 앞쪽 낙하 구역 (경고 줄무늬)
  const drop = new THREE.Mesh(
    new THREE.PlaneGeometry(W, 1.6),
    new THREE.MeshBasicMaterial({ color: "#ffd84d", transparent: true, opacity: 0.45 }),
  );
  drop.rotation.x = -Math.PI / 2;
  drop.position.set(0, 0.01, DODGE.dropZ);
  g.add(drop);

  // 장애물이 나오는 커다란 문 (뒤쪽 배경)
  const gate = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: "#7a5cff" });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), postMat);
    post.position.set((s * (W / 2 + 0.6)), 4.5, DODGE.front - 0.5);
    gate.add(post);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: "#ff5a8a" }));
  top.position.set(0, 9, DODGE.front - 0.5);
  gate.add(top);
  g.add(gate);

  // 아래 물
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshStandardMaterial({ color: "#4a5cff", emissive: "#1a1f7a", roughness: 0.25 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -5;
  g.add(water);
  return g;
}
