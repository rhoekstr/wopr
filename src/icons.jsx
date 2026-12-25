// Animated SVG icons. Each game's icon plays a real game of it, in the game's own colors.
// Plain CSS keyframes, built once when the module loads: no libraries, no timers, no re-renders.
//
// The drawn attributes are always the finished picture. Motion is layered on top and only where
// the visitor hasn't asked for less of it, so with reduced motion every icon is simply still.
import { UNIT_SHAPES } from "./globe.jsx";

// ─── Keyframe builder ─────────────────────────────────────────────────────────
let css = "", made = 0;
// One looping track. frames: [[percent, css], …]. `--plays` caps the loops for icons used in-game.
function keyframes(seconds, frames, ease = "linear") {
  const name = `ic${made++}`;
  css += `@keyframes ${name}{${frames.map(([p, d]) => `${+p.toFixed(2)}%{${d}}`).join("")}}`
    + `.${name}{animation:${name} ${seconds}s ${ease} var(--plays,infinite)}`;
  return name;
}

// A scene starts on its finished picture, fades it out, replays it, and ends where it began.
// So it loops without a seam, and stopping after any whole number of plays leaves it finished.
const FADE = 0.4, CLEAR = 0.45;
function scene(seconds) {
  const pct = s => (s / seconds) * 100;
  return {
    reset: keyframes(seconds, [[0, "opacity:1"], [pct(FADE), "opacity:0"], [pct(CLEAR + 0.05), "opacity:0"], [pct(CLEAR + 0.06), "opacity:1"], [100, "opacity:1"]]),
    // Goes from `start` to `end` over `dur`, beginning `at` seconds after the board is cleared.
    enter(at, dur, start, end, ease = "ease-out") {
      const t = CLEAR + 0.1 + at;
      return keyframes(seconds, [[0, end], [pct(FADE), end], [pct(CLEAR), start], [pct(t), `${start};animation-timing-function:${ease}`], [pct(t + dur), end], [100, end]]);
    },
    // Hidden except between two moments.
    during(at, dur, from, to) {
      const t = CLEAR + 0.1 + at, e = 0.03;
      return keyframes(seconds, [[0, `${from};opacity:0`], [pct(t), `${from};opacity:0`], [pct(t + e), `${from};opacity:1`], [pct(t + dur), `${to};opacity:1`], [pct(t + dur + 0.25), `${to};opacity:0`], [100, `${to};opacity:0`]]);
    },
    // Blinks a few times.
    blink(at, times, gap = 0.5) {
      const t = CLEAR + 0.1 + at, f = [[0, "opacity:1"], [pct(FADE), "opacity:0"], [pct(t), "opacity:0"]];
      for (let i = 0; i < times; i++) f.push([pct(t + i * gap + gap * 0.3), "opacity:1"], [pct(t + i * gap + gap * 0.8), i < times - 1 ? "opacity:.2" : "opacity:1"]);
      return keyframes(seconds, [...f, [100, "opacity:1"]]);
    },
  };
}
const POP = ["transform:scale(0);opacity:0", "transform:scale(1);opacity:1", "cubic-bezier(.3,1.7,.5,1)"];
const DRAW = ["stroke-dashoffset:100;opacity:0", "stroke-dashoffset:0;opacity:1"];
const line = { pathLength: 100, strokeDasharray: 100, fill: "none", strokeLinecap: "round" };

// ─── Game icons ───────────────────────────────────────────────────────────────
// X opens in the corner, forks, and wins on the diagonal.
function ticTacToe() {
  const s = scene(8), at = i => 13 + i * 19, X = "#4ade80", O = "#f87171";
  const moves = [0, 1, 4, 8, 6, 3, 2];
  return <>
    <path d="M22.5 5V59M41.5 5V59M5 22.5H59M5 41.5H59" stroke="#4a5a50" strokeWidth={2.5} strokeLinecap="round" />
    <g className={s.reset}>
      {moves.map((cell, i) => {
        const x = at(cell % 3), y = at(Math.floor(cell / 3)), t = i * 0.55;
        return i % 2
          ? <circle key={i} {...line} cx={x} cy={y} r={5.5} stroke={O} strokeWidth={3.5} className={s.enter(t, 0.35, ...DRAW)} />
          : <g key={i} stroke={X} strokeWidth={3.5}>
              <path {...line} d={`M${x - 5} ${y - 5}l10 10`} className={s.enter(t, 0.16, ...DRAW)} />
              <path {...line} d={`M${x + 5} ${y - 5}l-10 10`} className={s.enter(t + 0.18, 0.16, ...DRAW)} />
            </g>;
      })}
      <path {...line} d="M59 5L5 59" stroke="#fff" strokeWidth={2.5} className={s.enter(4.1, 0.4, ...DRAW)} />
    </g>
  </>;
}

