// 기억력 O/X 그림 (SVG 문자열). 같은 시드면 서버가 낸 문제와 똑같은 그림이 나옴.
import { APPLE_COLORS, CAT_COLORS, MEMORY_COLORS, makeMemoryScene, type MemoryScene } from "@party/shared";

const C = (i: number) => MEMORY_COLORS[i]?.hex ?? "#999";

const SKY = {
  day: ["#5fb8ff", "#c9ecff"],
  sunset: ["#5a3f9e", "#ff8a5c"],
  night: ["#0a1233", "#2a3a7a"],
} as const;

function bird(b: MemoryScene["birds"][number]) {
  const s = 7 * b.s;
  return `<g transform="translate(${b.x} ${b.y}) scale(${b.s})">
    <ellipse cx="0" cy="0" rx="7" ry="4.5" fill="${C(b.c)}" stroke="#1b1f3b" stroke-width="0.8"/>
    <path d="M-2 -1 Q-8 -${s} -13 -3 Q-7 -2 -2 1Z" fill="${C(b.c)}" stroke="#1b1f3b" stroke-width="0.8"/>
    <path d="M2 -1 Q7 -${s * 0.9} 11 -4 Q6 -2 2 1Z" fill="${C(b.c)}" stroke="#1b1f3b" stroke-width="0.8"/>
    <circle cx="5" cy="-1" r="1" fill="#111"/><path d="M7 0 L10 1 L7 2Z" fill="#ffa21f"/>
  </g>`;
}

function cloud(c: MemoryScene["clouds"][number], night: boolean) {
  const f = night ? "#5b6796" : "#fff";
  return `<g transform="translate(${c.x} ${c.y}) scale(${c.s})" opacity="0.92">
    <ellipse cx="0" cy="0" rx="20" ry="9" fill="${f}"/><ellipse cx="-10" cy="-5" rx="11" ry="9" fill="${f}"/>
    <ellipse cx="8" cy="-7" rx="13" ry="10" fill="${f}"/></g>`;
}

function house(h: MemoryScene["houses"][number]) {
  const walls = ["#f6e7c8", "#cfe3f5", "#f3d1d1"];
  const top = 150;
  const bodyH = 62;
  const win = h.windows
    .map((lit, i) => {
      const cols = h.windows.length === 4 ? 2 : 1;
      const row = Math.floor(i / 2);
      const col = h.windows.length === 4 ? i % 2 : i;
      const ww = 12;
      const x = h.windows.length === 4 ? h.x + 10 + col * (h.w - 32) : h.x + 6 + col * (h.w - 24);
      const y = top + 8 + row * 20 * (cols === 2 ? 1 : 0);
      return `<rect x="${x}" y="${y}" width="${ww}" height="12" rx="1.5" fill="${lit ? "#ffe066" : "#36405f"}" stroke="#1b1f3b" stroke-width="1"/>
        <line x1="${x + ww / 2}" y1="${y}" x2="${x + ww / 2}" y2="${y + 12}" stroke="#1b1f3b" stroke-width="0.7"/>`;
    })
    .join("");
  const dw = 14;
  const dx = h.x + h.w / 2 - dw / 2;
  return `<g>
    <rect x="${h.x}" y="${top}" width="${h.w}" height="${bodyH}" fill="${walls[h.wall]}" stroke="#1b1f3b" stroke-width="1.4"/>
    <path d="M${h.x - 6} ${top} L${h.x + h.w / 2} ${top - 32} L${h.x + h.w + 6} ${top}Z" fill="${C(h.roof)}" stroke="#1b1f3b" stroke-width="1.4"/>
    <rect x="${h.x + h.w - 16}" y="${top - 26}" width="8" height="14" fill="#8a5a44" stroke="#1b1f3b"/>
    ${win}
    <rect x="${dx}" y="${top + bodyH - 24}" width="${dw}" height="24" rx="2" fill="${C(h.door)}" stroke="#1b1f3b" stroke-width="1.2"/>
    <rect x="${dx - 1}" y="${top + bodyH - 34}" width="${dw + 2}" height="8" rx="1" fill="#fff" stroke="#1b1f3b" stroke-width="0.8"/>
    <text x="${dx + dw / 2}" y="${top + bodyH - 27.8}" font-size="6.5" font-weight="700" text-anchor="middle" fill="#1b1f3b">${h.num}</text>
  </g>`;
}

