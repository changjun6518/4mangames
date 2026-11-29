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

/** 이만큼 끌면 최고 속도 (짧게 끌어도 되도록 작게) */
const STICK_RADIUS = 44; // px
const DEAD_ZONE = 5; // px
/** 위/아래/좌/우에 가까우면 딱 맞춰 줌 (각도, 라디안) */
const AXIS_SNAP = 0.2;
const SEND_EVERY_MS = 33;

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

  /** 지금 누르고 있는 방향 (화면 예측 이동용) */
  getVec() {
    if (this.mode !== "joystick" && this.mode !== "joystick+button" && this.mode !== "joystick+2") return { x: 0, z: 0 };
    return this.pointerId !== null ? this.vec : this.keyVec;
  }

  /** 첫째 버튼 이름 (점프 / 대시 / 돌진) */
  setButtonLabel(text: string) {
    const b = this.el.querySelector<HTMLElement>(".act-btn.jump");
    if (b && b.textContent !== text) b.textContent = text;
  }

  /** 버튼 두 개 모드의 이름 (돌진 / 방어 · 집기) */
  setButtonLabels2(a: string, b: string) {
    const da = this.el.querySelector<HTMLElement>(".act-btn.dash");
    const db = this.el.querySelector<HTMLElement>(".act-btn.guard");
    if (da && da.textContent !== a) da.textContent = a;
    if (db && db.textContent !== b) db.textContent = b;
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
    this.restBase();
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
    // 버튼이 있는 모드에서는 화면 오른쪽(버튼 쪽) 빈 곳을 눌러도 조이스틱이 생기지 않게
    if ((this.mode === "joystick+button" || this.mode === "joystick+2") && e.clientX > window.innerWidth * 0.62) return;
    this.pointerId = e.pointerId;
    this.el.setPointerCapture(e.pointerId);
    this.origin = { x: e.clientX, y: e.clientY };
    this.base.classList.remove("idle");
    this.base.style.display = "block";
    this.base.style.left = `${e.clientX}px`;
    this.base.style.top = `${e.clientY}px`;
    this.knob.style.transform = "translate(-50%, -50%)";
    navigator.vibrate?.(5);
  }

  /** 손을 뗐을 때: 왼쪽 아래 기본 자리에 흐리게 보여 줌 (어디를 누르면 되는지 안내) */
  private restBase() {
    const on = this.mode === "joystick" || this.mode === "joystick+button" || this.mode === "joystick+2";
    const touch = matchMedia("(pointer: coarse)").matches;
    this.base.style.display = on && touch ? "block" : "none";
    this.base.classList.add("idle");
    this.base.style.left = `${Math.max(80, window.innerWidth * 0.16)}px`;
    this.base.style.top = `${window.innerHeight - Math.max(90, window.innerHeight * 0.18)}px`;
    this.knob.style.transform = "translate(-50%, -50%)";
  }

  private move(e: PointerEvent) {
    if (e.pointerId !== this.pointerId) return;
    // 원(중심)은 처음 누른 자리에 고정. 손가락이 멀리 가도 손잡이만 테두리에 붙어 있음
    const dx = e.clientX - this.origin.x;
    const dy = e.clientY - this.origin.y;
    const l = Math.hypot(dx, dy);
    const k = l > STICK_RADIUS ? STICK_RADIUS / l : 1;
    this.knob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
    // 작은 흔들림은 무시하고, 조금만 끌어도 금방 최고 속도
    const mag = l < DEAD_ZONE ? 0 : Math.min(1, (l - DEAD_ZONE) / (STICK_RADIUS - DEAD_ZONE - 8));
    // 위/아래/좌/우 근처면 딱 맞춤 (똑바로 달리기 쉽게)
    let ang = Math.atan2(dy, dx);
    const axis = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(ang - axis) < AXIS_SNAP) ang = axis;
    // 화면 오른쪽 = +x, 화면 아래쪽 = +z (카메라가 +z 쪽에서 내려다봄)
    this.vec = l > 0 ? { x: Math.cos(ang) * mag, z: Math.sin(ang) * mag } : { x: 0, z: 0 };
  }

  private up(e: PointerEvent) {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.restBase();
    this.vec = { x: 0, z: 0 };
    this.flush(true);
  }

  private key(e: KeyboardEvent, down: boolean) {
    if ((e.target as HTMLElement)?.tagName === "INPUT") return;
    const k = e.code;
    // 채팅 등 글자 입력 중이면 조작으로 받지 않음 (떼는 건 받아서 눌림 상태가 남지 않게)
    const typing = (e.target as HTMLElement | null)?.closest?.("input, textarea");
    if (typing && down) return;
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