// Red climbs the diagonal. Discs fall behind the board, so they show only through its holes.
function connectFour() {
  const s = scene(9), x = c => 11 + c * 14, y = r => 53 - r * 14;
  const moves = [[0, 0], [1, 0], [1, 1], [2, 0], [3, 0], [2, 1], [2, 2], [3, 1], [0, 1], [3, 2], [3, 3]];
  const hole = (c, r) => `M${x(c) - 5.5} ${y(r)}a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0Z`;
  const cells = Array.from({ length: 16 }, (_, i) => [i % 4, i >> 2]);
  return <>
    <rect x={3} y={3} width={58} height={58} rx={6} fill="#050b16" />
    <g className={s.reset}>
      {moves.map(([c, r], i) => {
        const h = 70 - r * 14, dur = 0.24 + h / 260, t = i * 0.46;
        return <circle key={i} cx={x(c)} cy={y(r)} r={6} fill={i % 2 ? "#eab308" : "#ef4444"}
          className={s.enter(t, dur, `transform:translateY(${-h}px)`, "transform:translateY(0)", "cubic-bezier(.5,0,.9,.6)")} />;
      })}
    </g>
    <path fillRule="evenodd" fill="#1d3c74" d={`M9 3H55A6 6 0 0 1 61 9V55A6 6 0 0 1 55 61H9A6 6 0 0 1 3 55V9A6 6 0 0 1 9 3Z${cells.map(([c, r]) => hole(c, r)).join("")}`} />
    <g className={s.blink(5.5, 3)} fill="none" stroke="#fff" strokeWidth={2}>
      {[0, 1, 2, 3].map(i => <circle key={i} cx={x(i)} cy={y(i)} r={5.5} />)}
    </g>
  </>;
}

// Blue runs out of safe edges and gives red a chain of all four boxes.
function dotsAndBoxes() {
  const s = scene(8.5), at = i => 10 + i * 22, RED = "#ff5c5c", BLUE = "#3fa0ff";
  const edges = [["h", 0, 0], ["v", 1, 2], ["v", 0, 1], ["h", 2, 1], ["h", 2, 0], ["v", 0, 2], ["v", 1, 0], ["v", 0, 0], ["h", 1, 0], ["v", 1, 1], ["h", 1, 1], ["h", 0, 1]];
  const boxes = { 8: [0, 0], 9: [1, 0], 10: [1, 1], 11: [0, 1] };   // the move that closes each box
  const time = i => i * 0.42;
  return <>
    <g className={s.reset}>
      {Object.entries(boxes).map(([i, [r, c]]) => (
        <g key={i} style={{ transformBox: "fill-box", transformOrigin: "center" }} className={s.enter(time(+i) + 0.2, 0.3, ...POP)}>
          <rect x={at(c) + 3.5} y={at(r) + 3.5} width={15} height={15} rx={2} fill={RED} fillOpacity={0.45} />
        </g>
      ))}
      {edges.map(([dir, r, c], i) => (
        <path key={i} {...line} d={`M${at(c)} ${at(r)}${dir === "h" ? "h22" : "v22"}`} strokeWidth={3.5}
          stroke={i < 8 && i % 2 ? BLUE : RED} className={s.enter(time(i), 0.28, ...DRAW)} />
      ))}
    </g>
    {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={at(i % 3)} cy={at(Math.floor(i / 3))} r={4} fill="#e2d3b4" />)}
  </>;
}

