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

let current: Room | null = null;
let me = "";
let unread = 0;
let open = !matchMedia("(pointer: coarse)").matches; // PC는 펼친 채로, 폰은 접어서 시작

function paintToggle() {
  box.classList.toggle("open", open);
  toggle.textContent = open ? "💬 채팅 접기" : unread ? `💬 채팅 (${unread})` : "💬 채팅";
}
paintToggle();

toggle.addEventListener("click", () => {
  open = !open;
  if (open) unread = 0;
  paintToggle();
  if (open) list.scrollTop = list.scrollHeight;
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || !current) return;
  current.send("chat", { text });
  input.value = "";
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
    unread++;
    paintToggle();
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