function tower(t: MemoryScene["tower"]) {
  const cx = 215;
  const cy = 112;
  const ang = ((t.hour % 12) / 12) * Math.PI * 2;
  const hx = cx + Math.sin(ang) * 6.5;
  const hy = cy - Math.cos(ang) * 6.5;
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<line x1="${cx + Math.sin(a) * 9}" y1="${cy - Math.cos(a) * 9}" x2="${cx + Math.sin(a) * 10.5}" y2="${cy - Math.cos(a) * 10.5}" stroke="#1b1f3b" stroke-width="${i % 3 ? 0.6 : 1.3}"/>`;
  }).join("");
  return `<g>
    <rect x="199" y="98" width="32" height="114" fill="#d9c7a7" stroke="#1b1f3b" stroke-width="1.4"/>
    <path d="M195 98 L215 66 L235 98Z" fill="#7b4f3a" stroke="#1b1f3b" stroke-width="1.4"/>
    <line x1="215" y1="66" x2="215" y2="44" stroke="#1b1f3b" stroke-width="1.5"/>
    <path d="M215 44 L232 49 L215 55Z" fill="${C(t.flag)}" stroke="#1b1f3b" stroke-width="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="12" fill="#fff" stroke="#1b1f3b" stroke-width="1.5"/>${ticks}
    <line x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}" stroke="#1b1f3b" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 10}" stroke="#c0392b" stroke-width="1.2" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="1.4" fill="#1b1f3b"/>
    <rect x="207" y="140" width="16" height="22" rx="8" fill="#36405f" stroke="#1b1f3b"/>
    <rect x="208" y="186" width="14" height="26" rx="2" fill="#7b4f3a" stroke="#1b1f3b"/>
  </g>`;
}

function tree(t: MemoryScene["tree"]) {
  const apples = t.apples
    .map((a) => `<circle cx="${a.x}" cy="${a.y}" r="4" fill="${APPLE_COLORS[t.apple].hex}" stroke="#1b1f3b" stroke-width="0.8"/><path d="M${a.x} ${a.y - 4} l1 -2.5" stroke="#5a3b1e" stroke-width="1"/>`)
    .join("");
  return `<g>
    <rect x="294" y="160" width="13" height="54" fill="#8a5a33" stroke="#1b1f3b" stroke-width="1.2"/>
    <circle cx="300" cy="148" r="34" fill="#2e9b4e" stroke="#1b1f3b" stroke-width="1.4"/>
    <circle cx="280" cy="160" r="18" fill="#37ad59" stroke="#1b1f3b" stroke-width="1.2"/>
    <circle cx="322" cy="158" r="18" fill="#37ad59" stroke="#1b1f3b" stroke-width="1.2"/>
    ${apples}
  </g>`;
}

function cat(c: MemoryScene["cats"][number]) {
  const f = CAT_COLORS[c.c].hex;
  return `<g transform="translate(${c.x} ${c.y}) scale(${c.flip ? -1 : 1} 1)">
    <path d="M7 4 Q16 -2 12 -12" stroke="${f}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M7 4 Q16 -2 12 -12" stroke="#1b1f3b" stroke-width="0.6" fill="none"/>
    <ellipse cx="0" cy="0" rx="8" ry="7" fill="${f}" stroke="#1b1f3b" stroke-width="1"/>
    <circle cx="-3" cy="-9" r="5.5" fill="${f}" stroke="#1b1f3b" stroke-width="1"/>
    <path d="M-8 -11 L-7 -17 L-4 -13Z M2 -11 L1 -17 L-2 -13Z" fill="${f}" stroke="#1b1f3b" stroke-width="0.8"/>
    <circle cx="-5" cy="-9.5" r="0.9" fill="${c.c === 0 ? "#ffe066" : "#111"}"/><circle cx="-1" cy="-9.5" r="0.9" fill="${c.c === 0 ? "#ffe066" : "#111"}"/>
  </g>`;
}

function fish(f: MemoryScene["pond"]["fish"][number]) {
  return `<g transform="translate(${f.x} ${f.y}) scale(${f.flip ? -1 : 1} 1)">
    <ellipse cx="0" cy="0" rx="6" ry="3.2" fill="#ff7b2e" stroke="#1b1f3b" stroke-width="0.7"/>
    <path d="M-5 0 L-10 -3.5 L-10 3.5Z" fill="#ff7b2e" stroke="#1b1f3b" stroke-width="0.7"/><circle cx="3" cy="-0.8" r="0.8" fill="#111"/></g>`;
}

function car(c: MemoryScene["car"]) {
  return `<g transform="translate(${c.x} 236) scale(${c.flip ? -1 : 1} 1)">
    <path d="M-26 0 L-24 -10 L-12 -12 L-6 -22 L12 -22 L20 -12 L27 -10 L28 0Z" fill="${C(c.c)}" stroke="#1b1f3b" stroke-width="1.3"/>
    <path d="M-4 -20 L4 -20 L4 -13 L-9 -13Z M7 -20 L11 -20 L17 -13 L7 -13Z" fill="#bfe6ff" stroke="#1b1f3b" stroke-width="0.8"/>
    <circle cx="-14" cy="0" r="6" fill="#26262e"/><circle cx="-14" cy="0" r="2.5" fill="#ccc"/>
    <circle cx="16" cy="0" r="6" fill="#26262e"/><circle cx="16" cy="0" r="2.5" fill="#ccc"/>
    <circle cx="26" cy="-7" r="2" fill="#ffe066"/></g>`;
}

function flower(f: MemoryScene["flowers"][number]) {
  const petals = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2;
    return `<circle cx="${f.x + Math.cos(a) * 3.6}" cy="${f.y - 12 + Math.sin(a) * 3.6}" r="3" fill="${C(f.c)}" stroke="#1b1f3b" stroke-width="0.5"/>`;
  }).join("");
  return `<g><line x1="${f.x}" y1="${f.y}" x2="${f.x}" y2="${f.y - 11}" stroke="#2a8a3e" stroke-width="1.5"/>${petals}<circle cx="${f.x}" cy="${f.y - 12}" r="2.2" fill="#ffe066"/></g>`;
}

function balloon(b: MemoryScene["balloons"][number]) {
  return `<g><path d="M${b.x} ${b.y + 11} q-3 15 2 30" stroke="#555" stroke-width="0.7" fill="none"/>
    <ellipse cx="${b.x}" cy="${b.y}" rx="8" ry="10.5" fill="${C(b.c)}" stroke="#1b1f3b" stroke-width="1"/>
    <ellipse cx="${b.x - 3}" cy="${b.y - 4}" rx="2" ry="3" fill="#fff" opacity="0.6"/></g>`;
}

function person(color: number) {
  // 우산 든 사람 (오른쪽 아래)
  return `<g transform="translate(372 248)">
    <line x1="0" y1="-22" x2="0" y2="-6" stroke="#1b1f3b" stroke-width="1.2"/>
    <path d="M-18 -22 Q0 -42 18 -22Z" fill="${C(color)}" stroke="#1b1f3b" stroke-width="1.2"/>
    <circle cx="-4" cy="-12" r="4.5" fill="#ffd9b3" stroke="#1b1f3b"/>
    <rect x="-9" y="-8" width="10" height="16" rx="3" fill="#4a5a8a" stroke="#1b1f3b"/>
    <line x1="-6" y1="8" x2="-6" y2="16" stroke="#1b1f3b" stroke-width="2"/><line x1="-2" y1="8" x2="-2" y2="16" stroke="#1b1f3b" stroke-width="2"/>
  </g>`;
}

function dog() {
  return `<g transform="translate(140 262)">
    <ellipse cx="0" cy="0" rx="11" ry="6" fill="#c78a4a" stroke="#1b1f3b"/>
    <circle cx="11" cy="-6" r="5.5" fill="#c78a4a" stroke="#1b1f3b"/><ellipse cx="9" cy="-8" rx="2" ry="4" fill="#7a4a22"/>
    <circle cx="13" cy="-7" r="0.9" fill="#111"/><circle cx="16.3" cy="-5" r="1.2" fill="#111"/>
    <path d="M-10 -2 q-6 -6 -4 -10" stroke="#c78a4a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <line x1="-6" y1="5" x2="-6" y2="11" stroke="#1b1f3b" stroke-width="2"/><line x1="6" y1="5" x2="6" y2="11" stroke="#1b1f3b" stroke-width="2"/></g>`;
}