// Black surrounds a white stone and takes it.
function go() {
  const s = scene(8.5), at = i => 8 + i * 12;
  const moves = [[1, 2], [2, 2], [2, 1], [3, 3], [2, 3], [1, 3], [3, 2]], taken = 1;
  return <>
    <rect x={1} y={1} width={62} height={62} rx={5} fill="#c8a96e" />
    <path d={[0, 1, 2, 3, 4].map(i => `M${at(i)} 8V56M8 ${at(i)}H56`).join("")} stroke="#8a6a30" strokeWidth={1.2} strokeLinecap="square" />
    <circle cx={32} cy={32} r={1.8} fill="#8a6a30" />
    <g className={s.reset}>
      {moves.map(([c, r], i) => {
        const stone = <g key={i} style={{ transformBox: "fill-box", transformOrigin: "center" }}
          className={s.enter(i * 0.6, 0.25, "transform:scale(1.7);opacity:0", "transform:scale(1);opacity:1", "ease-in")}>
          <circle cx={at(c)} cy={at(r)} r={5.6} fill={i % 2 ? "#f0e8d0" : "#1a1008"} stroke={i % 2 ? "#b0a080" : "#3a2a10"} strokeWidth={0.8} />
          <ellipse cx={at(c) - 1.5} cy={at(r) - 1.7} rx={2} ry={1.4} fill="#fff" opacity={i % 2 ? 0.7 : 0.25} />
        </g>;
        // The captured stone is absent from the finished picture; it lifts off once surrounded.
        return i === taken ? <g key={i} opacity={0} className={s.during(0.6, 3.6, "transform:translateY(0)", "transform:translateY(0)")}>{stone}</g> : stone;
      })}
      <circle cx={32} cy={32} r={5.6} fill="none" stroke="#fff" strokeWidth={1.8} opacity={0}
        style={{ transformBox: "fill-box", transformOrigin: "center" }} className={s.during(4.25, 0.45, "transform:scale(.8)", "transform:scale(1.9)")} />
    </g>
  </>;
}

