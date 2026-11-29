// 채팅창: #app 밖에 고정된 요소라서 화면이 다시 그려져도 입력 중인 글이 지워지지 않음.
import type { Room } from "colyseus.js";

interface Line {
  from: string;
  text: string;
  at: number;
  system?: boolean;
}

const box = document.getElementById("chat")!;
const list = document.getElementById("chat-lines")!;
const form = document.getElementById("chat-form") as HTMLFormElement;
const input = document.getElementById("chat-input") as HTMLInputElement;
const toggle = document.getElementById("chat-toggle")!;
const toast = document.getElementById("chat-toast")!;

let current: Room | null = null;
let me = "";
let unread = 0;
let open = !matchMedia("(pointer: coarse)").matches; // PC는 펼친 채로, 폰은 접어서 시작
/** 게임 중: 작은 말풍선 버튼으로 접어 두고, 새 메시지는 잠깐 떴다 사라짐 */
let inGame = false;
/** 게임 밖에서 쓰던 펼침 상태 (게임 끝나면 되돌림) */
let openOutside = open;

function paintToggle() {
  box.classList.toggle("open", open);
  box.classList.toggle("ingame", inGame);
  if (inGame) toggle.innerHTML = open ? "✕" : `💬${unread ? `<span class="badge">${Math.min(unread, 9)}</span>` : ""}`;
  else toggle.textContent = open ? "💬 채팅 접기" : unread ? `💬 채팅 (${unread})` : "💬 채팅";
}

function setOpen(v: boolean, focus = false) {
  open = v;
  if (open) {
    unread = 0;
    toast.innerHTML = "";
  }
  paintToggle();
  if (open) list.scrollTop = list.scrollHeight;
  if (open && focus) input.focus();
  if (!open && document.activeElement === input) input.blur();
}

/** 게임 중이면 채팅을 작은 버튼으로 */
export function setChatInGame(v: boolean) {
  if (v === inGame) return;
  if (v) {
    openOutside = open;
    open = false;
  } else {
    open = openOutside;
    toast.innerHTML = "";
  }
  inGame = v;
  if (document.activeElement === input) input.blur();
  paintToggle();
}

// PC: 게임 중 Enter = 채팅 열고 입력, Esc = 닫기
window.addEventListener("keydown", (e) => {
  if (box.hidden || !inGame) return;
  if (e.key === "Enter" && document.activeElement !== input) {
    e.preventDefault();
    setOpen(true, true);
  } else if (e.key === "Escape" && open) setOpen(false);
});

function showToast(line: Line) {
  const li = document.createElement("li");
  li.innerHTML = `<b>${esc(line.from)}</b> ${esc(line.text)}`;
  toast.appendChild(li);
  while (toast.children.length > 3) toast.firstChild?.remove();
  setTimeout(() => li.remove(), 4500);
}
paintToggle();

toggle.addEventListener("click", () => setOpen(!open, inGame));

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || !current) return;
  current.send("chat", { text });
  input.value = "";
  // 게임 중에는 보내고 나면 바로 접어서 조작으로 돌아가기
  if (inGame) setOpen(false);
});

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function add(line: Line, quiet = false) {
  const li = document.createElement("li");
  if (line.system) {
    li.className = "sys";
    li.textContent = line.text;
  } else {
    li.className = line.from === me ? "mine" : "";
    li.innerHTML = `<b>${esc(line.from)}</b> ${esc(line.text)}`;
  }
  list.appendChild(li);
  while (list.children.length > 60) list.firstChild?.remove();
  list.scrollTop = list.scrollHeight;
  if (!open && !quiet && !line.system) {
    // 내가 보낸 건 안 읽은 수에 안 셈 (게임 중엔 보냈다는 확인으로 잠깐 띄움)
    if (line.from !== me) unread++;
    paintToggle();
    if (inGame) showToast(line);
  }
}

/** 채팅을 이 방(로비 또는 대기실)에 연결. room이 null이면 끊음 */
export function bindChat(room: Room | null, myName: string) {
  me = myName;
  if (room === current) return;
  current = room;
  list.innerHTML = "";
  unread = 0;
  paintToggle();
  if (!room) return;
  room.onMessage("chatHistory", (lines: Line[]) => {
    if (current !== room) return;
    list.innerHTML = "";
    for (const l of lines) add(l, true);
  });
  room.onMessage("chat", (line: Line) => {
    if (current === room) add(line);
  });
}

/** 채팅창 보이기/숨기기 (게임 중에는 숨김) */
export function showChat(show: boolean) {
  box.hidden = !show;
  if (!show && document.activeElement === input) input.blur();
}
