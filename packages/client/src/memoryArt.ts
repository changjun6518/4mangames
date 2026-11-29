// 기억력 O/X 그림 (SVG 문자열). 같은 시드면 서버가 낸 문제와 똑같은 그림이 나옴.
// 배경 13종 + 물건 50여 종을 테마별로 섞어서 그림. 물건은 (0,0) 가운데, 대략 24px 크기로 그림.
import { MEMORY_COLORS, makeMemoryScene, type Kind, type MemoryObj, type TimeOfDay } from "@party/shared";

const C = (i: number) => MEMORY_COLORS[i]?.hex ?? "#999";
const L = 'stroke="#1b1f3b" stroke-width="1"';
const eye = (x: number, y: number, r = 1.1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#111"/>`;

const SPRITES: Record<Kind, (o: MemoryObj) => string> = {
  bird: (o) => `<ellipse rx="8" ry="5" fill="${C(o.c)}" ${L}/><path d="M-2 -1 Q-8 -10 -14 -4 Q-7 -2 -2 1Z" fill="${C(o.c)}" ${L}/>
    <path d="M2 -1 Q7 -9 12 -5 Q6 -2 2 1Z" fill="${C(o.c)}" ${L}/>${eye(5, -1)}<path d="M7.5 0 L11 1 L7.5 2.2Z" fill="#ffa21f"/>`,
  balloon: (o) => `<path d="M0 12 q-3 10 2 18" stroke="#555" stroke-width="0.7" fill="none"/><ellipse rx="8" ry="10.5" fill="${C(o.c)}" ${L}/>
    <ellipse cx="-3" cy="-4" rx="2" ry="3" fill="#fff" opacity="0.6"/><path d="M-1.5 10.5 L1.5 10.5 L0 12.5Z" fill="${C(o.c)}"/>`,
  kite: (o) => `<path d="M0 -14 L10 0 L0 16 L-10 0Z" fill="${C(o.c)}" ${L}/><path d="M0 -14 V16 M-10 0 H10" stroke="#1b1f3b" stroke-width="0.6"/>
    <path d="M0 16 q6 8 -2 15 q-6 7 2 13" stroke="#1b1f3b" stroke-width="0.7" fill="none"/>`,
  cloud: () => `<g opacity="0.95"><ellipse cx="0" cy="2" rx="17" ry="7" fill="#fff"/><ellipse cx="-8" cy="-3" rx="9" ry="8" fill="#fff"/><ellipse cx="6" cy="-5" rx="10" ry="9" fill="#fff"/></g>`,
  star: (o) => `<path d="M0 -9 L2.6 -3 L9 -2.8 L4 1.4 L5.6 8 L0 4.4 L-5.6 8 L-4 1.4 L-9 -2.8 L-2.6 -3Z" fill="${C(o.c)}" stroke="#1b1f3b" stroke-width="0.6"/>`,
  apple: (o) => `<circle r="7" fill="${C(o.c)}" ${L}/><path d="M0 -7 q1 -4 3 -5" stroke="#5a3b1e" stroke-width="1.4" fill="none"/><ellipse cx="4" cy="-9" rx="3" ry="1.6" fill="#2ea043"/><ellipse cx="-2.5" cy="-2.5" rx="1.5" ry="2.2" fill="#fff" opacity="0.5"/>`,
  cat: (o) => {
    const f = C(o.c);
    const e = o.c === 8 ? "#ffe066" : "#111";
    return `<path d="M7 4 Q16 -2 12 -12" stroke="${f}" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse rx="8" ry="7" fill="${f}" ${L}/>
      <circle cx="-3" cy="-9" r="5.5" fill="${f}" ${L}/><path d="M-8 -11 L-7 -17 L-4 -13Z M2 -11 L1 -17 L-2 -13Z" fill="${f}" ${L}/>
      <circle cx="-5" cy="-9.5" r="0.9" fill="${e}"/><circle cx="-1" cy="-9.5" r="0.9" fill="${e}"/>`;
  },
  dog: () => `<ellipse rx="11" ry="6" fill="#c78a4a" ${L}/><circle cx="11" cy="-6" r="5.5" fill="#c78a4a" ${L}/><ellipse cx="9" cy="-8" rx="2" ry="4" fill="#7a4a22"/>
    ${eye(13, -7, 0.9)}<circle cx="16.3" cy="-5" r="1.2" fill="#111"/><path d="M-10 -2 q-6 -6 -4 -10" stroke="#c78a4a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M-6 5 v6 M6 5 v6" stroke="#1b1f3b" stroke-width="2"/>`,
  car: (o) => `<path d="M-16 4 L-15 -3 L-8 -5 L-4 -12 L7 -12 L12 -5 L17 -3 L17 4Z" fill="${C(o.c)}" ${L}/>
    <path d="M-2 -10.5 L3 -10.5 L3 -6 L-6 -6Z M5 -10.5 L7 -10.5 L10.5 -6 L5 -6Z" fill="#bfe6ff" stroke="#1b1f3b" stroke-width="0.6"/>
    <circle cx="-9" cy="4" r="4" fill="#26262e"/><circle cx="-9" cy="4" r="1.6" fill="#ccc"/><circle cx="10" cy="4" r="4" fill="#26262e"/><circle cx="10" cy="4" r="1.6" fill="#ccc"/>
    <circle cx="16" cy="-1" r="1.3" fill="#ffe066"/>`,
  bus: (o) => `<rect x="-20" y="-14" width="40" height="18" rx="3" fill="${C(o.c)}" ${L}/>
    ${[-16, -8, 0, 8].map((x) => `<rect x="${x}" y="-11" width="6" height="6" rx="1" fill="#bfe6ff" stroke="#1b1f3b" stroke-width="0.5"/>`).join("")}
    <rect x="14" y="-11" width="4" height="12" fill="#bfe6ff" stroke="#1b1f3b" stroke-width="0.5"/>
    <circle cx="-11" cy="5" r="4" fill="#26262e"/><circle cx="11" cy="5" r="4" fill="#26262e"/>`,
  house: (o) => `<rect x="-12" y="-6" width="24" height="20" fill="#f6e7c8" ${L}/><path d="M-15 -6 L0 -19 L15 -6Z" fill="${C(o.c)}" ${L}/>
    <rect x="-8" y="-2" width="6" height="6" fill="#ffe066" stroke="#1b1f3b" stroke-width="0.6"/><rect x="3" y="4" width="6" height="10" fill="#8a5a44" stroke="#1b1f3b" stroke-width="0.6"/>`,
  tree: () => `<rect x="-2.5" y="2" width="5" height="14" fill="#8a5a33" ${L}/><circle cy="-6" r="12" fill="#2e9b4e" ${L}/>
    <circle cx="-5" cy="-8" r="2" fill="#e8273a"/><circle cx="5" cy="-3" r="2" fill="#e8273a"/><circle cx="2" cy="-12" r="2" fill="#e8273a"/>`,
  pine: () => `<rect x="-2" y="8" width="4" height="7" fill="#7a4a22"/><path d="M0 -16 L-9 -2 L-5 -2 L-12 9 L12 9 L5 -2 L9 -2Z" fill="#1f8a4c" ${L}/>`,
  flower: (o) => `<path d="M0 12 V0" stroke="#2a8a3e" stroke-width="1.5"/><ellipse cx="3" cy="7" rx="3" ry="1.4" fill="#2a8a3e"/>
    ${[0, 1, 2, 3, 4].map((i) => `<circle cx="${(Math.cos((i / 5) * 6.283) * 3.6).toFixed(1)}" cy="${(-2 + Math.sin((i / 5) * 6.283) * 3.6).toFixed(1)}" r="3" fill="${C(o.c)}" stroke="#1b1f3b" stroke-width="0.5"/>`).join("")}
    <circle cy="-2" r="2.2" fill="#ffe066"/>`,
  fish: (o) => `<ellipse rx="8" ry="4.5" fill="${C(o.c)}" ${L}/><path d="M-7 0 L-13 -5 L-13 5Z" fill="${C(o.c)}" ${L}/>${eye(4, -1)}<path d="M-1 -4 q2 3 0 8" stroke="#1b1f3b" stroke-width="0.5" fill="none"/>`,
  crab: () => `<ellipse rx="10" ry="6" fill="#e8442e" ${L}/><path d="M-10 -2 q-6 -6 -3 -10 M10 -2 q6 -6 3 -10" stroke="#e8442e" stroke-width="2.5" fill="none"/>
    <circle cx="-13" cy="-12" r="3" fill="#e8442e" ${L}/><circle cx="13" cy="-12" r="3" fill="#e8442e" ${L}/>
    <path d="M-6 5 l-4 4 M-2 6 l-1 4 M2 6 l1 4 M6 5 l4 4" stroke="#1b1f3b" stroke-width="1"/>${eye(-3, -6)}${eye(3, -6)}`,
  shell: (o) => `<path d="M-9 4 Q-10 -9 0 -9 Q10 -9 9 4Z" fill="${C(o.c)}" ${L}/><path d="M0 4 V-8 M-4 4 L-6 -6 M4 4 L6 -6" stroke="#1b1f3b" stroke-width="0.6"/><rect x="-4" y="4" width="8" height="3" rx="1" fill="${C(o.c)}" ${L}/>`,
  starfish: (o) => `<path d="M0 -10 L3 -3 L10 -3 L4.5 2 L6.5 9.5 L0 5 L-6.5 9.5 L-4.5 2 L-10 -3 L-3 -3Z" fill="${C(o.c)}" ${L} stroke-linejoin="round"/><circle cx="0" cy="0" r="1" fill="#fff"/>`,
  boat: (o) => `<path d="M-16 0 L16 0 L11 8 L-11 8Z" fill="${C(o.c)}" ${L}/><path d="M0 0 V-20" stroke="#5a3b1e" stroke-width="1.5"/><path d="M1 -19 L13 -3 L1 -3Z" fill="#fff" ${L}/>`,
  parasol: (o) => `<path d="M0 -12 V14" stroke="#5a3b1e" stroke-width="1.4"/><path d="M-16 -4 Q0 -22 16 -4Z" fill="${C(o.c)}" ${L}/>
    <path d="M-8 -4 Q0 -20 0 -14 M8 -4 Q0 -20 0 -14" stroke="#fff" stroke-width="1.6" fill="none"/>`,
  jelly: (o) => `<path d="M-9 0 Q-9 -12 0 -12 Q9 -12 9 0Z" fill="${C(o.c)}" opacity="0.85" ${L}/>
    <path d="M-6 0 q-2 6 1 12 M-2 0 q2 6 -1 12 M2 0 q-2 6 1 12 M6 0 q2 6 -1 12" stroke="${C(o.c)}" stroke-width="1.4" fill="none"/>${eye(-3, -5)}${eye(3, -5)}`,
  octopus: (o) => `<circle cy="-5" r="9" fill="${C(o.c)}" ${L}/>
    ${[-8, -4, 0, 4, 8].map((x) => `<path d="M${x * 0.8} 2 q${x * 0.6} 6 ${x * 1.2} 9" stroke="${C(o.c)}" stroke-width="3" fill="none" stroke-linecap="round"/>`).join("")}
    <circle cx="-3" cy="-5" r="2" fill="#fff"/><circle cx="3" cy="-5" r="2" fill="#fff"/>${eye(-3, -5, 0.9)}${eye(3, -5, 0.9)}`,
  rocket: (o) => `<path d="M0 -18 Q8 -8 6 8 L-6 8 Q-8 -8 0 -18Z" fill="#eef" ${L}/><circle cy="-5" r="3" fill="#5fb8ff" ${L}/>
    <path d="M-6 2 L-11 11 L-5 8Z M6 2 L11 11 L5 8Z" fill="${C(o.c)}" ${L}/><path d="M-4 9 L0 18 L4 9Z" fill="#ffa21f"/>`,
  planet: (o) => `<circle r="10" fill="${C(o.c)}" ${L}/><ellipse rx="17" ry="4" fill="none" stroke="#f3e6b0" stroke-width="2" transform="rotate(-18)"/>
    <circle cx="-3" cy="-3" r="2" fill="#000" opacity="0.15"/><circle cx="4" cy="3" r="3" fill="#000" opacity="0.12"/>`,
  ufo: (o) => `<ellipse cy="-5" rx="7" ry="6" fill="#aee8ff" opacity="0.9" ${L}/><ellipse rx="17" ry="5" fill="${C(o.c)}" ${L}/>
    <circle cx="-8" cy="0" r="1.4" fill="#ffe066"/><circle cx="0" cy="1.4" r="1.4" fill="#ffe066"/><circle cx="8" cy="0" r="1.4" fill="#ffe066"/>`,
  snowman: () => `<circle cy="6" r="9" fill="#fff" ${L}/><circle cy="-8" r="6.5" fill="#fff" ${L}/>${eye(-2, -9, 0.8)}${eye(2, -9, 0.8)}
    <path d="M0 -7.5 L5 -6.5 L0 -6Z" fill="#ff8a1f"/><rect x="-5" y="-17" width="10" height="4" fill="#26262e"/><rect x="-7" y="-14" width="14" height="1.6" fill="#26262e"/>
    <path d="M-5 -2 H5" stroke="#e8273a" stroke-width="2"/>`,
  gift: (o) => `<rect x="-9" y="-7" width="18" height="15" fill="${C(o.c)}" ${L}/><rect x="-1.5" y="-7" width="3" height="15" fill="#ffe066"/>
    <path d="M0 -7 q-7 -7 -6 -1Z M0 -7 q7 -7 6 -1Z" fill="#ffe066" stroke="#1b1f3b" stroke-width="0.6"/>`,
  mushroom: (o) => `<rect x="-3" y="-1" width="6" height="10" rx="2" fill="#f7ecd8" ${L}/><path d="M-11 0 Q-11 -11 0 -11 Q11 -11 11 0Z" fill="${C(o.c)}" ${L}/>
    <circle cx="-5" cy="-5" r="1.8" fill="#fff"/><circle cx="3" cy="-7" r="1.6" fill="#fff"/><circle cx="6" cy="-3" r="1.2" fill="#fff"/>`,
  butterfly: (o) => `<path d="M0 -2 Q-12 -14 -11 -2 Q-12 8 0 2 Q12 8 11 -2 Q12 -14 0 -2Z" fill="${C(o.c)}" ${L}/><path d="M0 -7 V7" stroke="#1b1f3b" stroke-width="1.8"/>
    <path d="M0 -7 q-2 -4 -4 -5 M0 -7 q2 -4 4 -5" stroke="#1b1f3b" stroke-width="0.6" fill="none"/>`,
  rabbit: () => `<ellipse cy="4" rx="8" ry="7" fill="#fff" ${L}/><circle cx="5" cy="-4" r="5" fill="#fff" ${L}/>
    <ellipse cx="3" cy="-13" rx="1.8" ry="5" fill="#fff" ${L}/><ellipse cx="7" cy="-13" rx="1.8" ry="5" fill="#fff" ${L}/>${eye(6.5, -4, 0.8)}<circle cx="-8" cy="4" r="2.2" fill="#fff" ${L}/>`,
  chicken: () => `<ellipse rx="8" ry="7" fill="#fff" ${L}/><circle cx="5" cy="-7" r="4.5" fill="#fff" ${L}/><path d="M3 -12 q2 -3 4 0" fill="#e8273a"/>
    <path d="M9 -7 L12 -6 L9 -5Z" fill="#ffa21f"/>${eye(6, -8, 0.8)}<path d="M-2 7 v5 M2 7 v5" stroke="#ffa21f" stroke-width="1.4"/>`,
  pig: () => `<ellipse rx="11" ry="8" fill="#ffb3c7" ${L}/><circle cx="10" cy="-3" r="6" fill="#ffb3c7" ${L}/><ellipse cx="14" cy="-2" rx="2.5" ry="2" fill="#ff8fab" ${L}/>
    ${eye(9, -5, 0.8)}<path d="M7 -8 L9 -12 L11 -8Z" fill="#ffb3c7" ${L}/><path d="M-6 7 v5 M5 7 v5" stroke="#1b1f3b" stroke-width="2"/><path d="M-11 -2 q-4 -2 -2 -5" stroke="#ff8fab" stroke-width="1.4" fill="none"/>`,
  book: (o) => `<rect x="-10" y="-7" width="20" height="14" rx="1" fill="${C(o.c)}" ${L}/><rect x="-10" y="4" width="20" height="3" fill="#fff" ${L}/><path d="M-6 -3 H6" stroke="#fff" stroke-width="1"/>`,
  pencil: (o) => `<g transform="rotate(-25)"><rect x="-12" y="-2.5" width="20" height="5" fill="${C(o.c)}" ${L}/><path d="M8 -2.5 L13 0 L8 2.5Z" fill="#f7d9a8" ${L}/><path d="M12 -0.6 L13 0 L12 0.6Z" fill="#111"/><rect x="-15" y="-2.5" width="3" height="5" fill="#ff9eb0" ${L}/></g>`,
  cupcake: (o) => `<path d="M-8 0 L8 0 L6 10 L-6 10Z" fill="#c78a4a" ${L}/><path d="M-9 1 Q-10 -10 0 -10 Q10 -10 9 1Z" fill="${C(o.c)}" ${L}/><circle cy="-12" r="2.4" fill="#e8273a"/>`,
  icecream: (o) => `<path d="M-6 0 L0 14 L6 0Z" fill="#e0b070" ${L}/><circle cy="-4" r="7" fill="${C(o.c)}" ${L}/><circle cx="-3" cy="-6" r="1.3" fill="#fff" opacity="0.7"/>`,
  donut: (o) => `<circle r="9" fill="#d9a066" ${L}/><circle r="8" fill="${C(o.c)}"/><circle r="3" fill="#f6efe3" ${L}/>
    <path d="M-5 -3 l1.5 -1 M3 -6 l1 1.5 M5 3 l-1.5 1 M-4 5 l1 -1" stroke="#fff" stroke-width="1.2"/>`,
  cup: (o) => `<path d="M-7 -7 L7 -7 L5 8 L-5 8Z" fill="${C(o.c)}" ${L}/><path d="M7 -4 q6 1 1 7" stroke="#1b1f3b" stroke-width="1.6" fill="none"/>
    <path d="M-2 -10 q2 -3 0 -6 M2 -10 q2 -3 0 -6" stroke="#aaa" stroke-width="0.8" fill="none"/>`,
  ghost: () => `<path d="M-9 10 L-9 -3 Q-9 -14 0 -14 Q9 -14 9 -3 L9 10 L6 7 L3 10 L0 7 L-3 10 L-6 7Z" fill="#f4f4ff" ${L}/>${eye(-3, -5, 1.4)}${eye(3, -5, 1.4)}<ellipse cy="1" rx="2" ry="2.5" fill="#111"/>`,
  pumpkin: () => `<ellipse rx="11" ry="9" fill="#ff8a1f" ${L}/><ellipse rx="4" ry="9" fill="none" stroke="#c45f00" stroke-width="1"/><path d="M0 -9 q1 -4 3 -5" stroke="#2a8a3e" stroke-width="2" fill="none"/>
    <path d="M-6 -3 L-3 -3 L-4.5 -6Z M6 -3 L3 -3 L4.5 -6Z M-5 3 L5 3 L3 5 L1 3.5 L-1 5 L-3 3.5Z" fill="#3a2000"/>`,
  bat: () => `<path d="M0 -2 Q-6 -9 -15 -5 Q-11 -2 -12 2 Q-7 0 -5 4 Q-2 1 0 4 Q2 1 5 4 Q7 0 12 2 Q11 -2 15 -5 Q6 -9 0 -2Z" fill="#2a2235" stroke="#000" stroke-width="0.6"/>
    <circle cx="-1.5" cy="-1" r="0.8" fill="#ffe066"/><circle cx="1.5" cy="-1" r="0.8" fill="#ffe066"/>`,
  candle: (o) => `<rect x="-3.5" y="-6" width="7" height="16" fill="${C(o.c)}" ${L}/><path d="M0 -6 v-2" stroke="#111"/><path d="M0 -16 Q4 -11 0 -8 Q-4 -11 0 -16Z" fill="#ffb020"/><circle cy="-10.5" r="1.4" fill="#fff6a0"/>`,
  cactus: () => `<rect x="-4" y="-14" width="8" height="28" rx="4" fill="#3aa35a" ${L}/><path d="M-4 0 h-5 v-8" stroke="#3aa35a" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M4 4 h5 v-10" stroke="#3aa35a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-1 -8 v2 M1 -2 v2 M-1 5 v2" stroke="#1b5e30" stroke-width="0.8"/>`,
  clock: (o) => {
    const a = ((o.n % 12) / 12) * Math.PI * 2;
    const ticks = Array.from({ length: 12 }, (_, i) => {
      const t = (i / 12) * Math.PI * 2;
      return `<line x1="${(Math.sin(t) * 8).toFixed(1)}" y1="${(-Math.cos(t) * 8).toFixed(1)}" x2="${(Math.sin(t) * 9.6).toFixed(1)}" y2="${(-Math.cos(t) * 9.6).toFixed(1)}" stroke="#1b1f3b" stroke-width="${i % 3 ? 0.6 : 1.3}"/>`;
    }).join("");
    const pole = o.y > 140 ? `<rect x="-3" y="10" width="6" height="${300 - o.y}" fill="#d9c7a7" ${L}/>` : "";
    return `${pole}<circle r="12" fill="#c98b4f" ${L}/><circle r="10.5" fill="#fff" ${L}/>${ticks}
      <line x2="${(Math.sin(a) * 6).toFixed(1)}" y2="${(-Math.cos(a) * 6).toFixed(1)}" stroke="#1b1f3b" stroke-width="2" stroke-linecap="round"/>
      <line y2="-9" stroke="#c0392b" stroke-width="1" stroke-linecap="round"/><circle r="1.2" fill="#1b1f3b"/>`;
  },
  sign: (o) => `<path d="M0 6 V16" stroke="#7a4a22" stroke-width="2.4"/><rect x="-11" y="-9" width="22" height="15" rx="2" fill="#fff6dc" stroke="#7a4a22" stroke-width="1.6"/>
    <text y="2.6" font-size="10" font-weight="800" text-anchor="middle" fill="#1b1f3b">${o.n}</text>`,
  frog: () => `<ellipse cy="2" rx="10" ry="7" fill="#4cc25a" ${L}/><circle cx="-5" cy="-5" r="3.5" fill="#4cc25a" ${L}/><circle cx="5" cy="-5" r="3.5" fill="#4cc25a" ${L}/>
    <circle cx="-5" cy="-5" r="1.8" fill="#fff"/><circle cx="5" cy="-5" r="1.8" fill="#fff"/>${eye(-5, -5, 0.9)}${eye(5, -5, 0.9)}<path d="M-4 3 q4 3 8 0" stroke="#1b1f3b" stroke-width="0.8" fill="none"/>`,
  duck: (o) => `<ellipse rx="10" ry="6" fill="${C(o.c)}" ${L}/><circle cx="7" cy="-7" r="5" fill="${C(o.c)}" ${L}/><path d="M11 -7 L16 -6 L11 -4.5Z" fill="#ffa21f" ${L}/>${eye(8, -8, 0.8)}
    <path d="M-10 -2 L-14 -5 L-11 1Z" fill="${C(o.c)}" ${L}/>`,
  lantern: (o) => `<path d="M0 -15 V-10" stroke="#1b1f3b"/><rect x="-6" y="-10" width="12" height="16" rx="5" fill="${C(o.c)}" ${L}/>
    <rect x="-4" y="-6" width="8" height="8" rx="3" fill="#fff6a0" opacity="0.8"/><circle r="15" fill="${C(o.c)}" opacity="0.15"/>`,
  umbrella: (o) => `<path d="M0 -8 V10 q0 3 -3 3" stroke="#1b1f3b" stroke-width="1.4" fill="none"/><path d="M-15 -6 Q0 -22 15 -6 Q11 -9 7.5 -6 Q4 -9 0 -6 Q-4 -9 -7.5 -6 Q-11 -9 -15 -6Z" fill="${C(o.c)}" ${L}/>`,
  bee: () => `<ellipse rx="7" ry="5" fill="#ffd23c" ${L}/><path d="M-2 -5 v10 M2 -5 v10" stroke="#26262e" stroke-width="1.8"/><ellipse cx="-2" cy="-8" rx="3.5" ry="2.5" fill="#dff4ff" opacity="0.9" ${L}/>
    <ellipse cx="3" cy="-8" rx="3.5" ry="2.5" fill="#dff4ff" opacity="0.9" ${L}/>${eye(5, -1, 0.8)}`,
  tent: (o) => `<path d="M-18 10 L0 -14 L18 10Z" fill="${C(o.c)}" ${L}/><path d="M0 -14 L-5 10 L5 10Z" fill="#26262e" opacity="0.6"/><path d="M0 -14 v-4" stroke="#1b1f3b"/>`,
  moon: () => `<circle r="11" fill="#f4f0c8"/><circle cx="-3" cy="-2" r="2" fill="#ddd6a0"/><circle cx="4" cy="4" r="2.6" fill="#ddd6a0"/><circle cx="3" cy="-5" r="1.3" fill="#ddd6a0"/>`,
};

const SKIES: Record<TimeOfDay, [string, string]> = {
  day: ["#5fb8ff", "#c9ecff"],
  sunset: ["#5a3f9e", "#ff8a5c"],
  night: ["#0a1233", "#2a3a7a"],
};

function sunMoon(time: TimeOfDay) {
  if (time === "day") return `<circle cx="40" cy="38" r="17" fill="#ffd84a"/><circle cx="40" cy="38" r="24" fill="#ffd84a" opacity="0.3"/>`;
  if (time === "sunset") return `<circle cx="352" cy="128" r="24" fill="#ff6a3c"/><circle cx="352" cy="128" r="32" fill="#ffb35c" opacity="0.35"/>`;
  const stars = Array.from({ length: 24 }, (_, i) => `<circle cx="${(i * 97) % 400}" cy="${(i * 53) % 110}" r="${0.6 + (i % 3) * 0.4}" fill="#fff" opacity="0.8"/>`).join("");
  return stars;
}

function sky(time: TimeOfDay) {
  const [a, b] = SKIES[time];
  return `<defs><linearGradient id="msky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
  <rect width="400" height="300" fill="url(#msky)"/>${sunMoon(time)}`;
}

const dark = (time: TimeOfDay, day: string, night: string, sunset = day) => (time === "night" ? night : time === "sunset" ? sunset : day);

function background(bg: string, time: TimeOfDay): string {
  switch (bg) {
    case "town":
    case "park":
    case "farm": {
      const g1 = dark(time, "#6fcf4a", "#1f5a3a", "#5f9a3e");
      const g2 = dark(time, "#8fe060", "#2a6e45", "#7bb34a");
      const road = bg === "town" ? `<rect y="225" width="400" height="18" fill="#5d6175"/><path d="M0 234 H400" stroke="#f4f4f4" stroke-width="1.4" stroke-dasharray="10 8"/>` : "";
      const fence =
        bg === "farm" ? `<g stroke="#a0703c" stroke-width="2.4">${Array.from({ length: 21 }, (_, i) => `<path d="M${i * 20} 182 v16"/>`).join("")}<path d="M0 186 H400 M0 194 H400"/></g>` : "";
      const path = bg === "park" ? `<path d="M150 300 Q190 240 260 200 L290 200 Q230 245 215 300Z" fill="${dark(time, "#e8d6a8", "#6b6150", "#d6b98a")}"/>` : "";
      return `${sky(time)}<path d="M0 165 Q90 125 190 162 T400 155 V300 H0Z" fill="${g1}"/><path d="M0 195 Q120 175 250 196 T400 190 V300 H0Z" fill="${g2}"/>${fence}${road}${path}`;
    }
    case "beach":
      return `${sky(time)}<rect y="100" width="400" height="80" fill="${dark(time, "#2f8fe0", "#13306a", "#3a5fb0")}"/>
        <path d="M0 112 q20 -5 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#fff" stroke-width="1" fill="none" opacity="0.5"/>
        <path d="M0 178 Q200 165 400 182 V300 H0Z" fill="${dark(time, "#f4dca0", "#7a6a48", "#e8c08a")}"/>`;
    case "underwater":
      return `<defs><linearGradient id="msea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3ec3ff"/><stop offset="1" stop-color="#0b4a9a"/></linearGradient></defs>
        <rect width="400" height="300" fill="url(#msea)"/>
        ${Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 71) % 390 + 5}" cy="${(i * 37) % 220 + 10}" r="${1 + (i % 3)}" fill="none" stroke="#fff" opacity="0.5"/>`).join("")}
        <path d="M30 250 q-5 -30 5 -50 q-8 25 2 50Z M360 252 q6 -35 -4 -60 q10 30 8 60Z M210 248 q-4 -22 4 -36 q-2 18 1 36Z" fill="#2a9a5a"/>
        <path d="M0 240 Q200 228 400 244 V300 H0Z" fill="#e6cf92"/>`;
    case "space":
      return `<rect width="400" height="300" fill="#070a1f"/>
        ${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 131) % 400}" cy="${(i * 89) % 300}" r="${0.5 + (i % 4) * 0.3}" fill="#fff" opacity="${0.4 + (i % 3) * 0.2}"/>`).join("")}
        <ellipse cx="200" cy="150" rx="210" ry="40" fill="#6a4fd0" opacity="0.12" transform="rotate(-20 200 150)"/>`;
    case "snow":
      return `${sky(time)}<path d="M0 160 Q100 125 200 158 T400 150 V300 H0Z" fill="${dark(time, "#e9f3ff", "#9aa8c8", "#f3d9e6")}"/>
        <path d="M0 190 Q140 172 260 192 T400 186 V300 H0Z" fill="${dark(time, "#ffffff", "#b8c4de", "#fde9f0")}"/>
        ${Array.from({ length: 30 }, (_, i) => `<circle cx="${(i * 67) % 400}" cy="${(i * 43) % 300}" r="1.3" fill="#fff" opacity="0.9"/>`).join("")}`;
    case "forest":
      return `${sky(time)}<path d="M0 120 ${Array.from({ length: 21 }, (_, i) => `L${i * 20} ${100 + ((i * 37) % 30)} L${i * 20 + 10} ${128}`).join(" ")} L400 300 L0 300Z" fill="${dark(time, "#2d7a4a", "#11331f", "#3d6a3a")}"/>
        <path d="M0 185 Q120 170 250 186 T400 182 V300 H0Z" fill="${dark(time, "#5cb84a", "#1d4a2c", "#6a9a40")}"/>`;
    case "room":
      return `<rect width="400" height="180" fill="#fbe7c6"/><path d="M0 0 H400 V180 H0Z" fill="url(#mwall)"/>
        <defs><pattern id="mwall" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M12 0 V24" stroke="#f3d6a8" stroke-width="3"/></pattern></defs>
        <rect x="150" y="20" width="100" height="80" fill="#9fd8ff" stroke="#8a5530" stroke-width="5"/><path d="M200 20 V100 M150 60 H250" stroke="#8a5530" stroke-width="3"/>
        <rect y="150" width="400" height="10" fill="#c98b4f"/><rect y="170" width="400" height="130" fill="#b9763e"/>
        <path d="M0 180 H400" stroke="#8a5530" stroke-width="2"/>${Array.from({ length: 6 }, (_, i) => `<path d="M${i * 80} 180 L${i * 80 - 40} 300" stroke="#a5662f" stroke-width="1"/>`).join("")}`;
    case "desert":
      return `${sky(time)}<path d="M0 165 Q70 135 160 162 T330 150 T400 160 V300 H0Z" fill="${dark(time, "#f0c27a", "#6a5030", "#e8a070")}"/>
        <path d="M0 200 Q150 180 260 202 T400 196 V300 H0Z" fill="${dark(time, "#f6d494", "#7a6040", "#f0b880")}"/>`;
    case "pond":
      return `${sky(time)}<path d="M0 115 Q200 100 400 118 V300 H0Z" fill="${dark(time, "#6fcf4a", "#1f5a3a", "#5f9a3e")}"/>
        <ellipse cx="200" cy="240" rx="165" ry="50" fill="${dark(time, "#3d8fe0", "#16305e", "#4a6fc0")}" stroke="#1b1f3b" stroke-width="1.2"/>
        <ellipse cx="170" cy="230" rx="100" ry="18" fill="#fff" opacity="0.15"/>`;
    case "city": {
      const w = dark(time, "#8a9ab8", "#1d2340", "#6a5a8a");
      const lit = time === "day" ? "#bfe6ff" : "#ffe066";
      const bldg = [
        [10, 95, 60], [75, 120, 50], [130, 80, 70], [205, 110, 55], [265, 90, 65], [335, 125, 55],
      ]
        .map(([x, y, ww]) => {
          const wins = Array.from({ length: Math.floor((215 - y) / 18) * 3 }, (_, i) => `<rect x="${x + 6 + (i % 3) * ((ww - 12) / 3)}" y="${y + 8 + Math.floor(i / 3) * 18}" width="8" height="9" fill="${(i * 7 + x) % 5 ? lit : "#36405f"}"/>`).join("");
          return `<rect x="${x}" y="${y}" width="${ww}" height="${220 - y}" fill="${w}" stroke="#1b1f3b" stroke-width="1"/>${wins}`;
        })
        .join("");
      return `${sky(time)}${bldg}<rect y="218" width="400" height="82" fill="#5d6175"/><path d="M0 258 H400" stroke="#f4f4f4" stroke-width="1.6" stroke-dasharray="14 10"/>`;
    }
    case "spooky":
      return `${sky(time)}<path d="M0 180 Q100 160 200 182 T400 176 V300 H0Z" fill="#2a2140"/>
        ${[40, 120, 300, 360].map((x) => `<path d="M${x - 7} 200 V186 Q${x} 176 ${x + 7} 186 V200Z" fill="#7a7a8a" stroke="#1b1f3b"/>`).join("")}
        <path d="M200 182 V130 M200 150 L180 130 M200 140 L222 118 M180 130 l-6 -6 M222 118 l6 -4" stroke="#1d1626" stroke-width="4" fill="none"/>`;
  }
  return sky(time);
}

export function memoryArt(seed: number): string {
  const s = makeMemoryScene(seed);
  const objs = s.objs
    .map((o) => {
      const sx = o.flip && o.k !== "sign" && o.k !== "clock" ? -o.s : o.s;
      return `<g transform="translate(${o.x} ${o.y}) scale(${sx} ${o.s})">${SPRITES[o.k](o)}</g>`;
    })
    .join("");
  return `<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" class="memory-art">${background(s.bg, s.time)}${objs}</svg>`;
}

/** 지금 그림 테마 이름 */
export function memoryThemeName(seed: number) {
  return makeMemoryScene(seed).themeName;
}