// The war game's view over the pole, projected from the same coastlines as the real globe.
const MINI_US = "M18.9 34.1L20.1 35.2L21.1 35.9L22.6 36.8L24.3 37.6L25.9 38.2L26.8 38.9L28.1 39.3L28.9 40.1L29.5 41.1L29.2 42.2L30.7 41.9L31.9 41.1L33.2 41.0L33.8 39.8L34.6 40.8L33.7 41.5L33.1 42.6L32.0 43.7L31.7 45.2L30.8 45.8L29.6 46.6L29.5 47.7L29.8 48.9L28.8 48.3L28.3 47.2L27.0 46.9L25.8 47.2L24.7 46.6L23.2 46.7L22.2 47.1L21.8 46.0L20.6 45.2L20.1 44.1L19.1 43.6L17.8 42.4L16.7 41.4L16.4 40.2L16.1 39.0L16.2 37.5L16.8 36.3L17.5 35.4L18.2 34.3ZM23.4 24.6L22.0 25.5L19.8 27.0L20.2 28.1L19.8 29.3L19.4 30.5L19.5 29.3L19.5 28.1L19.6 26.7L19.4 25.5L18.5 24.7L17.2 24.3L16.4 23.4L17.4 24.1L18.0 23.1L18.7 22.2L19.8 22.2L20.9 21.2L22.1 21.2L23.0 21.8L23.3 23.0L23.3 24.1Z";
const MINI_USSR = "M47.7 21.9L46.5 21.2L45.4 20.1L44.0 19.0L42.7 19.2L41.4 19.4L41.2 17.7L42.2 18.7L41.6 17.4L39.6 16.1L38.3 15.2L36.7 15.5L37.2 14.1L36.2 14.9L34.6 14.9L33.3 15.4L32.1 15.8L30.9 15.1L29.5 14.6L28.1 14.4L27.4 15.5L25.9 16.0L24.9 16.7L23.6 17.6L22.9 19.0L21.0 19.2L20.0 18.3L20.1 16.7L19.2 15.6L20.2 14.4L20.8 15.9L21.7 14.6L23.0 13.3L24.2 11.3L23.0 11.8L21.7 11.2L22.2 10.0L23.4 9.3L24.7 9.9L26.2 10.0L27.6 9.7L28.8 8.8L30.2 8.6L31.7 8.7L33.5 9.0L34.8 8.8L36.3 9.1L37.6 9.2L39.2 9.2L41.0 9.4L42.7 10.0L44.1 10.5L45.4 11.3L46.6 12.0L47.6 13.0L48.7 14.1L47.5 14.7L48.4 15.8L49.6 15.5L49.9 16.9L49.7 18.3L49.9 19.8L49.9 21.3L48.6 21.3Z";
const MINI_REST = "M54.0 42.8L53.7 40.9L53.2 39.2L53.1 37.2L53.0 35.4L52.7 33.7L53.1 31.9L53.3 29.2L53.4 27.4L55.0 26.7L54.6 24.7L54.5 23.0L54.1 21.2L52.7 19.4L53.1 21.3L51.5 20.2L50.8 18.5L49.9 16.9L49.5 15.1L48.2 13.7L47.0 12.4L45.6 11.4L44.1 10.5L42.1 9.8L40.4 9.2L38.2 9.1L36.3 9.1L34.3 8.7L32.4 8.6L30.2 8.6L28.5 8.9L26.9 10.0L24.7 9.9L23.1 10.5L23.9 8.8L25.6 8.3L27.3 7.8L25.6 8.1L27.3 7.4L29.0 7.2L31.2 7.0L33.2 7.0L34.9 7.2L33.0 7.0L34.8 7.1L36.5 7.4L38.3 7.7L40.1 8.3L42.2 9.0L43.8 9.7L45.3 10.5L46.8 11.4L48.8 12.9L50.2 14.3L51.2 15.8L50.1 14.1L51.5 15.3L52.7 16.7L53.8 18.1L54.8 19.6L54.4 21.3L54.7 19.4L53.7 17.9L54.8 19.6L56.5 22.6L57.1 24.2L57.7 25.8L58.2 27.5L58.7 29.8L58.9 31.6L59.0 33.4L58.9 36.1L58.7 37.8L58.4 39.9L58.7 38.2L58.9 36.4L58.1 38.2L57.6 40.0L56.9 41.9L55.2 42.9ZM44.5 24.0L42.2 21.5L41.1 20.2L42.7 19.2L44.9 19.6L43.2 20.0L44.4 21.5L46.0 22.1L47.3 23.4L45.9 24.4ZM51.2 33.1L50.0 31.9L50.8 29.7L49.0 29.2L48.8 27.2L48.0 25.7L46.8 24.3L47.5 22.3L48.9 21.2L50.5 20.5L52.2 21.8L53.3 23.3L51.7 24.2L53.3 25.3L51.7 26.2L51.3 28.3L52.0 29.9L52.7 31.4L51.9 33.0ZM32.2 25.7L32.9 24.1L33.9 22.6L35.6 22.3L36.8 23.7L38.1 24.8L38.9 26.5L39.0 28.6L38.6 30.3L39.1 32.2L37.3 31.8L36.0 30.5L35.8 28.7L34.2 26.9L32.4 26.1ZM16.7 41.4L18.4 43.2L20.0 43.8L20.9 45.5L22.2 47.1L22.3 49.0L23.3 50.5L25.1 50.8L26.7 50.3L26.0 52.0L27.8 52.5L28.1 54.3L29.9 54.7L31.7 54.9L33.3 54.0L35.1 54.2L36.9 54.2L38.8 54.3L40.7 54.6L42.6 54.3L44.3 54.9L46.1 54.5L48.0 53.6L47.7 55.3L46.2 56.9L44.5 57.9L42.8 58.7L40.8 59.5L39.2 60.0L37.1 60.5L35.4 60.8L33.3 61.0L31.5 60.0L30.1 59.0L29.2 57.5L31.0 56.4L30.1 54.9L28.4 55.0L26.2 53.2L24.3 52.2L22.4 51.3L20.8 50.1L19.3 48.7L18.9 46.7L18.2 45.1L17.7 43.3L17.6 45.1L16.6 43.6ZM19.8 27.0L23.4 24.6L24.4 26.1L25.5 27.6L26.9 28.6L28.4 29.6L29.1 28.0L29.4 29.7L30.8 30.6L29.2 31.8L27.7 32.9L27.6 34.8L29.1 35.8L30.2 37.6L31.4 36.0L31.5 34.0L33.2 33.4L35.5 35.1L37.0 36.2L36.5 38.1L34.6 38.4L33.3 40.1L34.6 38.9L35.9 40.3L34.2 39.8L32.0 41.0L30.2 42.1L29.2 40.4L27.8 39.1L26.1 38.4L18.8 34.1L18.6 32.1L19.4 30.5L20.0 28.9L19.9 27.2ZM29.8 28.0L31.6 28.1L33.1 29.2L34.4 30.5L34.2 32.2L32.0 31.8L32.0 30.0L30.4 29.2ZM26.0 26.5L27.8 26.8L28.0 28.5L25.9 28.2Z";
function war() {
  const s = scene(9), US = "#00ff41", RU = "#ff66aa";
  const box = { transformBox: "fill-box", transformOrigin: "center" };
  // The first exchange clears before the second; only the second is in the finished picture.
  const shots = [
    { d: "M22 39Q8 4 47 19", hit: [47, 19], color: US, at: 0.1 },
    { d: "M39 14Q66 24 31 42", hit: [31, 42], color: RU, at: 0.7 },
    { d: "M31 41Q56 28 48 19", hit: [48, 19], color: US, at: 3.5, stays: true },
    { d: "M36 14Q0 6 21 38", hit: [21, 38], color: RU, at: 4.1, stays: true },
  ];
  return <>
    <circle cx={32} cy={34} r={28.5} fill="none" stroke={US} strokeWidth={3} opacity={0.18} />
    <circle cx={32} cy={34} r={27} fill="#02180c" />
    <path d={MINI_REST} fill="#0b3a1d" />
    <path d={MINI_US} fill="#0e8a35" stroke={US} strokeWidth={0.9} strokeLinejoin="round" />
    <path d={MINI_USSR} fill="#9a3569" stroke={RU} strokeWidth={0.9} strokeLinejoin="round" />
    <circle cx={32} cy={34} r={27} fill="none" stroke="#5fd68a" strokeWidth={1.2} />
    <g className={s.reset}>
      {shots.map(({ d, hit, color, at, stays }, i) => {
        const trail = <path key={i} {...line} d={d} stroke={color} strokeWidth={2.4} className={s.enter(at, 1.7, ...DRAW, "linear")} />;
        return (
          <g key={i} fill="none">
            {stays ? trail : <g opacity={0} className={s.during(at, 2.4, "", "")}>{trail}</g>}
            <path d={d} pathLength={100} strokeDasharray=".1 200" stroke="#fff" strokeWidth={5.5} strokeLinecap="round" opacity={0}
              className={s.during(at, 1.7, "stroke-dashoffset:0", "stroke-dashoffset:-100")} />
            <circle cx={hit[0]} cy={hit[1]} r={9} stroke={color} strokeWidth={2} opacity={0} style={box}
              className={s.during(at + 1.7, 0.6, "transform:scale(0)", "transform:scale(1)")} />
            <circle cx={hit[0]} cy={hit[1]} r={4} fill="#fff" stroke={color} strokeWidth={2} style={box} opacity={stays ? 1 : 0}
              className={stays ? s.enter(at + 1.7, 0.3, ...POP) : s.during(at + 1.7, 0.7, "transform:scale(1)", "transform:scale(1)")} />
          </g>
        );
      })}
    </g>
  </>;
}

