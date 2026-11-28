// 터치 조작 레이어. #app은 상태가 바뀔 때마다 다시 그려지므로, 조작은 따로 고정된 레이어에서 받습니다.
// - tap: 화면 아무 데나 탭
// - joystick: 화면을 누른 곳이 조이스틱 중심, 끌면 방향 (PC는 WASD/화살표)
import type { Controls } from "@party/shared";

export type ControlMode = "none" | Controls;

export interface ControlHandlers {
  onTap(): void;
  onMove(x: number, z: number): void;
  onAction(kind: "a" | "b"): void;
}

const STICK_RADIUS = 60; // px
const SEND_EVERY_MS = 50;

export class TouchControls {
  private el = document.getElementById("controls")!;
  private base = this.el.querySelector<HTMLElement>(".stick-base")!;
  private knob = this.el.querySelector<HTMLElement>(".stick-knob")!;
  private mode: ControlMode = "none";
  private pointerId: number | null = null;
  private origin = { x: 0, y: 0 };
  private vec = { x: 0, z: 0 };
  private keyVec = { x: 0, z: 0 };
  private keys = new Set<string>();
  private lastSent = { x: 0, z: 0, at: 0 };

  constructor(private h: ControlHandlers) {
    this.el.addEventListener("pointerdown", (e) => this.down(e));
    this.el.addEventListener("pointermove", (e) => this.move(e));
    this.el.addEventListener("pointerup", (e) => this.up(e));
    this.el.addEventListener("pointercancel", (e) => this.up(e));
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", (e) => this.key(e, true));
    window.addEventListener("keyup", (e) => this.key(e, false));
    // 창이 포커스를 잃으면 눌린 키 초기화 (키가 눌린 채 남는 문제 방지)
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.updateKeyVec();
      this.flush(true);
    });
    setInterval(() => this.flush(), SEND_EVERY_MS);
  }

  /** 버튼 쿨타임 표시 */
  setCooldown(act: "a" | "b", cooling: boolean) {
    this.el.querySelector(`[data-act="${act}"].act-btn`)?.classList.toggle("cool", cooling);
  }

  setMode(mode: ControlMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.el.dataset.mode = mode;
    this.pointerId = null;
    this.base.style.display = "none";
    this.vec = { x: 0, z: 0 };
    this.lastSent = { x: 0, z: 0, at: 0 };
    // 카운트다운 때부터 누르고 있던 방향키는 시작하자마자 반영
    this.flush(true);
  }

  private down(e: PointerEvent) {
    if (this.mode === "none") return;
    e.preventDefault();
    if (this.mode === "tap") {
      this.h.onTap();
      navigator.vibrate?.(8);
      return;
    }
    // 오른쪽 버튼들 (점프 / 돌진 / 방어)
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (btn && (this.mode === "joystick+button" || this.mode === "joystick+2")) {
      this.h.onAction(btn.dataset.act === "b" ? "b" : "a");
      btn.classList.remove("pressed");
      void btn.offsetWidth;
      btn.classList.add("pressed");
      navigator.vibrate?.(8);
      return;
    }
    // 조이스틱을 잡은 채 두 번째 손가락 = 첫째 버튼
    if (this.mode === "joystick+button" && this.pointerId !== null) {
      this.h.onAction("a");
      return;
    }
    if (this.pointerId !== null) return;
    this.pointerId = e.pointerId;
    this.el.setPointerCapture(e.pointerId);
    this.origin = { x: e.clientX, y: e.clientY };
    this.base.style.display = "block";
    this.base.style.left = `${e.clientX}px`;
    this.base.style.top = `${e.clientY}px`;
    this.knob.style.transform = "translate(-50%, -50%)";
  }

  private move(e: PointerEvent) {
    if (e.pointerId !== this.pointerId) return;
    let dx = e.clientX - this.origin.x;
    let dy = e.clientY - this.origin.y;
    const len = Math.hypot(dx, dy);
    if (len > STICK_RADIUS) {
      // 손가락이 멀리 가면 중심이 따라옴
      const k = (len - STICK_RADIUS) / len;
      this.origin.x += dx * k;
      this.origin.y += dy * k;
      this.base.style.left = `${this.origin.x}px`;
      this.base.style.top = `${this.origin.y}px`;
      dx = e.clientX - this.origin.x;
      dy = e.clientY - this.origin.y;
    }
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const l = Math.hypot(dx, dy);
    // 작은 흔들림은 무시
    const mag = l < 8 ? 0 : Math.min(1, l / STICK_RADIUS);
    // 화면 오른쪽 = +x, 화면 아래쪽 = +z (카메라가 +z 쪽에서 내려다봄)
    this.vec = l > 0 ? { x: (dx / l) * mag, z: (dy / l) * mag } : { x: 0, z: 0 };
  }

  private up(e: PointerEvent) {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.base.style.display = "none";
    this.vec = { x: 0, z: 0 };
    this.flush(true);
  }

  private key(e: KeyboardEvent, down: boolean) {
    if ((e.target as HTMLElement)?.tagName === "INPUT") return;
    const k = e.code;
    const dirKey = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(k);
    // 방향키는 게임 밖에서도 눌림 상태를 기억 (카운트다운 중에 미리 누르기)
    if (dirKey) {
      if (down) this.keys.add(k);
      else this.keys.delete(k);
      this.updateKeyVec();
    }
    if (this.mode === "none") return;
    if (this.mode === "tap" && down && (k === "Space" || k === "Enter") && !e.repeat) {
      e.preventDefault();
      this.h.onTap();
      return;
    }
    if (this.mode === "joystick+button" && down && (k === "Space" || k === "KeyJ" || k === "KeyK") && !e.repeat) {
      e.preventDefault();
      this.h.onAction("a");
      return;
    }
    if (this.mode === "joystick+2" && down && !e.repeat) {
      if (k === "Space" || k === "KeyJ" || k === "KeyZ") {
        e.preventDefault();
        this.h.onAction("a");
        return;
      }
      if (k === "KeyK" || k === "ShiftLeft" || k === "ShiftRight" || k === "KeyX") {
        e.preventDefault();
        this.h.onAction("b");
        return;
      }
    }
    if (!dirKey) return;
    e.preventDefault();
    this.flush(true);
  }

  private updateKeyVec() {
    let x = 0;
    let z = 0;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) z -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) z += 1;
    const l = Math.hypot(x, z) || 1;
    this.keyVec = { x: x / l, z: z / l };
  }

  private flush(force = false) {
    if (this.mode !== "joystick" && this.mode !== "joystick+button" && this.mode !== "joystick+2") return;
    const v = this.pointerId !== null ? this.vec : this.keyVec;
    const now = performance.now();
    const x = Math.round(v.x * 50) / 50;
    const z = Math.round(v.z * 50) / 50;
    if (x === this.lastSent.x && z === this.lastSent.z) return;
    if (!force && now - this.lastSent.at < SEND_EVERY_MS - 5) return;
    this.lastSent = { x, z, at: now };
    this.h.onMove(x, z);
  }
}