function kite(k: NonNullable<MemoryScene["kite"]>) {
  return `<g><path d="M${k.x} ${k.y - 14} L${k.x + 10} ${k.y} L${k.x} ${k.y + 16} L${k.x - 10} ${k.y}Z" fill="${C(k.c)}" stroke="#1b1f3b" stroke-width="1"/>
    <line x1="${k.x}" y1="${k.y - 14}" x2="${k.x}" y2="${k.y + 16}" stroke="#1b1f3b" stroke-width="0.6"/>
    <line x1="${k.x - 10}" y1="${k.y}" x2="${k.x + 10}" y2="${k.y}" stroke="#1b1f3b" stroke-width="0.6"/>
    <path d="M${k.x} ${k.y + 16} q6 10 -2 18 q-6 8 2 16" stroke="#1b1f3b" stroke-width="0.7" fill="none"/>
    <path d="M${k.x} ${k.y + 16} Q${k.x + 40} ${k.y + 90} 372 210" stroke="#666" stroke-width="0.5" fill="none" stroke-dasharray="2 2"/></g>`;
}

export function memoryArt(seed: number): string {
  const s = makeMemoryScene(seed);
  const [skyA, skyB] = SKY[s.time];
  const night = s.time === "night";
  const sunMoon =
    s.time === "day"
      ? `<circle cx="40" cy="38" r="18" fill="#ffd84a"/><circle cx="40" cy="38" r="25" fill="#ffd84a" opacity="0.3"/>`
      : s.time === "sunset"
        ? `<circle cx="360" cy="150" r="26" fill="#ff6a3c"/><circle cx="360" cy="150" r="34" fill="#ffb35c" opacity="0.35"/>`
        : `<circle cx="352" cy="36" r="15" fill="#f4f0c8"/><circle cx="358" cy="31" r="13" fill="${skyA}"/>`;
  const stars = s.stars.map((t) => `<circle cx="${t.x}" cy="${t.y}" r="${t.r}" fill="#fff"/>`).join("");
  const grass = night ? ["#1f5a3a", "#2a6e45"] : s.time === "sunset" ? ["#5f9a3e", "#7bb34a"] : ["#6fcf4a", "#8fe060"];
  return `<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" class="memory-art">
  <defs><linearGradient id="msky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyA}"/><stop offset="1" stop-color="${skyB}"/></linearGradient></defs>
  <rect width="400" height="300" fill="url(#msky)"/>
  ${stars}${sunMoon}
  ${s.clouds.map((c) => cloud(c, night)).join("")}
  <path d="M0 170 Q90 120 190 168 T400 160 V300 H0Z" fill="${grass[0]}"/>
  <path d="M0 200 Q120 175 250 200 T400 195 V300 H0Z" fill="${grass[1]}"/>
  ${tower(s.tower)}
  ${s.houses.map(house).join("")}
  ${tree(s.tree)}
  ${s.kite ? kite(s.kite) : ""}
  ${s.balloons.map(balloon).join("")}
  ${s.birds.map(bird).join("")}
  <rect x="0" y="222" width="400" height="20" fill="#5d6175"/>
  <line x1="0" y1="232" x2="400" y2="232" stroke="#f4f4f4" stroke-width="1.4" stroke-dasharray="10 8"/>
  ${s.cats.map(cat).join("")}
  ${car(s.car)}
  <ellipse cx="75" cy="266" rx="62" ry="17" fill="#3d8fe0" stroke="#1b1f3b" stroke-width="1.2"/>
  <ellipse cx="65" cy="262" rx="40" ry="8" fill="#6fb2f2" opacity="0.6"/>
  ${s.pond.fish.map(fish).join("")}
  ${s.dog ? dog() : ""}
  ${s.flowers.map(flower).join("")}
  ${s.umbrella >= 0 ? person(s.umbrella) : ""}
  </svg>`;
}