const GAME_ART = { ttt: ticTacToe(), c4: connectFour(), dab: dotsAndBoxes(), go: go(), wopr: war() };

// `plays` limits how often it runs (in-game, beside a board); leave it out to loop.
export function GameIcon({ id, size = 60, plays }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ display: "block", flexShrink: 0, overflow: "hidden", "--plays": plays }}>
      {GAME_ART[id]}
    </svg>
  );
}

// ─── Control icons ────────────────────────────────────────────────────────────
// Drawn in the button's own text color. Only the selected option moves, and only a few times.
// `key={active}` restarts the motion on selection; a CSS animation that has finished won't replay.
const nod = [0, 1].map(i => keyframes(1.6, [[0, "transform:none"], [i * 50 + 0.1, "transform:none"], [i * 50 + 12, "transform:translateY(-2px)"], [i * 50 + 28, "transform:none"], [100, "transform:none"]], "ease-in-out"));
const cursor = keyframes(0.8, [[0, "opacity:1"], [49, "opacity:1"], [50, "opacity:0"], [99, "opacity:0"], [100, "opacity:1"]]);
const person = <><circle cx={5} cy={3.5} r={2.7} fill="currentColor" /><path d="M0 12.5C0 8.7 2 7.3 5 7.3S10 8.7 10 12.5Z" fill="currentColor" /></>;
const machine = <>
  <rect x={0} y={1} width={10} height={8} rx={1.2} fill="none" stroke="currentColor" strokeWidth={1.6} />
  <path d="M2 12.5H8" stroke="currentColor" strokeWidth={1.7} />
  <path d="M2.7 6.7H5.5" stroke="currentColor" strokeWidth={1.5} className={cursor} />
</>;
const SEATS = { "vs-cpu": [person, machine], "vs-human": [person, person], "cpu-cpu": [machine, machine] };

// Who is playing: two seats, taking turns.
export function ModeIcon({ mode, active }) {
  return (
    <svg key={active} width={25} height={15} viewBox="0 -2 25 15" aria-hidden="true" style={{ flexShrink: 0, "--plays": active ? 4 : 0 }}>
      {SEATS[mode].map((who, i) => <g key={i} transform={`translate(${1 + i * 13} 0)`}><g className={nod[i]}>{who}</g></g>)}
    </svg>
  );
}

const rise = [0, 1, 2, 3].map(i => keyframes(1.6, [[0, "transform:none"], [i * 12 + 0.1, "transform:none"], [i * 12 + 12, "transform:scaleY(1.35)"], [i * 12 + 28, "transform:none"], [100, "transform:none"]], "ease-in-out"));
// Four bars, lit up to the difficulty.
export function LevelIcon({ level, active }) {
  return (
    <svg key={active} width={15} height={13} viewBox="0 -3 15 13" aria-hidden="true" style={{ flexShrink: 0, "--plays": active ? 4 : 0 }}>
      {rise.map((cls, i) => (
        <rect key={i} x={i * 4} y={7 - i * 2} width={2.8} height={3 + i * 2} fill="currentColor" opacity={i < level ? 1 : 0.3}
          className={i < level ? cls : undefined} style={{ transformOrigin: "0 10px" }} />
      ))}
    </svg>
  );
}

const bounce = [0, 1, 2].map(i => keyframes(1.2, [[0, "transform:none"], [i * 14 + 0.1, "transform:none"], [i * 14 + 16, "transform:translateY(-5px)"], [i * 14 + 34, "transform:none"], [100, "transform:none"]], "ease-in-out"));
// "Thinking" with moving dots. Still, it reads as an ordinary ellipsis.
export function Thinking({ children = "Thinking" }) {
  return <>{children}<svg width="1.5em" height="0.8em" viewBox="0 0 24 13" aria-hidden="true" style={{ marginLeft: 3 }}>
    {bounce.map((cls, i) => <circle key={i} cx={4 + i * 8} cy={10} r={2.2} fill="currentColor" className={cls} />)}
  </svg></>;
}

const turn = keyframes(1.6, [[0, "transform:none"], [55, "transform:rotate(360deg)"], [100, "transform:rotate(360deg)"]], "ease-in-out");
// New game. Turns while `active`, which is when the last game has ended.
export function ReplayIcon({ active }) {
  return (
    <svg key={active} width={15} height={15} viewBox="-8 -8 16 16" aria-hidden="true" style={{ flexShrink: 0, "--plays": active ? "infinite" : 0 }}>
      <g className={turn} fill="none" stroke="currentColor" strokeWidth={2.2}>
        <path d="M5.7 -1.5A6 6 0 1 0 5 3.3" /><path d="M6.8 -6.3V-1.2H1.7" strokeLinejoin="miter" />
      </g>
    </svg>
  );
}

const spin = keyframes(9, [[0, "transform:rotate(0deg)"], [100, "transform:rotate(360deg)"]]);
export function TrefoilIcon({ size = 18 }) {
  const blade = "M-1.5 -2.6L-5 -8.66A10 10 0 0 1 5 -8.66L1.5 -2.6A3 3 0 0 0 -1.5 -2.6Z";
  return (
    <svg width={size} height={size} viewBox="-10.5 -10.5 21 21" aria-hidden="true" style={{ flexShrink: 0 }}>
      <g className={spin} fill="currentColor"><circle r={1.9} />{[0, 120, 240].map(a => <path key={a} d={blade} transform={`rotate(${a})`} />)}</g>
    </svg>
  );
}

// The terminal cursor after WOPR's question.
export const Cursor = () => (
  <svg width="0.65em" height="0.9em" viewBox="0 0 6 9" preserveAspectRatio="none" aria-hidden="true" style={{ margin: "0 -0.95em 0 0.3em", verticalAlign: "-0.1em" }}>
    <rect width={6} height={9} fill="currentColor" className={cursor} />
  </svg>
);

// ─── Field manual units ───────────────────────────────────────────────────────
const ring = keyframes(2.4, [[0, "transform:scale(.4);opacity:.9"], [70, "transform:scale(1);opacity:0"], [100, "transform:scale(1);opacity:0"]], "ease-out");
const lift = keyframes(2.8, [[0, "transform:none;opacity:0"], [12, "transform:none;opacity:1"], [70, "transform:translateY(-22px);opacity:1"], [71, "transform:translateY(-22px);opacity:0"], [100, "transform:none;opacity:0"]], "ease-in");
const bob = keyframes(3, [[0, "transform:none"], [50, "transform:translateY(2.5px)"], [100, "transform:none"]], "ease-in-out");
const drift = keyframes(1.5, [[0, "transform:none"], [100, "transform:translateX(-8px)"]]);
const glide = keyframes(3.4, [[0, "transform:translateX(-26px)"], [100, "transform:translateX(26px)"]]);
const shape = kind => <polygon points={UNIT_SHAPES[kind].map(p => p.join()).join(" ")} />;
const UNIT_ART = {
  city: <><circle r={5} /><circle r={11} fill="none" stroke="currentColor" strokeWidth={1.5} opacity={0.4} className={ring} /></>,
  silo: <><path d="M0 -4L2 0V6H-2V0Z" fill="#fff" opacity={0} className={lift} /><g transform="translate(0 5)">{shape("silo")}</g></>,
  sub: <><g className={bob}>{shape("sub")}</g>
    <path d="M-20 8q2 -2.5 4 0t4 0t4 0t4 0t4 0t4 0t4 0t4 0t4 0t4 0" fill="none" stroke="currentColor" strokeWidth={1.3} opacity={0.6} className={drift} /></>,
  bomber: <g className={glide}><path d="M-22 0H-8" stroke="currentColor" strokeWidth={1.3} opacity={0.5} /><g transform="rotate(90)">{shape("bomber")}</g></g>,
};
export function UnitIcon({ kind, color, size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="-13 -13 26 26" aria-hidden="true" fill="currentColor" style={{ flexShrink: 0, color, overflow: "hidden" }}>
      {UNIT_ART[kind]}
    </svg>
  );
}

// ─── Endings ──────────────────────────────────────────────────────────────────
const rays = keyframes(24, [[0, "transform:rotate(0deg)"], [100, "transform:rotate(360deg)"]]);
const land = keyframes(0.7, [[0, "transform:scale(0) rotate(-40deg)"], [100, "transform:none"]], "cubic-bezier(.3,1.6,.5,1)");
const arrive = keyframes(0.35, [[0, "opacity:0;transform:translateY(-14px)"], [100, "opacity:1;transform:none"]], "ease-out");
const sketch = keyframes(0.5, [[0, `${DRAW[0]};opacity:1`], [100, DRAW[1]]], "ease-out");
const falls = [-50, 30, 70].map(x => keyframes(2.8, [[0, "top:-4%;opacity:1;transform:none"], [75, "opacity:1"], [100, `top:104%;opacity:0;transform:translateX(${x}px) rotate(${x * 12}deg)`]], "cubic-bezier(.3,.2,.7,1)"));

export const ONCE = { "--plays": 1 };
export const ARRIVE = arrive;

// A line drawn once across the winning cells.
export const WinLine = ({ d, width }) => (
  <path {...line} d={d} stroke="#fff" strokeWidth={width} className={sketch} style={{ ...ONCE, pointerEvents: "none" }} />
);

const mark = {
  X: <path d="M-13 -13L13 13M13 -13L-13 13" stroke="#4ade80" strokeWidth={8} strokeLinecap="round" />,
  O: <circle r={14} fill="none" stroke="#f87171" strokeWidth={8} />,
  R: <><circle r={18} fill="#ef4444" /><circle r={12.5} fill="none" stroke="#fca5a5" strokeWidth={2} opacity={0.7} /></>,
  Y: <><circle r={18} fill="#eab308" /><circle r={12.5} fill="none" stroke="#fde68a" strokeWidth={2} opacity={0.8} /></>,
  P1: <Box color="#ff5c5c" />,
  P2: <Box color="#3fa0ff" />,
  B: <><circle r={18} fill="#1a1008" stroke="#c8a96e" strokeWidth={2} /><ellipse cx={-6} cy={-7} rx={6} ry={4} fill="#fff" opacity={0.25} /></>,
  W: <><circle r={18} fill="#f0e8d0" stroke="#b0a080" strokeWidth={1.5} /><ellipse cx={-6} cy={-7} rx={6} ry={4} fill="#fff" opacity={0.8} /></>,
  // The war game's outcomes. The tic-tac-toe board nobody can win is how WOPR learned the lesson.
  us: <path d={MINI_US} transform="scale(1.7) translate(-24.5 -37)" fill="#0e8a35" stroke="#00ff41" strokeWidth={0.8} strokeLinejoin="round" />,
  ru: <path d={MINI_USSR} transform="scale(1.45) translate(-34 -17)" fill="#9a3569" stroke="#ff66aa" strokeWidth={0.9} strokeLinejoin="round" />,
  ruin: <g transform="scale(2)" fill="#ff3030"><circle r={1.9} />{[0, 120, 240].map(a => <path key={a} d="M-1.5 -2.6L-5 -8.66A10 10 0 0 1 5 -8.66L1.5 -2.6A3 3 0 0 0 -1.5 -2.6Z" transform={`rotate(${a})`} />)}</g>,
  stalemate: <g fill="none" stroke="#ffaa00" strokeWidth={2.5} strokeLinecap="round">
    <path d="M-6 -18V18M6 -18V18M-18 -6H18M-18 6H18" opacity={0.6} />
    {[..."XOXXOOOXX"].map((m, i) => <g key={i} transform={`translate(${(i % 3) * 12 - 12} ${Math.floor(i / 3) * 12 - 12})`}>{m === "X" ? <path d="M-3 -3L3 3M3 -3L-3 3" /> : <circle r={3.2} />}</g>)}
  </g>,
  peace: <path d="M0 -17V17M0 0L-12 12M0 0L12 12M17 0A17 17 0 1 1 -17 0A17 17 0 1 1 17 0" fill="none" stroke="#00ff41" strokeWidth={4} />,
};
function Box({ color }) {
  return <><rect x={-13} y={-13} width={26} height={26} fill="#111009" /><rect x={-13} y={-13} width={26} height={26} fill={color} fillOpacity={0.5} stroke={color} strokeWidth={5} />
    {[[-13, -13], [13, -13], [-13, 13], [13, 13]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={5} fill="#f4e8cb" />)}</>;
}

// The winner's own piece, with light behind it when there is something to celebrate. A draw shows both.
export function Emblem({ pieces, color, celebrate, size }) {
  return (
    <svg width={size} height={size} viewBox="-32 -32 64 64" aria-hidden="true" style={{ display: "block", flexShrink: 0 }}>
      {celebrate && <g className={rays} fill={color} opacity={0.35}>
        {Array.from({ length: 12 }, (_, i) => <path key={i} d="M0 0L-4 -32H4Z" transform={`rotate(${i * 30})`} />)}
      </g>}
      <g className={land} style={ONCE}>
        {pieces.map((p, i) => <g key={p} transform={pieces.length > 1 ? `translate(${i * 30 - 15} 0) scale(.7)` : undefined}>{mark[p]}</g>)}
      </g>
    </svg>
  );
}

// Falls once. Invisible when still, so reduced motion simply has none.
export function Confetti({ color }) {
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", ...ONCE }}>
      {Array.from({ length: 36 }, (_, i) => (
        <span key={i} className={falls[i % 3]} style={{
          position: "absolute", top: 0, left: `${(i * 37) % 100}%`, width: 6 + (i % 3) * 2, height: 11, opacity: 0,
          background: [color, "#fff", color, "#ffd54a"][i % 4], animationDelay: `${(i * 0.13) % 1.4}s`,
        }} />
      ))}
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
// Slow pulse for something that needs attention, such as a high DEFCON.
export const PULSE = keyframes(1.1, [[0, "opacity:1"], [50, "opacity:.3"], [100, "opacity:1"]], "ease-in-out");

const STYLES = `@media (prefers-reduced-motion:no-preference){${css}}`;
export const IconStyles = () => <style>{STYLES}</style>;
