import { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import { Globe, UNIT_SHAPES, scheduleStrikes, greatCircleKm } from "./globe.jsx";
import { GameIcon, ModeIcon, LevelIcon, ReplayIcon, TrefoilIcon, UnitIcon, Thinking, Cursor, Emblem, Confetti, WinLine, PULSE, ARRIVE, ONCE } from "./icons.jsx";

// ─── Shared constants ──────────────────────────────────────────────────────────
const DIFFICULTIES = ["easy", "medium", "hard", "impossible"];
const DIFF_LABELS = { easy: "Easy", medium: "Medium", hard: "Hard", impossible: "Impossible" };
const DIFF_COLORS = { easy: "#4ade80", medium: "#facc15", hard: "#fb923c", impossible: "#f87171" };
const MODES = ["vs-cpu", "vs-human", "cpu-cpu"];
const MODE_LABELS = { "vs-cpu": "vs CPU", "vs-human": "vs Human", "cpu-cpu": "CPU vs CPU" };
const PLAYER_LABELS = { "vs-cpu": ["PLAYER", "CPU"], "vs-human": ["P1", "P2"], "cpu-cpu": ["CPU 1", "CPU 2"] };
const MONO = "'Courier New', monospace";
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// Per-game chrome colors. `dim` is the quietest text allowed: it clears 4.5:1 on `bg`.
const THEMES = {
  menu: { bg: "#0a0a0a", fg: "#e8e8e8", dim: "#9a9a9a", line: "#777777", on: "#ffffff" },
  ttt:  { bg: "#0a0a0a", fg: "#e8e8e8", dim: "#9a9a9a", line: "#777777", on: "#ffffff" },
  c4:   { bg: "#080c14", fg: "#e8e8e8", dim: "#7f9bc8", line: "#4d6a9a", on: "#cfe2f5" },
  dab:  { bg: "#111009", fg: "#e8dcc0", dim: "#a89880", line: "#7d705b", on: "#d4c9b0" },
  go:   { bg: "#1a1208", fg: "#e8dcc0", dim: "#b09f74", line: "#82744c", on: "#d4c9a8" },
  wopr: { bg: "#000900", fg: "#00cc33", dim: "#00a83a", line: "#00702a", on: "#00ff41" },
};

// ─── Layout ────────────────────────────────────────────────────────────────────
// One question decides every layout: is there room beside the play surface, or only below it?
function useLayout() {
  const read = () => {
    const w = window.innerWidth, h = window.innerHeight;
    return { w, h, wide: w >= 560 && w >= h, short: h < 480, tight: h < 720 };
  };
  const [layout, setLayout] = useState(read);
  useEffect(() => {
    const update = () => setLayout(prev => {
      const next = read();
      return next.w === prev.w && next.h === prev.h ? prev : next;
    });
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);
  return layout;
}

// Padding that also clears notches and home indicators (viewport-fit=cover is on).
const safePad = px => ["top", "right", "bottom", "left"]
  .map(side => `max(${px}px, env(safe-area-inset-${side}))`).join(" ");

// ─── Shared UI helpers ─────────────────────────────────────────────────────────
function SegBar({ label, options, labels, value, onChange, theme, colorFor, iconFor, hidden = false }) {
  return (
    <div role="group" aria-label={label} style={{
      display: "flex", gap: 5, width: "100%", alignItems: "center",
      visibility: hidden ? "hidden" : "visible",   // keeps its height, so the board never jumps
    }}>
      {options.map(o => {
        const active = value === o, color = colorFor?.(o) || theme.on;
        return (
          <button key={o} onClick={() => { if (!active) onChange(o); }} aria-pressed={active} style={{
            flex: "1 1 auto", minHeight: 34, padding: "0 4px",
            // Icons sit beside the label, or above it where the bar is narrow.
            display: "flex", flexWrap: "wrap", alignItems: "center", alignContent: "center", justifyContent: "center", gap: "0 6px",
            background: active ? color : "transparent",
            border: `2px solid ${active ? color : theme.line}`,
            color: active ? theme.bg : theme.fg,
            fontSize: 10, letterSpacing: "0.05em", textTransform: "uppercase", whiteSpace: "nowrap",
            cursor: "pointer", borderRadius: 3, fontFamily: MONO, fontWeight: "bold",
          }}>{iconFor?.(o, active)}{labels[o]}</button>
        );
      })}
    </div>
  );
}

// The mode and difficulty bars every game starts with.
function SetupBars({ theme, mode, onMode, difficulty, onDifficulty, difficulties = DIFFICULTIES }) {
  return <>
    <SegBar label="Mode" options={MODES} labels={MODE_LABELS} value={mode} onChange={onMode} theme={theme}
      iconFor={(m, active) => <ModeIcon mode={m} active={active} />} />
    <SegBar label="Difficulty" options={difficulties} labels={DIFF_LABELS} value={difficulty} onChange={onDifficulty}
      theme={theme} colorFor={d => DIFF_COLORS[d]} iconFor={(d, active) => <LevelIcon level={DIFFICULTIES.indexOf(d) + 1} active={active} />} hidden={mode === "vs-human"} />
  </>;
}

function ActionButton({ onClick, disabled, theme, color, solid = false, children, style }) {
  const c = color || theme.on;
  return (
    <button onClick={onClick} disabled={disabled} style={{
      minHeight: 42, padding: "0 20px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 9,
      background: solid ? c : "transparent", border: `2px solid ${disabled ? theme.line : c}`,
      color: disabled ? theme.line : solid ? theme.bg : "#fff",
      fontSize: 12, letterSpacing: "0.18em", textTransform: "uppercase",
      cursor: disabled ? "default" : "pointer", borderRadius: 3,
      fontWeight: "bold", fontFamily: MONO, ...style,
    }}>{children}</button>
  );
}

const NewGameButton = ({ theme, onClick, over }) => (
  <ActionButton theme={theme} onClick={onClick}><ReplayIcon active={over} />New Game</ActionButton>
);

// "by awryLabs" credit sits in the same top-center position on every screen.
// Brand style: italic "awry" + bold "Labs", matching www.awrylabs.com.
function TopBar({ onBack, onHelp, theme }) {
  const box = {
    background: "transparent", border: `2px solid ${theme.line}`, color: "#fff",
    height: 36, fontSize: 11, fontWeight: "bold", fontFamily: MONO, cursor: "pointer", borderRadius: 3,
  };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", width: "100%", gap: 8, flexShrink: 0 }}>
      <button onClick={onBack} style={{ ...box, justifySelf: "start", padding: "0 10px", letterSpacing: "0.12em", textTransform: "uppercase", whiteSpace: "nowrap" }}>← Menu</button>
      <a href="https://www.awrylabs.com" target="_blank" rel="noopener noreferrer" style={{
        fontSize: 11, letterSpacing: "0.05em", color: theme.dim, textDecoration: "none", fontFamily: MONO, padding: "10px 0", whiteSpace: "nowrap",
      }}>by <em>awry</em><strong>Labs</strong> <span style={{ fontSize: 9 }}>↗</span></a>
      {onHelp
        ? <button onClick={onHelp} aria-label="Help" style={{ ...box, justifySelf: "end", width: 36, borderRadius: "50%", fontSize: 15 }}>?</button>
        : <span />}
    </div>
  );
}

// Tallies under the status line. items: [{ label, value, color, sub, swatch }]
function Scoreboard({ items, theme }) {
  return (
    <div style={{ display: "flex", gap: 28, justifyContent: "center" }}>
      {items.map(({ label, value, color, sub, swatch }) => (
        <div key={label} style={{ textAlign: "center" }}>
          <div style={{ fontSize: 10, color: theme.dim, letterSpacing: "0.12em", marginBottom: 2 }}>{label}</div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 18, fontWeight: "bold", color }}>
            {swatch}{value}
          </div>
          {sub && <div style={{ fontSize: 10, color: theme.dim }}>{sub}</div>}
        </div>
      ))}
    </div>
  );
}

// The end of a game, declared over the board. It waits a beat so the winning move is seen first,
// and steps aside on request so the final position can be studied.
// result: { pieces, title, detail, color, celebrate }
const GAME_OVER_DELAY = 900;
function GameOver({ theme, result, onAgain, againLabel = "Play Again", viewLabel = "See Board" }) {
  const [stage, setStage] = useState("waiting");
  const compact = useLayout().h < 700;
  useEffect(() => {
    const t = setTimeout(() => setStage("open"), GAME_OVER_DELAY);
    return () => clearTimeout(t);
  }, []);
  if (stage !== "open") return null;
  const { pieces, title, detail, color, celebrate } = result;
  const button = { padding: "0 12px", letterSpacing: "0.08em", flex: "1 1 auto" };
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 2, display: "flex", alignItems: "center", justifyContent: "center", background: `${theme.bg}99` }}>
      {celebrate && <Confetti color={color} />}
      <div className={ARRIVE} style={{
        ...ONCE, position: "relative", width: "min(360px, 94%)", maxHeight: "100%", overflowY: "auto", fontFamily: MONO,
        display: "flex", flexDirection: "column", alignItems: "center", gap: compact ? 4 : 10, padding: compact ? 8 : 16, textAlign: "center",
        background: `${theme.bg}f2`, border: `3px solid ${color}`, borderRadius: 8, boxShadow: `0 0 36px ${color}66`,
      }}>
        <Emblem pieces={pieces} color={color} celebrate={celebrate} size={compact ? 52 : 104} />
        <div style={{ fontSize: compact ? 22 : "clamp(24px, 6.5vw, 32px)", lineHeight: 1.1, fontWeight: "bold", letterSpacing: "0.06em", color, textTransform: "uppercase", textShadow: `0 0 14px ${color}88` }}>{title}</div>
        <div style={{ fontSize: 13, lineHeight: 1.4, color: "#fff" }}>{detail}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, width: "100%", marginTop: 4 }}>
          <ActionButton theme={theme} color={color} solid onClick={onAgain} style={button}>{againLabel}</ActionButton>
          <ActionButton theme={theme} onClick={() => setStage("dismissed")} style={button}>{viewLabel}</ActionButton>
        </div>
      </div>
    </div>
  );
}

// Frame shared by the four board games. Portrait stacks: bar, setup, status, board, actions.
// Wide puts the board on the left at full height and everything else in a side panel.
// The board gets whatever space is left; its SVG scales to fit, so there are no fixed sizes.
function GameShell({ theme, id, result, onAgain, title, subtitle, onBack, setup, status, statusColor, detail, scores, board, actions, note }) {
  const { wide, tight } = useLayout();
  const over = !!result;
  const gap = tight ? 7 : 12;
  const boardMin = "min(280px, 84vw)";
  return (
    <div style={{
      background: theme.bg, color: theme.fg, fontFamily: MONO, userSelect: "none", WebkitUserSelect: "none",
      minHeight: "100dvh", height: wide ? "100dvh" : undefined,
      display: "flex", flexDirection: wide ? "row" : "column", alignItems: "center", justifyContent: "center",
      gap: wide ? 24 : gap, padding: safePad(12),
    }}>
      {/* In portrait this wrapper dissolves so its children can be ordered around the board. */}
      <div style={wide
        ? { order: 2, width: "clamp(264px, 32vw, 360px)", maxHeight: "100%", overflowY: "auto", display: "flex", flexDirection: "column", alignItems: "center", gap }
        : { display: "contents" }}>
        <div style={{ order: 1, width: "100%" }}><TopBar onBack={onBack} theme={theme} /></div>
        <div style={{ order: 2, textAlign: "center" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, fontSize: 13, letterSpacing: "0.35em", color: theme.dim, textTransform: "uppercase", fontWeight: "bold" }}>
            {/* Plays once per game, then rests so it doesn't compete with the board. Loops between games. */}
            <span style={{ margin: tight ? "-5px 0" : 0 }}><GameIcon key={over} id={id} size={tight ? 24 : 34} plays={over ? undefined : 1} /></span>{title}
          </div>
          {subtitle && !tight && <div style={{ fontSize: 10, color: theme.dim, letterSpacing: "0.15em", marginTop: 3 }}>{subtitle}</div>}
        </div>
        <div style={{ order: 3, width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 6 }}>{setup}</div>
        <div style={{ order: 4, textAlign: "center" }}>
          <div aria-live="polite" style={{
            fontSize: 18, lineHeight: "24px", fontWeight: "bold", minHeight: 24, padding: "0 12px", borderRadius: 3,
            color: over ? theme.bg : statusColor, background: over ? statusColor : "transparent",
          }}>{status}</div>
          {detail !== undefined && <div style={{ fontSize: 10, color: theme.dim, letterSpacing: "0.12em", minHeight: 14 }}>{detail}</div>}
        </div>
        <div style={{ order: 5 }}><Scoreboard items={scores} theme={theme} /></div>
        <div style={{ order: 7, display: "flex", gap: 10, marginTop: 2 }}>{actions}</div>
        <div style={{ order: 8, fontSize: 10, color: theme.dim, letterSpacing: "0.08em", textAlign: "center" }}>{note}</div>
      </div>
      <div style={wide
        ? { order: 1, flex: "1 1 0", height: "100%", position: "relative", minWidth: 0, maxWidth: 760, maxHeight: 760, margin: "auto 0" }
        : { order: 6, flex: "1 1 0", width: "100%", maxWidth: 760, minHeight: boardMin, position: "relative" }}>
        {board}
        {over && <GameOver theme={theme} result={result} onAgain={onAgain} />}
      </div>
    </div>
  );
}

// An SVG that fills its slot in the shell and letterboxes itself.
function BoardSvg({ w, h, children, ...rest }) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} {...rest}>
      {children}
    </svg>
  );
}

// Props that make one SVG shape on a board playable by pointer, keyboard and screen reader.
const tapTarget = (label, enabled, onTap) => ({
  role: "button", "aria-label": label, "aria-disabled": !enabled, tabIndex: enabled ? 0 : -1, onClick: onTap,
  onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } },
});

// ═══════════════════════════════════════════════════════════════════════════════
// TIC TAC TOE
// ═══════════════════════════════════════════════════════════════════════════════

const TTT_LINES = [
  [0,1,2],[3,4,5],[6,7,8],
  [0,3,6],[1,4,7],[2,5,8],
  [0,4,8],[2,4,6]
];

function tttCheckWinner(squares) {
  for (let [a,b,c] of TTT_LINES) {
    if (squares[a] && squares[a] === squares[b] && squares[a] === squares[c])
      return { winner: squares[a], line: [a,b,c] };
  }
  if (squares.every(Boolean)) return { winner: "draw", line: [] };
  return null;
}

function tttRandomEmpty(squares) {
  return pick(squares.map((v,i) => v === null ? i : null).filter(i => i !== null));
}

function tttFindThreat(squares, mark) {
  for (let [a,b,c] of TTT_LINES) {
    const vals = [squares[a], squares[b], squares[c]];
    if (vals.filter(v => v === mark).length === 2 && vals.includes(null))
      return [a,b,c][vals.indexOf(null)];
  }
  return null;
}

function tttMinimax(squares, isMaximizing, depth = 0) {
  const result = tttCheckWinner(squares);
  if (result) {
    if (result.winner === "O") return 10 - depth;
    if (result.winner === "X") return depth - 10;
    return 0;
  }
  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (!squares[i]) {
        const next = [...squares]; next[i] = "O";
        best = Math.max(best, tttMinimax(next, false, depth + 1));
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (!squares[i]) {
        const next = [...squares]; next[i] = "X";
        best = Math.min(best, tttMinimax(next, true, depth + 1));
      }
    }
    return best;
  }
}

function tttGetMinimaxMove(squares, mark) {
  const isMax = mark === "O";
  let bestVal = isMax ? -Infinity : Infinity, bestIdx = -1;
  for (let i = 0; i < 9; i++) {
    if (!squares[i]) {
      const next = [...squares]; next[i] = mark;
      const val = tttMinimax(next, !isMax, 1);
      if (isMax ? val > bestVal : val < bestVal) { bestVal = val; bestIdx = i; }
    }
  }
  return bestIdx;
}

function tttGetCpuMove(squares, mark, difficulty) {
  const opp = mark === "O" ? "X" : "O";
  const win = tttFindThreat(squares, mark);
  const block = tttFindThreat(squares, opp);
  if (difficulty === "easy") {
    if ((win !== null || block !== null) && Math.random() < 0.1) return win !== null ? win : block;
    return tttRandomEmpty(squares);
  }
  if (difficulty === "medium") {
    if (win !== null) return win;
    if (block !== null) return block;
    if (Math.random() < 0.5) {
      if (!squares[4]) return 4;
      const corners = [0,2,6,8].filter(i => !squares[i]);
      if (corners.length) return pick(corners);
    }
    return tttRandomEmpty(squares);
  }
  if (difficulty === "hard") {
    if (win !== null) return win;
    if (block !== null) return block;
    if (!squares[4]) return 4;
    const corners = [0,2,6,8].filter(i => !squares[i]);
    if (corners.length) return pick(corners);
    return tttRandomEmpty(squares);
  }
  return tttGetMinimaxMove(squares, mark);
}

function TicTacToe({ onBack }) {
  const [mode, setMode] = useState("vs-cpu");
  const [difficulty, setDifficulty] = useState("hard");
  const [squares, setSquares] = useState(Array(9).fill(null));
  const [xIsNext, setXIsNext] = useState(true);
  const [playerGoesFirst, setPlayerGoesFirst] = useState(true);
  const [scores, setScores] = useState({ X: 0, O: 0, draw: 0 });
  const [flash, setFlash] = useState(null);
  const scoredRef = useRef(false);

  const result = tttCheckWinner(squares);
  const isCpuTurn = !result && (mode === "cpu-cpu" || (mode === "vs-cpu" && !xIsNext));

  useEffect(() => {
    if (result && !scoredRef.current) {
      scoredRef.current = true;
      setScores(s => ({ ...s, [result.winner]: s[result.winner] + 1 }));
    }
  }, [result]);

  useEffect(() => {
    if (!isCpuTurn) return;
    const mark = xIsNext ? "X" : "O";
    const timer = setTimeout(() => {
      const idx = tttGetCpuMove(squares, mark, difficulty);
      const next = [...squares]; next[idx] = mark;
      setSquares(next); setXIsNext(v => !v);
      setFlash(idx); setTimeout(() => setFlash(null), 400);
    }, mode === "cpu-cpu" ? 700 : 450);
    return () => clearTimeout(timer);
  }, [squares, xIsNext, isCpuTurn, mode, difficulty]);

  function handleClick(i) {
    if (isCpuTurn || squares[i] || result || mode === "cpu-cpu") return;
    const next = [...squares]; next[i] = xIsNext ? "X" : "O";
    setSquares(next); setXIsNext(v => !v);
  }

  function resetGame(pf = playerGoesFirst) {
    scoredRef.current = false;
    setSquares(Array(9).fill(null));
    setXIsNext(mode === "vs-cpu" ? pf : true);
    setFlash(null);
  }

  function handleNewGame() {
    const next = !playerGoesFirst; setPlayerGoesFirst(next); resetGame(next);
  }

  function changeMode(m) {
    setMode(m); setScores({ X: 0, O: 0, draw: 0 });
    setPlayerGoesFirst(true); resetGame(true);
  }

  const [xLabel, oLabel] = PLAYER_LABELS[mode];
  const turnLabel = xIsNext ? xLabel : oLabel;
  const statusText = result
    ? result.winner === "draw" ? "Draw." : `${result.winner === "X" ? xLabel : oLabel} wins!`
    : `${turnLabel}'s move`;
  const statusColor = result
    ? result.winner === "draw" ? "#888" : result.winner === "X" ? "#4ade80" : "#f87171"
    : "#e8e8e8";

  const theme = THEMES.ttt;
  const CELL = 100, GAP = 8;
  const span = CELL * 3 + GAP * 2;
  const canPlay = !isCpuTurn && !result && mode !== "cpu-cpu";

  return (
    <GameShell theme={theme} id="ttt" onAgain={handleNewGame} result={result && {
        ...(result.winner === "draw" ? { pieces: ["X", "O"], title: "Draw", detail: "The board is full. Nobody wins." }
          : { pieces: [result.winner], title: statusText, detail: "Three in a row" }),
        color: result.winner === "draw" ? "#cccccc" : statusColor, celebrate: result.winner !== "draw" && !(mode === "vs-cpu" && result.winner === "O"),
      }} title="Tic-Tac-Toe" onBack={onBack}
      setup={<SetupBars theme={theme} mode={mode} onMode={changeMode} difficulty={difficulty}
        onDifficulty={d => { setDifficulty(d); resetGame(); }} />}
      status={statusText} statusColor={statusColor}
      detail={mode === "vs-cpu" && !result ? (playerGoesFirst ? "PLAYER goes first" : "CPU goes first") : ""}
      scores={[
        { label: xLabel, value: scores.X, color: "#4ade80" },
        { label: "DRAW", value: scores.draw, color: theme.dim },
        { label: oLabel, value: scores.O, color: "#f87171" },
      ]}
      actions={<NewGameButton theme={theme} onClick={handleNewGame} over={!!result} />}
      note={<>X = {xLabel} &nbsp;·&nbsp; O = {oLabel}</>}
      board={
        <BoardSvg w={span} h={span}>
          {squares.map((val, i) => {
            const x = (i % 3) * (CELL + GAP), y = Math.floor(i / 3) * (CELL + GAP);
            const color = val === "X" ? "#4ade80" : "#f87171";
            const isWin = !!result?.line.includes(i);
            return (
              <g key={i} {...tapTarget(`Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}, ${val || "empty"}`, canPlay && !val, () => handleClick(i))} style={{ cursor: canPlay && !val ? "pointer" : "default" }}>
                <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={7}
                  fill={isWin ? color : flash === i ? "#ffffff" : "#1a1a1a"} fillOpacity={isWin ? 0.18 : flash === i ? 0.12 : 1}
                  stroke={isWin ? color : "#3a3a3a"} strokeWidth={2} />
                {val === "X" && <path d={`M${x + 30} ${y + 30}l40 40m0 -40l-40 40`} stroke={color} strokeWidth={9} strokeLinecap="round" />}
                {val === "O" && <circle cx={x + CELL / 2} cy={y + CELL / 2} r={22} fill="none" stroke={color} strokeWidth={9} />}
              </g>
            );
          })}
          {result?.line.length > 0 && (() => {
            const mid = i => [(i % 3) * (CELL + GAP) + CELL / 2, Math.floor(i / 3) * (CELL + GAP) + CELL / 2];
            const [a, b] = [mid(result.line[0]), mid(result.line[2])], reach = k => (b[k] - a[k]) * 0.16;
            return <WinLine width={8} d={`M${a[0] - reach(0)} ${a[1] - reach(1)}L${b[0] + reach(0)} ${b[1] + reach(1)}`} />;
          })()}
        </BoardSvg>
      } />
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONNECT 4
// ═══════════════════════════════════════════════════════════════════════════════

const C4_ROWS = 6, C4_COLS = 7, C4_EMPTY = null;
const C4_CELL = 44, C4_PAD = 6;
const C4_COLORS = {
  R: { fill: "#ef4444", glow: "rgba(239,68,68,0.5)", shine: "#fca5a5" },
  Y: { fill: "#eab308", glow: "rgba(234,179,8,0.5)", shine: "#fde68a" },
};

function c4MakeBoard() {
  return Array(C4_ROWS).fill(null).map(() => Array(C4_COLS).fill(C4_EMPTY));
}

function c4CheckWinner(board) {
  const lines = [];
  for (let r = 0; r < C4_ROWS; r++)
    for (let c = 0; c <= C4_COLS - 4; c++) {
      const val = board[r][c];
      if (val && val === board[r][c+1] && val === board[r][c+2] && val === board[r][c+3])
        lines.push({ winner: val, cells: [[r,c],[r,c+1],[r,c+2],[r,c+3]] });
    }
  for (let r = 0; r <= C4_ROWS - 4; r++)
    for (let c = 0; c < C4_COLS; c++) {
      const val = board[r][c];
      if (val && val === board[r+1][c] && val === board[r+2][c] && val === board[r+3][c])
        lines.push({ winner: val, cells: [[r,c],[r+1,c],[r+2,c],[r+3,c]] });
    }
  for (let r = 0; r <= C4_ROWS - 4; r++)
    for (let c = 0; c <= C4_COLS - 4; c++) {
      const val = board[r][c];
      if (val && val === board[r+1][c+1] && val === board[r+2][c+2] && val === board[r+3][c+3])
        lines.push({ winner: val, cells: [[r,c],[r+1,c+1],[r+2,c+2],[r+3,c+3]] });
    }
  for (let r = 0; r <= C4_ROWS - 4; r++)
    for (let c = 3; c < C4_COLS; c++) {
      const val = board[r][c];
      if (val && val === board[r+1][c-1] && val === board[r+2][c-2] && val === board[r+3][c-3])
        lines.push({ winner: val, cells: [[r,c],[r+1,c-1],[r+2,c-2],[r+3,c-3]] });
    }
  if (lines.length > 0) {
    const winner = lines[0].winner;
    const seen = new Set();
    const cells = lines.flatMap(l => l.cells).filter(([r,c]) => {
      const key = `${r},${c}`; if (seen.has(key)) return false; seen.add(key); return true;
    });
    return { winner, cells };
  }
  if (board[0].every(v => v !== C4_EMPTY)) return { winner: "draw", cells: [] };
  return null;
}

function c4GetRow(board, col) {
  for (let r = C4_ROWS - 1; r >= 0; r--)
    if (board[r][col] === C4_EMPTY) return r;
  return -1;
}

const C4_COL_ORDER = [3,2,4,1,5,0,6];

function c4ValidCols(board) {
  return C4_COL_ORDER.filter(c => c4GetRow(board, c) !== -1);
}

function c4Apply(board, col, mark) {
  const r = c4GetRow(board, col); if (r === -1) return null;
  const next = board.map(row => [...row]); next[r][col] = mark; return next;
}

// Outcome for myMark with best play, looking `depth` moves ahead. The same position comes up by
// many move orders, so results are kept in `memo`, which lasts for one search.
function c4Evaluate(board, myMark, turn, depth, memo) {
  const key = depth + board.map(row => row.map(v => v || ".").join("")).join("");
  if (memo.has(key)) return memo.get(key);
  const settle = outcome => { memo.set(key, outcome); return outcome; };

  const res = c4CheckWinner(board);
  if (res) return settle(res.winner === "draw" ? "draw" : res.winner === myMark ? "win" : "loss");
  if (depth === 0) return settle("draw");

  // Each side stops at its best result and otherwise settles for a draw if there is one.
  const mine = turn === myMark, opp = turn === "R" ? "Y" : "R";
  const goal = mine ? "win" : "loss";
  let best = mine ? "loss" : "win";
  for (const c of c4ValidCols(board)) {
    const outcome = c4Evaluate(c4Apply(board, c, turn), myMark, opp, depth - 1, memo);
    if (outcome === goal) return settle(goal);
    if (outcome === "draw") best = "draw";
  }
  return settle(best);
}

function c4CountLeaves(board, myMark, turn, depth) {
  const res = c4CheckWinner(board);
  if (res) {
    if (res.winner === myMark) return { wins: 1, draws: 0, losses: 0 };
    if (res.winner === "draw") return { wins: 0, draws: 1, losses: 0 };
    return { wins: 0, draws: 0, losses: 1 };
  }
  if (depth === 0) return { wins: 0, draws: 1, losses: 0 };
  const opp = turn === "R" ? "Y" : "R";
  let wins = 0, draws = 0, losses = 0;
  for (const c of c4ValidCols(board)) {
    const r = c4CountLeaves(c4Apply(board, c, turn), myMark, opp, depth - 1);
    wins += r.wins; draws += r.draws; losses += r.losses;
  }
  return { wins, draws, losses };
}

function c4GetBestCol(board, mark, depth) {
  const opp = mark === "R" ? "Y" : "R";
  const cols = c4ValidCols(board);
  if (!cols.length) return null;
  for (const c of cols) { if (c4CheckWinner(c4Apply(board, c, mark))?.winner === mark) return c; }
  for (const c of cols) { if (c4CheckWinner(c4Apply(board, c, opp))?.winner === opp) return c; }
  const memo = new Map();
  const evaluated = cols.map(c => {
    const next = c4Apply(board, c, mark);
    const outcome = c4Evaluate(next, mark, opp, depth - 1, memo);
    const { wins, draws, losses } = c4CountLeaves(next, mark, opp, Math.min(depth - 1, 3));
    return { c, outcome, rate: wins / (wins + draws + losses) };
  });
  const safe = evaluated.filter(x => x.outcome !== "loss");
  const pool = safe.length ? safe : evaluated;
  const best = Math.max(...pool.map(x => x.rate));
  return pick(pool.filter(x => x.rate === best)).c;
}

function c4GetCpuMove(board, mark, difficulty) {
  const cols = c4ValidCols(board);
  if (!cols.length) return null;
  if (difficulty === "easy") {
    if (Math.random() < 0.5) return pick(cols);
    return c4GetBestCol(board, mark, 2);
  }
  if (difficulty === "medium") return c4GetBestCol(board, mark, 4);
  if (difficulty === "hard")   return c4GetBestCol(board, mark, 6);
  return c4GetBestCol(board, mark, 8);
}

function Connect4({ onBack }) {
  const [mode, setMode] = useState("vs-cpu");
  const [difficulty, setDifficulty] = useState("hard");
  const [board, setBoard] = useState(c4MakeBoard());
  const [currentMark, setCurrentMark] = useState("R");
  const [scores, setScores] = useState({ R: 0, Y: 0, draw: 0 });
  const [result, setResult] = useState(null);
  const [hoverCol, setHoverCol] = useState(null);
  const [animating, setAnimating] = useState(false);
  const [dropping, setDropping] = useState(null);
  const [playerGoesFirst, setPlayerGoesFirst] = useState(true);
  const scoredRef = useRef(false);
  const boardRef = useRef(board);
  boardRef.current = board;
  const frameRef = useRef(0);   // the falling piece's next frame, so a reset can stop it
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  const isCpuTurn = !result && !animating && (mode === "cpu-cpu" || (mode === "vs-cpu" && currentMark === "Y"));

  function dropPiece(col, mark, currentBoard, onComplete) {
    const row = c4GetRow(currentBoard, col); if (row === -1) return;
    setAnimating(true);
    const duration = 80 + (row + 1) * 60;
    const start = performance.now();
    function animate(now) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = progress < 1 ? progress * progress : 1;
      setDropping({ col, row, mark, progress: eased });
      if (progress < 1) frameRef.current = requestAnimationFrame(animate);
      else { setDropping(null); setAnimating(false); onComplete(row); }
    }
    frameRef.current = requestAnimationFrame(animate);
  }

  function commitMove(col, mark, currentBoard) {
    if (animating) return;
    const row = c4GetRow(currentBoard, col); if (row === -1) return;
    dropPiece(col, mark, currentBoard, landRow => {
      const next = currentBoard.map(r => [...r]); next[landRow][col] = mark;
      setBoard(next);
      const res = c4CheckWinner(next);
      if (res && !scoredRef.current) {
        scoredRef.current = true; setResult(res);
        setScores(s => ({ ...s, [res.winner]: s[res.winner] + 1 }));
      } else if (!res) setCurrentMark(mark === "R" ? "Y" : "R");
    });
  }

  useEffect(() => {
    if (!isCpuTurn) return;
    const timer = setTimeout(() => {
      const col = c4GetCpuMove(boardRef.current, currentMark, difficulty);
      if (col !== null) commitMove(col, currentMark, boardRef.current);
    }, mode === "cpu-cpu" ? 800 : 500);
    return () => clearTimeout(timer);
  }, [isCpuTurn, currentMark, difficulty, mode]);

  function handleColClick(col) {
    if (animating || result || isCpuTurn || mode === "cpu-cpu") return;
    if (c4GetRow(board, col) === -1) return;
    commitMove(col, currentMark, board);
  }

  function resetGame(pf = playerGoesFirst) {
    cancelAnimationFrame(frameRef.current);
    scoredRef.current = false; setBoard(c4MakeBoard()); setResult(null);
    setDropping(null); setAnimating(false); setHoverCol(null);
    setCurrentMark(mode === "vs-cpu" && !pf ? "Y" : "R");
  }

  function handleNewGame() { const n = !playerGoesFirst; setPlayerGoesFirst(n); resetGame(n); }

  function changeMode(m) {
    setMode(m); setScores({ R: 0, Y: 0, draw: 0 });
    setPlayerGoesFirst(true); resetGame(true);
  }

  const [rLabel, yLabel] = PLAYER_LABELS[mode];
  const turnLabel = currentMark === "R" ? rLabel : yLabel;
  const turnColor = currentMark === "R" ? C4_COLORS.R.fill : C4_COLORS.Y.fill;
  const statusText = result
    ? result.winner === "draw" ? "Draw!" : `${result.winner === "R" ? rLabel : yLabel} wins!`
    : animating ? "" : `${turnLabel}'s turn`;
  const statusColor = result
    ? result.winner === "draw" ? "#888" : result.winner === "R" ? C4_COLORS.R.fill : C4_COLORS.Y.fill
    : turnColor;
  const theme = THEMES.c4;
  const canPlay = !result && !isCpuTurn && mode !== "cpu-cpu";
  const winCells = new Set((result?.cells || []).map(([r,c]) => `${r},${c}`));
  const colLabel = c => {
    const stack = board.map(row => row[c]).filter(Boolean).reverse().map(v => (v === "R" ? "red" : "yellow"));
    return `Column ${c + 1}, ${stack.length ? `from bottom: ${stack.join(", ")}` : "empty"}`;
  };
  const boardW = C4_COLS * C4_CELL + C4_PAD * 2;
  const boardH = C4_ROWS * C4_CELL + C4_PAD * 2;
  const top = C4_CELL;                        // launch row above the board
  const radius = C4_CELL / 2 - 6;
  const colX = c => C4_PAD + c * C4_CELL + C4_CELL / 2;
  const rowY = r => top + C4_PAD + r * C4_CELL + C4_CELL / 2;
  const piece = (cx, cy, mark, opacity = 1) => (
    <g opacity={opacity} style={{ pointerEvents: "none" }}>
      <circle cx={cx} cy={cy} r={radius} fill={C4_COLORS[mark].fill} />
      <ellipse cx={cx - radius * 0.2} cy={cy - radius * 0.25} rx={radius * 0.35} ry={radius * 0.22} fill={C4_COLORS[mark].shine} opacity={0.5} />
    </g>
  );

  return (
    <GameShell theme={theme} id="c4" onAgain={handleNewGame} result={result && {
        ...(result.winner === "draw" ? { pieces: ["R", "Y"], title: "Draw", detail: "The board is full. Nobody wins." }
          : { pieces: [result.winner], title: statusText, detail: `${result.winner === "R" ? "Red" : "Yellow"} connects four` }),
        color: result.winner === "draw" ? "#cccccc" : statusColor, celebrate: result.winner !== "draw" && !(mode === "vs-cpu" && result.winner === "Y"),
      }} title="Connect Four" onBack={onBack}
      setup={<SetupBars theme={theme} mode={mode} onMode={changeMode} difficulty={difficulty}
        onDifficulty={d => { setDifficulty(d); resetGame(); }} />}
      status={statusText} statusColor={statusColor}
      detail={mode === "vs-cpu" && !result ? (playerGoesFirst ? "PLAYER goes first" : "CPU goes first") : ""}
      scores={[
        { label: rLabel, value: scores.R, color: C4_COLORS.R.fill },
        { label: "DRAW", value: scores.draw, color: theme.dim },
        { label: yLabel, value: scores.Y, color: C4_COLORS.Y.fill },
      ]}
      actions={<NewGameButton theme={theme} onClick={handleNewGame} over={!!result} />}
      note={<>{rLabel} = RED &nbsp;·&nbsp; {yLabel} = YELLOW</>}
      board={
        <BoardSvg w={boardW} h={top + boardH} onMouseLeave={() => setHoverCol(null)}>
          <rect x={0} y={top} width={boardW} height={boardH} rx={12} fill="#12264a" />
          {board.map((row, r) => row.map((val, c) => {
            const isWin = winCells.has(`${r},${c}`);
            return (
              <g key={`${r},${c}`}>
                <circle cx={colX(c)} cy={rowY(r)} r={radius + 1.5} fill="#050b16" />
                {val && piece(colX(c), rowY(r), val)}
                {isWin && (
                  <circle cx={colX(c)} cy={rowY(r)} r={radius + 1} fill="none" stroke="#fff" strokeWidth={2.5}>
                    <animate attributeName="opacity" values="1;0.25;1" dur="1s" repeatCount="indefinite" />
                  </circle>
                )}
              </g>
            );
          }))}
          {hoverCol !== null && canPlay && !animating && c4GetRow(board, hoverCol) !== -1 && <>
            <rect x={C4_PAD + hoverCol * C4_CELL} y={top + C4_PAD} width={C4_CELL} height={C4_ROWS * C4_CELL} rx={4} fill="#fff" opacity={0.05} />
            {piece(colX(hoverCol), top / 2, currentMark, 0.5)}
          </>}
          {dropping && piece(colX(dropping.col), top / 2 + (rowY(dropping.row) - top / 2) * dropping.progress, dropping.mark)}
          {/* Whole-column tap targets, including the launch row */}
          {Array.from({ length: C4_COLS }, (_, c) => (
            <rect key={c} x={C4_PAD + c * C4_CELL} y={0} width={C4_CELL} height={top + boardH} fill="transparent"
              style={{ cursor: canPlay && c4GetRow(board, c) !== -1 ? "pointer" : "default" }}
              onPointerEnter={e => { if (e.pointerType === "mouse") setHoverCol(c); }}
              {...tapTarget(colLabel(c), canPlay && c4GetRow(board, c) !== -1, () => handleColClick(c))} />
          ))}
        </BoardSvg>
      } />
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// DOTS AND BOXES
// ═══════════════════════════════════════════════════════════════════════════════

const DAB_SIZES = [4, 6, 8];
const DAB_P1 = "#ff5c5c";
const DAB_P2 = "#3fa0ff";
const DAB_DOT = "#f4e8cb";
const DAB_OPEN = "#75684f";   // an edge nobody has drawn yet
const DAB_CELL = 40;
const DAB_MARGIN = 24;
const DAB_DOT_R = 4.5;
const dab_color = player => (player === "P1" ? DAB_P1 : DAB_P2);

// Edges and boxes hold the player who drew or closed them, or null/false.
function dab_makeState(N) {
  return {
    h: Array(N + 1).fill(null).map(() => Array(N).fill(false)),
    v: Array(N).fill(null).map(() => Array(N + 1).fill(false)),
    boxes: Array(N).fill(null).map(() => Array(N).fill(null)),
    turn: "P1", scores: { P1: 0, P2: 0 }, done: false, lastMove: null,
  };
}

function dab_clone(s) {
  return {
    h: s.h.map(r => [...r]), v: s.v.map(r => [...r]),
    boxes: s.boxes.map(r => [...r]),
    turn: s.turn, scores: { ...s.scores }, done: s.done, lastMove: s.lastMove,
  };
}

function dab_checkBoxes(h, v, N) {
  const closed = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if (h[r][c] && h[r+1][c] && v[r][c] && v[r][c+1]) closed.push([r, c]);
  return closed;
}

function dab_apply(state, move, N) {
  const s = dab_clone(state);
  const { type, r, c } = move;
  s.lastMove = move;
  s[type][r][c] = s.turn;
  const allClosed = dab_checkBoxes(s.h, s.v, N);
  let newlyClosed = 0;
  for (const [br, bc] of allClosed) {
    if (!s.boxes[br][bc]) { s.boxes[br][bc] = s.turn; s.scores[s.turn]++; newlyClosed++; }
  }
  if (newlyClosed === 0) s.turn = s.turn === "P1" ? "P2" : "P1";
  if (s.scores.P1 + s.scores.P2 === N * N) s.done = true;
  return s;
}

function dab_legal(state, N) {
  const moves = [];
  for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) if (!state.h[r][c]) moves.push({ type: "h", r, c });
  for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) if (!state.v[r][c]) moves.push({ type: "v", r, c });
  return moves;
}

function dab_boxEdges(h, v, r, c) {
  return (h[r][c]?1:0)+(h[r+1][c]?1:0)+(v[r][c]?1:0)+(v[r][c+1]?1:0);
}

function dab_heuristic(state, N, mark) {
  const opp = mark === "P1" ? "P2" : "P1";
  let score = (state.scores[mark] - state.scores[opp]) * 100;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (state.boxes[r][c]) continue;
    const e = dab_boxEdges(state.h, state.v, r, c);
    if (e === 3) score += state.turn === mark ? 2 : -8;
    if (e === 2) score -= 1;
    if (e <= 1) { const dr = Math.abs(r-(N-1)/2), dc = Math.abs(c-(N-1)/2); score += (N-dr-dc)*0.05; }
  }
  score += Math.random() * 0.4 - 0.2;
  return score;
}

function dab_classify(state, N) {
  const moves = dab_legal(state, N);
  const wins = [], safe = [], risky = [];
  for (const m of moves) {
    const next = dab_apply(state, m, N);
    const gained = next.scores[state.turn] - state.scores[state.turn];
    if (gained > 0) { wins.push(m); continue; }
    let gifts = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
      if (!next.boxes[r][c] && dab_boxEdges(next.h, next.v, r, c) === 3) gifts++;
    if (gifts > 0) risky.push(m); else safe.push(m);
  }
  return { wins, safe, risky };
}

function dab_minimax(state, N, mark, depth, alpha, beta) {
  if (state.done) return (state.scores[mark] - state.scores[mark === "P1" ? "P2" : "P1"]) * 100;
  if (depth === 0) return dab_heuristic(state, N, mark);
  const moves = dab_legal(state, N);
  const isMyTurn = state.turn === mark;
  if (isMyTurn) {
    let best = -Infinity;
    for (const m of moves) {
      const score = dab_minimax(dab_apply(state, m, N), N, mark, depth-1, alpha, beta);
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const score = dab_minimax(dab_apply(state, m, N), N, mark, depth-1, alpha, beta);
      if (score < best) best = score;
      if (best < beta) beta = best;
      if (alpha >= beta) break;
    }
    return best;
  }
}

const DAB_BUDGET = { hard: 3000, impossible: 6000 };   // thinking time in ms

function dab_bestAmong(scored) {
  const best = Math.max(...scored.map(x => x.score));
  return pick(scored.filter(x => x.score === best)).move;
}

function dab_getCpuMove(state, N, mark, difficulty) {
  const moves = dab_legal(state, N);
  if (!moves.length) return null;
  if (difficulty === "easy") {
    if (Math.random() < 0.5) return pick(moves);
    const { wins } = dab_classify(state, N);
    return pick(wins.length ? wins : moves);
  }
  if (difficulty === "medium") {
    const { wins, safe, risky } = dab_classify(state, N);
    if (wins.length) return pick(wins);
    if (safe.length) return pick(safe);
    return dab_bestAmong(risky.map(m => ({ move: m, score: dab_heuristic(dab_apply(state,m,N), N, mark) })));
  }
  const deadline = performance.now() + DAB_BUDGET[difficulty];
  const { wins, safe, risky } = dab_classify(state, N);
  if (wins.length) return dab_bestAmong(wins.map(m => ({ move: m, score: dab_minimax(dab_apply(state,m,N), N, mark, 1, -Infinity, Infinity) })));
  const candidates = safe.length ? safe : risky;
  let bestMove = dab_bestAmong(candidates.map(m => ({ move: m, score: dab_minimax(dab_apply(state,m,N), N, mark, 1, -Infinity, Infinity) })));
  for (let depth = 2; depth <= 12; depth++) {
    if (performance.now() >= deadline) break;
    const scored = []; let timedOut = false;
    for (const m of candidates) {
      if (performance.now() >= deadline) { timedOut = true; break; }
      scored.push({ move: m, score: dab_minimax(dab_apply(state,m,N), N, mark, depth, -Infinity, Infinity) });
    }
    if (!timedOut) bestMove = dab_bestAmong(scored);
  }
  return bestMove;
}

function DotsAndBoxes({ onBack }) {
  const [N, setN] = useState(4);
  const [mode, setMode] = useState("vs-cpu");
  const [difficulty, setDifficulty] = useState("hard");
  const [gameState, setGameState] = useState(() => dab_makeState(4));
  const [hover, setHover] = useState(null);
  const [matchScores, setMatchScores] = useState({ P1: 0, P2: 0 });
  const stateRef = useRef(gameState);
  stateRef.current = gameState;

  const isCpuTurn = !gameState.done && (mode === "cpu-cpu" || (mode === "vs-cpu" && gameState.turn === "P2"));

  useEffect(() => {
    if (!isCpuTurn) return;
    let live = true;   // a reset or exit can land after the timer has fired
    const t = setTimeout(() => {
      requestAnimationFrame(() => setTimeout(() => {
        if (!live) return;
        const s = stateRef.current;
        const move = dab_getCpuMove(s, N, s.turn, difficulty);
        if (move) setGameState(dab_apply(s, move, N));
      }, 0));
    }, 50);
    return () => { live = false; clearTimeout(t); };
  }, [gameState, isCpuTurn, N, difficulty, mode]);

  useEffect(() => {
    if (gameState.done) {
      const { P1, P2 } = gameState.scores;
      if (P1 > P2) setMatchScores(s => ({ ...s, P1: s.P1+1 }));
      else if (P2 > P1) setMatchScores(s => ({ ...s, P2: s.P2+1 }));
    }
  }, [gameState.done]);

  function handleEdgeClick(type, r, c) {
    if (isCpuTurn || gameState.done || mode === "cpu-cpu") return;
    const edge = type === "h" ? gameState.h[r][c] : gameState.v[r][c];
    if (edge) return;
    setGameState(dab_apply(gameState, { type, r, c }, N));
  }

  function newGame(n = N) { setGameState(dab_makeState(n)); setHover(null); }
  function changeN(n) { setN(n); setMatchScores({ P1: 0, P2: 0 }); newGame(n); }
  function changeMode(m) { setMode(m); setMatchScores({ P1: 0, P2: 0 }); newGame(); }

  const [p1Label, p2Label] = PLAYER_LABELS[mode];
  const winner = gameState.done ? (gameState.scores.P1 > gameState.scores.P2 ? "P1" : gameState.scores.P2 > gameState.scores.P1 ? "P2" : "draw") : null;
  const statusText = gameState.done ? (winner === "draw" ? "Draw!" : `${winner === "P1" ? p1Label : p2Label} wins!`) : `${gameState.turn === "P1" ? p1Label : p2Label}'s turn`;
  const statusColor = gameState.done ? (winner === "draw" ? "#888" : dab_color(winner)) : dab_color(gameState.turn);
  const theme = THEMES.dab;
  const span = N * DAB_CELL + DAB_MARGIN * 2;
  const at = i => DAB_MARGIN + i * DAB_CELL;
  const canPlay = !isCpuTurn && !gameState.done && mode !== "cpu-cpu";
  const half = DAB_CELL / 2;

  // One edge: a diamond tap target reaching the neighbouring cell centres (so targets tile the
  // board without overlapping and are as large as they can be), plus the visible line.
  function renderEdge(type, r, c) {
    const isH = type === "h";
    const owner = gameState[type][r][c], placed = !!owner;
    const lm = gameState.lastMove;
    const isLast = lm?.type === type && lm.r === r && lm.c === c;
    const isHover = hover?.type === type && hover.r === r && hover.c === c;
    const canClick = !placed && canPlay;
    const x = at(c), y = at(r), inset = DAB_DOT_R + 2;
    const target = isH
      ? `${x},${y} ${x + half},${y - half} ${x + DAB_CELL},${y} ${x + half},${y + half}`
      : `${x},${y} ${x + half},${y + half} ${x},${y + DAB_CELL} ${x - half},${y + half}`;
    const line = isH
      ? { x1: x + inset, y1: y, x2: x + DAB_CELL - inset, y2: y }
      : { x1: x, y1: y + inset, x2: x, y2: y + DAB_CELL - inset };
    return (
      <g key={`${type}-${r}-${c}`}>
        <polygon points={target} fill="transparent" style={{ cursor: canClick ? "pointer" : "default" }}
          onMouseEnter={() => canClick && setHover({ type, r, c })} onMouseLeave={() => setHover(null)}
          {...tapTarget(`${isH ? "Horizontal" : "Vertical"} edge, row ${r + 1}, column ${c + 1}, ${placed ? "drawn" : "open"}`, canClick, () => handleEdgeClick(type, r, c))} />
        {/* Drawn edges keep their player's color and are solid; open ones are thin and dotted. */}
        <line {...line} strokeLinecap="round" style={{ pointerEvents: "none" }}
          stroke={placed ? dab_color(owner) : isHover ? dab_color(gameState.turn) : DAB_OPEN}
          strokeWidth={placed ? 5 : isHover ? 4 : 1.5} strokeDasharray={placed || isHover ? undefined : "0.1 4.6"} opacity={isHover && !placed ? 0.6 : 1} />
        {isLast && <line {...line} stroke="#fff" strokeWidth={1.6} strokeLinecap="round" style={{ pointerEvents: "none" }} />}
      </g>
    );
  }

  return (
    <GameShell theme={theme} id="dab" onAgain={() => newGame()} result={winner && {
        ...(winner === "draw" ? { pieces: ["P1", "P2"], title: "Draw", detail: `${gameState.scores.P1} boxes each` }
          : { pieces: [winner], title: statusText, detail: `${Math.max(gameState.scores.P1, gameState.scores.P2)} boxes to ${Math.min(gameState.scores.P1, gameState.scores.P2)}` }),
        color: winner === "draw" ? "#cccccc" : statusColor, celebrate: winner !== "draw" && !(mode === "vs-cpu" && winner === "P2"),
      }} title="Dots & Boxes" subtitle="Édouard Lucas · 1889" onBack={onBack}
      setup={<>
        <SetupBars theme={theme} mode={mode} onMode={changeMode} difficulty={difficulty}
          onDifficulty={d => { setDifficulty(d); newGame(); }} />
        <SegBar label="Grid size" options={DAB_SIZES} labels={{ 4: "4×4", 6: "6×6", 8: "8×8" }} value={N} onChange={changeN} theme={theme} />
      </>}
      status={isCpuTurn ? <Thinking /> : statusText} statusColor={isCpuTurn ? theme.dim : statusColor}
      scores={[["P1", p1Label, DAB_P1], ["P2", p2Label, DAB_P2]].map(([key, label, color]) => (
        { label, value: gameState.scores[key], color, sub: `${matchScores[key]} won` }))}
      actions={<NewGameButton theme={theme} onClick={() => newGame()} over={gameState.done} />}
      note={<>{p1Label} = RED &nbsp;·&nbsp; {p2Label} = BLUE</>}
      board={
        <BoardSvg w={span} h={span} onMouseLeave={() => setHover(null)}>
          {gameState.boxes.map((row, r) => row.map((owner, c) => owner && (
            <g key={`box-${r}-${c}`}>
              <rect x={at(c) + 1} y={at(r) + 1} width={DAB_CELL - 2} height={DAB_CELL - 2} fill={dab_color(owner)} opacity={0.45} />
              <text x={at(c) + half} y={at(r) + half + 4} textAnchor="middle" fontSize={15} fontFamily={MONO} fontWeight="bold"
                fill="#fff">
                {mode === "vs-cpu" ? (owner === "P1" ? "P" : "C") : owner[1]}
              </text>
            </g>
          )))}
          {gameState.h.map((row, r) => row.map((_, c) => renderEdge("h", r, c)))}
          {gameState.v.map((row, r) => row.map((_, c) => renderEdge("v", r, c)))}
          {Array.from({ length: (N + 1) ** 2 }, (_, i) => (
            <circle key={i} cx={at(i % (N + 1))} cy={at(Math.floor(i / (N + 1)))} r={DAB_DOT_R} fill={DAB_DOT} style={{ pointerEvents: "none" }} />
          ))}
        </BoardSvg>
      } />
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// GO (囲棋)
// ═══════════════════════════════════════════════════════════════════════════════

const GO_DIFFICULTIES = ["easy", "medium", "hard"];
const GO_SIZES = [5, 7, 9];

const GO_BLACK = "B";
const GO_WHITE = "W";
const GO_EMPTY = null;

const GO_B_COLOR = "#1a1008";
const GO_W_COLOR = "#f0e8d0";
const GO_BOARD_BG = "#c8a96e";
const GO_LINE_CLR = "#8a6a30";

function go_makeBoard(N) {
  return Array(N).fill(null).map(() => Array(N).fill(GO_EMPTY));
}

function go_boardKey(board) {
  return board.map(r => r.map(c => c || ".").join("")).join("|");
}

function go_cloneBoard(board) {
  return board.map(r => [...r]);
}

function go_neighbors(r, c, N) {
  const result = [];
  if (r > 0) result.push([r-1, c]);
  if (r < N-1) result.push([r+1, c]);
  if (c > 0) result.push([r, c-1]);
  if (c < N-1) result.push([r, c+1]);
  return result;
}

function go_getGroup(board, r, c, N) {
  const color = board[r][c];
  if (!color) return null;
  const group = new Set();
  const liberties = new Set();
  const queue = [[r, c]];
  const visited = new Set([`${r},${c}`]);
  while (queue.length) {
    const [cr, cc] = queue.shift();
    group.add(`${cr},${cc}`);
    for (const [nr, nc] of go_neighbors(cr, cc, N)) {
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      visited.add(key);
      if (board[nr][nc] === color) queue.push([nr, nc]);
      else if (board[nr][nc] === GO_EMPTY) liberties.add(key);
    }
  }
  return { group, liberties };
}

function go_removeGroup(board, group) {
  let count = 0;
  for (const key of group) {
    const [r, c] = key.split(",").map(Number);
    board[r][c] = GO_EMPTY;
    count++;
  }
  return count;
}

// Ko-rule history is a Set kept in component state. If serialization is added later,
// convert to Array on save and rebuild the Set on load.
function go_tryPlace(board, r, c, color, N, history) {
  if (board[r][c] !== GO_EMPTY) return { valid: false };
  const b = go_cloneBoard(board);
  b[r][c] = color;
  const opp = color === GO_BLACK ? GO_WHITE : GO_BLACK;
  let captured = 0;

  const checked = new Set();
  for (const [nr, nc] of go_neighbors(r, c, N)) {
    if (b[nr][nc] !== opp) continue;
    const key = `${nr},${nc}`;
    if (checked.has(key)) continue;
    const g = go_getGroup(b, nr, nc, N);
    if (!g) continue;
    for (const k of g.group) checked.add(k);
    if (g.liberties.size === 0) captured += go_removeGroup(b, g.group);
  }

  const ownGroup = go_getGroup(b, r, c, N);
  if (ownGroup && ownGroup.liberties.size === 0) return { valid: false };

  const key = go_boardKey(b);
  if (history.has(key)) return { valid: false };

  return { valid: true, board: b, captured };
}

function go_scoreBoard(board, N, komi = 6.5) {
  let bScore = 0, wScore = komi;
  const territory = [];   // [row, col, owner] for each enclosed empty point
  const visited = Array(N).fill(null).map(() => Array(N).fill(false));
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (board[r][c] === GO_BLACK) { bScore++; continue; }
      if (board[r][c] === GO_WHITE) { wScore++; continue; }
      if (visited[r][c]) continue;
      const region = [];
      const queue = [[r, c]];
      visited[r][c] = true;
      let touchB = false, touchW = false;
      while (queue.length) {
        const [cr, cc] = queue.shift();
        region.push([cr, cc]);
        for (const [nr, nc] of go_neighbors(cr, cc, N)) {
          if (board[nr][nc] === GO_BLACK) { touchB = true; continue; }
          if (board[nr][nc] === GO_WHITE) { touchW = true; continue; }
          if (!visited[nr][nc]) { visited[nr][nc] = true; queue.push([nr, nc]); }
        }
      }
      if (touchB === touchW) continue;   // open to both sides, or an empty board
      if (touchB) bScore += region.length; else wScore += region.length;
      for (const [tr, tc] of region) territory.push([tr, tc, touchB ? GO_BLACK : GO_WHITE]);
    }
  }
  return { bScore, wScore, territory };
}

function go_heuristicScore(board, N, color) {
  let score = 0;
  const center = (N - 1) / 2;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (board[r][c] === GO_EMPTY) continue;
      const isOurs = board[r][c] === color;
      const sign = isOurs ? 1 : -1;
      const dist = Math.abs(r - center) + Math.abs(c - center);
      score += sign * (N - dist) * 0.3;
      const g = go_getGroup(board, r, c, N);
      if (g) score += sign * g.liberties.size * 0.5;
    }
  }
  const { bScore, wScore } = go_scoreBoard(board, N);
  score += color === GO_BLACK ? (bScore - wScore) * 2 : (wScore - bScore) * 2;
  return score;
}

function go_validMoves(board, N, color, history) {
  const moves = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const result = go_tryPlace(board, r, c, color, N, history);
      if (result.valid) moves.push({ r, c, ...result });
    }
  return moves;
}

function go_isOwnTerritory(board, r, c, color, N) {
  if (board[r][c] !== GO_EMPTY) return false;
  const queue = [[r, c]];
  const visited = new Set([`${r},${c}`]);
  let touchOpp = false;
  while (queue.length) {
    const [cr, cc] = queue.shift();
    for (const [nr, nc] of go_neighbors(cr, cc, N)) {
      const key = `${nr},${nc}`;
      if (visited.has(key)) continue;
      visited.add(key);
      if (board[nr][nc] === GO_EMPTY) queue.push([nr, nc]);
      else if (board[nr][nc] !== color) { touchOpp = true; break; }
    }
    if (touchOpp) break;
  }
  return !touchOpp;
}

function go_findAtariEscapes(board, N, color, history) {
  const escapes = [];
  const visited = new Set();
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (board[r][c] !== color) continue;
      const g = go_getGroup(board, r, c, N);
      if (!g || g.liberties.size !== 1) continue;
      for (const libKey of g.liberties) {
        if (visited.has(libKey)) continue;
        visited.add(libKey);
        const [lr, lc] = libKey.split(",").map(Number);
        const result = go_tryPlace(board, lr, lc, color, N, history);
        if (!result.valid) continue;
        const newG = go_getGroup(result.board, lr, lc, N);
        if (newG && newG.liberties.size > 1) escapes.push({ r: lr, c: lc, board: result.board });
      }
    }
  }
  return escapes;
}

function go_getBestMoves(moves, N, color) {
  return moves
    .map(m => ({ ...m, score: go_heuristicScore(m.board, N, color) + Math.random() * 0.5 }))
    .sort((a, b) => b.score - a.score);
}

function go_shouldPass(board, N, color) {
  const totalStones = board.flat().filter(v => v !== GO_EMPTY).length;
  if (totalStones < N * 2) return false;
  const visited = Array(N).fill(null).map(() => Array(N).fill(false));
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (board[r][c] !== GO_EMPTY || visited[r][c]) continue;
      const queue = [[r, c]];
      visited[r][c] = true;
      let touchOwn = false, touchOpp = false;
      while (queue.length) {
        const [cr, cc] = queue.shift();
        for (const [nr, nc] of go_neighbors(cr, cc, N)) {
          if (visited[nr][nc]) continue;
          if (board[nr][nc] === GO_EMPTY) { visited[nr][nc] = true; queue.push([nr, nc]); }
          else if (board[nr][nc] === color) touchOwn = true;
          else touchOpp = true;
        }
      }
      if ((touchOwn && touchOpp) || (!touchOwn && !touchOpp)) return false;
    }
  }
  return true;
}

function go_getCpuMove(board, N, color, history, difficulty) {
  const moves = go_validMoves(board, N, color, history);
  const caps = moves.filter(m => m.captured > 0);
  if (!moves.length || (!caps.length && go_shouldPass(board, N, color))) return null;
  const safe = moves.filter(m =>
    go_getGroup(m.board, m.r, m.c, N).liberties.size !== 1 && !go_isOwnTerritory(board, m.r, m.c, color, N));
  const pool = safe.length ? safe : moves;
  if (difficulty === "easy") return pick(pool);
  const hard = difficulty === "hard";
  if (caps.length) {
    const most = Math.max(...caps.map(m => m.captured));
    return pick(hard ? caps.filter(m => m.captured === most) : caps);
  }
  const escapes = go_findAtariEscapes(board, N, color, history);
  if (escapes.length && !hard) return pick(escapes);
  return pick(go_getBestMoves(escapes.length ? escapes : pool, N, color).slice(0, hard ? 2 : 3));
}

const GO_CELL = 38;
const GO_MARGIN = 28;
const GO_STONE_R = 15;

function go_makeGameState(N) {
  return {
    board: go_makeBoard(N),
    turn: GO_BLACK,
    history: new Set(),
    captured: { B: 0, W: 0 },
    passes: 0,
    done: false,
    lastMove: null,
  };
}

function GoGame({ onBack }) {
  const [N, setN] = useState(9);
  const [mode, setMode] = useState("vs-cpu");
  const [difficulty, setDifficulty] = useState("hard");
  const [gs, setGs] = useState(() => go_makeGameState(9));
  const [hover, setHover] = useState(null);
  const [matchScores, setMatchScores] = useState({ B: 0, W: 0 });
  const gsRef = useRef(gs);
  gsRef.current = gs;

  const isCpuTurn = !gs.done && (
    mode === "cpu-cpu" ||
    (mode === "vs-cpu" && gs.turn === GO_WHITE)
  );

  useEffect(() => {
    if (!isCpuTurn) return;
    let live = true;   // a reset or exit can land after the timer has fired
    const t = setTimeout(() => {
      requestAnimationFrame(() => setTimeout(() => {
        if (!live) return;
        const s = gsRef.current;
        applyPlayerMove(s, go_getCpuMove(s.board, N, s.turn, s.history, difficulty));
      }, 0));
    }, mode === "cpu-cpu" ? 300 : 200);
    return () => { live = false; clearTimeout(t); };
  }, [gs, isCpuTurn, N, difficulty, mode]);

  useEffect(() => {
    if (gs.done) {
      const { bScore, wScore } = go_scoreBoard(gs.board, N);
      if (bScore > wScore) setMatchScores(s => ({ ...s, B: s.B + 1 }));
      else if (wScore > bScore) setMatchScores(s => ({ ...s, W: s.W + 1 }));
    }
  }, [gs.done]);

  function applyPlayerMove(state, move) {
    if (state.done) return;
    if (!move) {
      const newPasses = state.passes + 1;
      const done = newPasses >= 2;
      setGs({
        ...state,
        turn: state.turn === GO_BLACK ? GO_WHITE : GO_BLACK,
        passes: newPasses,
        done,
        lastMove: "pass",
      });
      return;
    }
    const result = go_tryPlace(state.board, move.r, move.c, state.turn, N, state.history);
    if (!result.valid) return;
    const newHistory = new Set(state.history);
    newHistory.add(go_boardKey(result.board));
    setGs({
      board: result.board,
      turn: state.turn === GO_BLACK ? GO_WHITE : GO_BLACK,
      history: newHistory,
      captured: { ...state.captured, [state.turn]: state.captured[state.turn] + result.captured },
      passes: 0,
      done: false,
      lastMove: { r: move.r, c: move.c, color: state.turn },
    });
  }

  function handleIntersectionClick(r, c) {
    if (isCpuTurn || gs.done || mode === "cpu-cpu") return;
    applyPlayerMove(gs, { r, c });
  }

  function handlePass() {
    if (isCpuTurn || gs.done || mode === "cpu-cpu") return;
    applyPlayerMove(gs, null);
  }

  // Clearing the hover matters: a point that exists on 9×9 may not exist on the next board.
  function newGame(n = N) { setGs(go_makeGameState(n)); setHover(null); }
  function changeN(n) { setN(n); setMatchScores({ B: 0, W: 0 }); newGame(n); }
  function changeMode(m) { setMode(m); setMatchScores({ B: 0, W: 0 }); newGame(); }

  const [bLabel, wLabel] = PLAYER_LABELS[mode];

  const { bScore, wScore, territory } = gs.done ? go_scoreBoard(gs.board, N) : { bScore: 0, wScore: 0, territory: [] };
  const winner = gs.done ? (bScore > wScore ? "B" : "W") : null;

  const statusText = gs.done
    ? `${winner === "B" ? bLabel : wLabel} wins! (${winner === "B" ? bScore.toFixed(1) : wScore.toFixed(1)} – ${winner === "B" ? wScore.toFixed(1) : bScore.toFixed(1)})`
    : gs.lastMove === "pass"
    ? `${gs.turn === GO_BLACK ? bLabel : wLabel}'s turn (opponent passed)`
    : `${gs.turn === GO_BLACK ? bLabel : wLabel}'s turn`;

  const statusColor = gs.done
    ? winner === "B" ? "#c8b89a" : "#e8dcc0"
    : gs.turn === GO_BLACK ? "#c8b89a" : "#e8dcc0";

  const svgW = (N - 1) * GO_CELL + GO_MARGIN * 2;
  const svgH = (N - 1) * GO_CELL + GO_MARGIN * 2;
  const px = c => GO_MARGIN + c * GO_CELL;
  const py = r => GO_MARGIN + r * GO_CELL;

  function starPoints(N) {
    if (N === 9) return [[2,2],[2,6],[6,2],[6,6],[4,4]];
    if (N === 7) return [[2,2],[2,4],[4,2],[4,4],[3,3]];
    if (N === 5) return [[1,1],[1,3],[3,1],[3,3],[2,2]];
    return [];
  }

  const theme = THEMES.go;
  const canClick = !isCpuTurn && !gs.done && mode !== "cpu-cpu";
  const stone = color => <span style={{ width: 12, height: 12, borderRadius: "50%", background: color, border: `1px solid ${theme.line}` }} />;
  const tally = key => gs.done ? (key === "B" ? bScore : wScore).toFixed(1) : `×${gs.captured[key]}`;
  const tallyNote = key => `${gs.done ? "pts" : "cap"} · ${matchScores[key]} won`;

  return (
    <GameShell theme={theme} id="go" onAgain={() => newGame()} result={winner && {
        pieces: [winner], title: `${winner === "B" ? bLabel : wLabel} wins!`, color: winner === "B" ? "#d9b26a" : "#f0e8d0", celebrate: !(mode === "vs-cpu" && winner === "W"),
        detail: `${winner === "B" ? "Black" : "White"} by ${Math.abs(bScore - wScore).toFixed(1)} points, ${Math.max(bScore, wScore).toFixed(1)} to ${Math.min(bScore, wScore).toFixed(1)}`,
      }} title="Go" subtitle="圍棋 · 2500 years old" onBack={onBack}
      setup={<>
        <SetupBars theme={theme} mode={mode} onMode={changeMode} difficulty={difficulty} difficulties={GO_DIFFICULTIES}
          onDifficulty={d => { setDifficulty(d); newGame(); }} />
        <SegBar label="Board size" options={GO_SIZES} labels={{ 5: "5×5", 7: "7×7", 9: "9×9" }} value={N} onChange={changeN} theme={theme} />
      </>}
      status={<span style={{ fontSize: 15 }}>{isCpuTurn ? <Thinking /> : statusText}</span>} statusColor={isCpuTurn ? theme.dim : statusColor}
      scores={[
        { label: bLabel, value: tally("B"), color: theme.fg, swatch: stone(GO_B_COLOR), sub: tallyNote("B") },
        { label: wLabel, value: tally("W"), color: theme.fg, swatch: stone(GO_W_COLOR), sub: tallyNote("W") },
        { label: "KOMI", value: "6.5", color: theme.dim },
      ]}
      actions={<>
        {!gs.done && mode !== "cpu-cpu" && <ActionButton theme={theme} onClick={handlePass} disabled={isCpuTurn}>Pass</ActionButton>}
        <NewGameButton theme={theme} onClick={() => newGame()} over={gs.done} />
      </>}
      note={<>{bLabel} = BLACK · {wLabel} = WHITE · two passes ends game</>}
      board={
        <BoardSvg w={svgW} h={svgH} onMouseLeave={() => setHover(null)}>
            <rect x={0} y={0} width={svgW} height={svgH} fill={GO_BOARD_BG} rx={4} />
            {Array(N).fill(null).map((_, i) => (
              <g key={`grid-${i}`}>
                <line x1={px(0)} y1={py(i)} x2={px(N-1)} y2={py(i)} stroke={GO_LINE_CLR} strokeWidth={0.8} />
                <line x1={px(i)} y1={py(0)} x2={px(i)} y2={py(N-1)} stroke={GO_LINE_CLR} strokeWidth={0.8} />
              </g>
            ))}
            {starPoints(N).map(([r, c]) => (
              <circle key={`star-${r}-${c}`} cx={px(c)} cy={py(r)} r={3} fill={GO_LINE_CLR} />
            ))}
            {/* Once counted, enclosed points are marked for the side that holds them. */}
            {territory.map(([r, c, owner]) => (
              <rect key={`own-${r}-${c}`} x={px(c) - 5} y={py(r) - 5} width={10} height={10} rx={1.5}
                fill={owner === GO_BLACK ? GO_B_COLOR : GO_W_COLOR} stroke={GO_LINE_CLR} strokeWidth={0.8} />
            ))}
            {hover && canClick && !gs.board[hover.r][hover.c] && (() => {
              const result = go_tryPlace(gs.board, hover.r, hover.c, gs.turn, N, gs.history);
              if (!result.valid) return null;
              return (
                <circle cx={px(hover.c)} cy={py(hover.r)} r={GO_STONE_R}
                  fill={gs.turn === GO_BLACK ? GO_B_COLOR : GO_W_COLOR}
                  opacity={0.4} style={{ pointerEvents: "none" }} />
              );
            })()}
            {Array(N).fill(null).map((_, r) =>
              Array(N).fill(null).map((_, c) => {
                const stone = gs.board[r][c];
                if (!stone) return null;
                const isLast = gs.lastMove && gs.lastMove !== "pass" && gs.lastMove.r === r && gs.lastMove.c === c;
                const isBlack = stone === GO_BLACK;
                return (
                  <g key={`stone-${r}-${c}`}>
                    <circle cx={px(c)} cy={py(r)} r={GO_STONE_R}
                      fill={isBlack ? GO_B_COLOR : GO_W_COLOR}
                      stroke={isBlack ? "#3a2a10" : "#b0a080"} strokeWidth={0.8} />
                    <ellipse cx={px(c) - GO_STONE_R * 0.25} cy={py(r) - GO_STONE_R * 0.25}
                      rx={GO_STONE_R * 0.35} ry={GO_STONE_R * 0.25}
                      fill={isBlack ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.6)"}
                      style={{ pointerEvents: "none" }} />
                    {isLast && (
                      <circle cx={px(c)} cy={py(r)} r={5}
                        fill={isBlack ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.4)"}
                        style={{ pointerEvents: "none" }} />
                    )}
                  </g>
                );
              })
            )}
            {Array(N).fill(null).map((_, r) =>
              Array(N).fill(null).map((_, c) => (
                <rect key={`hit-${r}-${c}`}
                  x={px(c) - GO_CELL/2} y={py(r) - GO_CELL/2}
                  width={GO_CELL} height={GO_CELL} fill="transparent"
                  style={{ cursor: canClick && !gs.board[r][c] ? "pointer" : "default" }}
                  onMouseEnter={() => canClick && setHover({ r, c })}
                  onMouseLeave={() => setHover(null)}
                  {...tapTarget(`Row ${r + 1}, column ${c + 1}, ${{ B: "black", W: "white" }[gs.board[r][c]] || "empty"}`,
                    canClick && !gs.board[r][c], () => handleIntersectionClick(r, c))} />
              ))
            )}
        </BoardSvg>
      } />
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// WOPR — Global Thermonuclear War
// ═══════════════════════════════════════════════════════════════════════════════

const WOPR_C = {
  hot: "#00ff41", bright: "#00cc33", mid: "#00a83a", faint: "#00702a",
  dimmer: "#003a10", bg: "#000900", border: "#00501a",
  red: "#ff3030", amber: "#ffaa00",
  usaCol: "#00ff41", ussrCol: "#ff66aa",
  // 8-bit palette accents for launch platforms, distinct from the side colors.
  siloCol:   "#ff8c00",
  bomberCol: "#ffdd00",
  autoCol:   "#3aa0ff",
};
const WOPR_SIDES = {
  us: { label: "USA",  color: WOPR_C.usaCol,  home: { lat: 39, lon: -97 } },
  ru: { label: "USSR", color: WOPR_C.ussrCol, home: { lat: 57, lon: 88 } },
};
// Cities and submarines wear their country's color.
const wopr_kindColor = (kind, side) => ({ silo: WOPR_C.siloCol, bomber: WOPR_C.bomberCol })[kind] || WOPR_SIDES[side].color;

// Great-circle distance, normalized to 0..1 for the odds formulas below.
// Closer launches give defenders less reaction time → harder to intercept.
// Farther bomber sorties spend more time over hostile territory → more AAA → lower reach.
const WOPR_KM_MIN = 6500;
const WOPR_KM_MAX = 13500;

// Cities, bases and silo fields at their real positions. Everything is as it was in 1983, the year
// of WarGames: each side's ten largest cities, by the names they had then, and its arsenal. Populations are in millions.
const WOPR_RU_CITIES = [
  { id:"mow", name:"MOSCOW",         pop:8.3,  lat:55.8, lon:37.6,  region:"west"    },
  { id:"len", name:"LENINGRAD",      pop:4.8,  lat:59.9, lon:30.3,  region:"west"    },
  { id:"kie", name:"KIEV",           pop:2.4,  lat:50.5, lon:30.5,  region:"west"    },
  { id:"tas", name:"TASHKENT",       pop:1.9,  lat:41.3, lon:69.3,  region:"south"   },
  { id:"bak", name:"BAKU",           pop:1.6,  lat:40.4, lon:49.8,  region:"south"   },
  { id:"kha", name:"KHARKOV",        pop:1.5,  lat:50.0, lon:36.2,  region:"west"    },
  { id:"min", name:"MINSK",          pop:1.4,  lat:53.9, lon:27.6,  region:"west"    },
  { id:"gor", name:"GORKY",          pop:1.4,  lat:56.3, lon:44.0,  region:"central" },
  { id:"nov", name:"NOVOSIBIRSK",    pop:1.4,  lat:55.0, lon:82.9,  region:"east"    },
  { id:"sve", name:"SVERDLOVSK",     pop:1.3,  lat:56.8, lon:60.6,  region:"central" },
];

const WOPR_US_CITIES = [
  { id:"nyc", name:"NEW YORK",       pop:7.1,  lat:40.7, lon:-74.0,  region:"east"    },
  { id:"la",  name:"LOS ANGELES",    pop:3.0,  lat:34.1, lon:-118.2, region:"west"    },
  { id:"chi", name:"CHICAGO",        pop:3.0,  lat:41.9, lon:-87.6,  region:"central" },
  { id:"hou", name:"HOUSTON",        pop:1.7,  lat:29.8, lon:-95.4,  region:"south"   },
  { id:"phi", name:"PHILADELPHIA",   pop:1.7,  lat:40.0, lon:-75.2,  region:"east"    },
  { id:"det", name:"DETROIT",        pop:1.1,  lat:42.3, lon:-83.0,  region:"central" },
  { id:"dal", name:"DALLAS",         pop:0.9,  lat:32.8, lon:-96.8,  region:"south"   },
  { id:"sdg", name:"SAN DIEGO",      pop:0.9,  lat:32.7, lon:-117.2, region:"west"    },
  { id:"phx", name:"PHOENIX",        pop:0.8,  lat:33.4, lon:-112.1, region:"west"    },
  { id:"sat", name:"SAN ANTONIO",    pop:0.8,  lat:29.4, lon:-98.5,  region:"south"   },
];

const WOPR_RU_SILOS = [
  { id:"rs1",  name:"KOZELSK",       lat:54.0, lon:35.8,  region:"west"    },
  { id:"rs2",  name:"VYPOLZOVO",     lat:57.9, lon:33.6,  region:"west"    },
  { id:"rs3",  name:"KOSTROMA",      lat:57.8, lon:40.9,  region:"west"    },
  { id:"rs4",  name:"TATISHCHEVO",   lat:51.7, lon:45.6,  region:"west"    },
  { id:"rs5",  name:"PERVOMAYSK",    lat:48.0, lon:30.9,  region:"west"    },
  { id:"rs6",  name:"KHMELNITSKY",   lat:49.4, lon:27.0,  region:"west"    },
  { id:"rs7",  name:"DOMBAROVSKY",   lat:51.1, lon:59.8,  region:"central" },
  { id:"rs8",  name:"KARTALY",       lat:53.1, lon:60.7,  region:"central" },
  { id:"rs9",  name:"DERZHAVINSK",   lat:51.1, lon:66.3,  region:"central" },
  { id:"rs10", name:"ALEYSK",        lat:52.5, lon:82.8,  region:"east"    },
  { id:"rs11", name:"ZHANGIZ-TOBE",  lat:49.2, lon:81.2,  region:"east"    },
  { id:"rs12", name:"UZHUR",         lat:55.3, lon:89.8,  region:"east"    },
  { id:"rs13", name:"DROVYANAYA",    lat:51.6, lon:113.0, region:"east"    },
  { id:"rs14", name:"SVOBODNY",      lat:51.4, lon:128.1, region:"east"    },
];

// All nine: six Minuteman wings, and the last three Titan II wings.
const WOPR_US_SILOS = [
  { id:"ss1", name:"MALMSTROM",      lat:47.5, lon:-111.2, region:"central" },
  { id:"ss2", name:"ELLSWORTH",      lat:44.1, lon:-103.1, region:"central" },
  { id:"ss3", name:"MINOT",          lat:48.4, lon:-101.4, region:"central" },
  { id:"ss4", name:"GRAND FORKS",    lat:48.0, lon:-97.4,  region:"central" },
  { id:"ss5", name:"FE WARREN",      lat:41.1, lon:-104.9, region:"west"    },
  { id:"ss6", name:"WHITEMAN",       lat:38.7, lon:-93.5,  region:"central" },
  { id:"ss7", name:"DAVIS-MONTHAN",  lat:32.2, lon:-110.9, region:"west"    },
  { id:"ss8", name:"MCCONNELL",      lat:37.6, lon:-97.3,  region:"central" },
  { id:"ss9", name:"LITTLE ROCK",    lat:34.9, lon:-92.2,  region:"south"   },
];

// Bomber bases, named with what flew from them.
const WOPR_BOMBER_BASES = {
  us: [
    { name:"LORING B-52",        lat:47.0, lon:-67.9  },
    { name:"PEASE FB-111",       lat:43.1, lon:-70.8  },
    { name:"PLATTSBURGH FB-111", lat:44.7, lon:-73.5  },
    { name:"GRIFFISS B-52",      lat:43.2, lon:-75.4  },
    { name:"WURTSMITH B-52",     lat:44.5, lon:-83.4  },
    { name:"SAWYER B-52",        lat:46.4, lon:-87.4  },
    { name:"BLYTHEVILLE B-52",   lat:36.0, lon:-89.9  },
    { name:"BARKSDALE B-52",     lat:32.5, lon:-93.7  },
    { name:"DYESS B-52",         lat:32.4, lon:-99.9  },
    { name:"FAIRCHILD B-52",     lat:47.6, lon:-117.7 },
    { name:"CASTLE B-52",        lat:37.4, lon:-120.6 },
  ],
  ru: [
    { name:"SOLTSY TU-22M",      lat:58.1, lon:30.3   },
    { name:"MOZDOK TU-95",       lat:43.8, lon:44.6   },
    { name:"ENGELS 3M",          lat:51.5, lon:46.2   },
    { name:"RYAZAN TU-95",       lat:54.6, lon:39.6   },
    { name:"DOLON TU-95",        lat:50.5, lon:79.2   },
    { name:"BELAYA TU-22M",      lat:52.9, lon:103.6  },
    { name:"UKRAINKA TU-95",     lat:51.2, lon:128.4  },
  ],
};

// Submarines patrol the open ocean, within reach of the other side. Each game picks a random station
// inside the zone, and the globe draws the boat circling it, so keep zones 3° clear of land.
// Real patrol areas were secret; these are plausible waters, not records.
// `route` is the sea lane a sub takes to its firing point off the enemy coast, as [lat, lon].
// It is for show: odds come from the patrol station, where the order was given.
const WOPR_SUB_ZONES = {
  us: [
    { name: "NORTH ATLANTIC", lat: [50, 55], lon: [-36, -26],   route: [[60, -16], [69, 5], [72.5, 22], [71, 38]] },
    { name: "MEDITERRANEAN",  lat: [35, 35.8], lon: [17.8, 18.4], route: [[35.7, 23], [37.4, 24.8], [39.8, 25.4], [40.7, 27.8], [41.5, 29.3], [43.8, 33.5]] },
    { name: "NORTH PACIFIC",  lat: [40, 46], lon: [165, 176],   route: [[50.5, 161]] },
  ],
  ru: [
    { name: "MID-ATLANTIC",   lat: [38, 43], lon: [-46, -34],   route: [[39, -70]] },
    { name: "SARGASSO SEA",   lat: [26, 31], lon: [-61, -52],   route: [[32.5, -75]] },
    { name: "EAST PACIFIC",   lat: [33, 41], lon: [-155, -143], route: [[40, -127]] },
  ],
};

// ── Personalities (REFERENCE §9.7) ──────────────────────────────────────────────────
const WOPR_PERSONALITIES = {
  firstStrike:      { baseLaunch: 0.95,   basePass: 0.05,   intercept: "low"    },
  populationStrike: { baseLaunch: 0.65,   basePass: 0.10,   intercept: "medium" },
  decapitation:     { baseLaunch: 0.70,   basePass: 0.15,   intercept: "medium" },
  defenseHeavy:     { baseLaunch: 0.30,   basePass: 0.30,   intercept: "max"    },
  deescalatory:     { baseLaunch: 0.10,   basePass: 0.60,   intercept: "high"   },
  erratic:          { baseLaunch: "rand", basePass: "rand", intercept: "rand"   },
};
const WOPR_PERSONALITY_LABELS = {
  firstStrike: "FIRST STRIKE",
  populationStrike: "POPULATION STRIKE",
  decapitation: "DECAPITATION",
  defenseHeavy: "DEFENSE HEAVY",
  deescalatory: "DE-ESCALATORY",
  erratic: "ERRATIC",
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const wopr_plural = (n, word) => `${n} ${word}${n === 1 ? "" : "S"}`;
function wopr_deepClone(s) { return JSON.parse(JSON.stringify(s)); }
function wopr_getSide(state, side) { return side === "us" ? state.us : state.ru; }
function wopr_aliveCities(state, side) { return wopr_getSide(state, side).cities.filter(c => c.alive); }
function wopr_aliveSilos(state, side)   { return wopr_getSide(state, side).silos.filter(s => s.alive && !s.launched); }
function wopr_aliveSubs(state, side)    { return wopr_getSide(state, side).subs.filter(s => s.alive && !s.launched); }
function wopr_aliveBombers(state, side) { return wopr_getSide(state, side).bombers.filter(s => s.alive && !s.launched); }
function wopr_aliveSources(state, side) { return [...wopr_aliveSilos(state, side), ...wopr_aliveSubs(state, side), ...wopr_aliveBombers(state, side)]; }
function wopr_findSource(state, side, id) {
  const x = wopr_getSide(state, side);
  return x.silos.find(s => s.id === id) || x.subs.find(s => s.id === id) || x.bombers.find(s => s.id === id);
}
function wopr_totalCasualties(state, side) { return wopr_getSide(state, side).cities.reduce((n, c) => n + c.casualties, 0); }
function wopr_isDestroyed(state, side) { return wopr_getSide(state, side).cities.every(c => !c.alive); }
// Interceptors a side may use this round: every missile it launches costs three.
function wopr_interceptCap(state, side) {
  return Math.max(0, wopr_getSide(state, side).maxInterceptors - state[`${side}Launches`].length * 3);
}
// The same, limited to what its living cities still hold.
function wopr_usableInterceptors(state, side) {
  return Math.min(wopr_interceptCap(state, side), wopr_aliveCities(state, side).reduce((n, c) => n + c.interceptors, 0));
}
function wopr_distNorm(km) {
  return Math.max(0, Math.min(1, (km - WOPR_KM_MIN) / (WOPR_KM_MAX - WOPR_KM_MIN)));
}
// Intercept chance — distance + region. Closer = harder (less warning).
// 40% to 95% by formula, about 80% at most on this map (the longest shot is ~11,800 km).
function wopr_interceptChance(defenderCity, source, target) {
  if (!source || !target) return 0.6; // safe fallback
  const dn = wopr_distNorm(greatCircleKm(source, target));
  return 0.40 + 0.50 * dn + (defenderCity.region === target.region ? 0.05 : 0);
}
// Bomber AAA reach — distance only. Closer target = less AAA exposure.
// 35% to 75% by formula, about 45% to 75% on this map.
function wopr_bomberReach(source, target) {
  if (!source || !target) return 0.5;
  const dn = wopr_distNorm(greatCircleKm(source, target));
  return 0.75 - 0.40 * dn;
}
// Per-city interceptor count: 1–3, weighted (25/50/25).
function wopr_pickInterceptorCount() {
  const r = Math.random();
  if (r < 0.25) return 1;
  if (r < 0.75) return 2;
  return 3;
}
function wopr_pickInRange(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}
const wopr_uniform = ([lo, hi]) => lo + Math.random() * (hi - lo);
function wopr_pickRandomN(arr, n) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.min(n, a.length));
}

// Subs: one per patrol zone, zones drawn at random.
function wopr_genSubs(side, n) {
  return wopr_pickRandomN(WOPR_SUB_ZONES[side], n).map((zone, i) => ({
    id: `${side}_sub_${i}`, kind: "sub", name: zone.name,
    lat: wopr_uniform(zone.lat), lon: wopr_uniform(zone.lon),
  }));
}

const wopr_subRoute = (side, sub) =>
  WOPR_SUB_ZONES[side].find(zone => zone.name === sub.name).route.map(([lat, lon]) => ({ lat, lon }));

// Bombers: real bases, skipping any that share a marker's space with one of this game's silos.
function wopr_genBombers(side, n, silos) {
  return wopr_pickRandomN(WOPR_BOMBER_BASES[side], Infinity)
    .filter(base => silos.every(silo => greatCircleKm(base, silo) > 150)).slice(0, n)
    .map((base, i) => ({ ...base, id: `${side}_bmb_${i}`, kind: "bomber" }));
}
function wopr_findTarget(state, targetSide, targetId) {
  const side = wopr_getSide(state, targetSide);
  return side.cities.find(c => c.id === targetId) || side.silos.find(s => s.id === targetId);
}
const WOPR_KIND_TAG = { silo: "SILO", sub: "SSBN", bomber: "BOMBER" };
function wopr_oppSide(side) { return side === "us" ? "ru" : "us"; }

// ── Init ──────────────────────────────────────────────────────────────────────
function wopr_initState(usMode = "human", ruMode = "human") {
  const personality = mode => (mode === "human" ? null : pick(Object.keys(WOPR_PERSONALITIES)));
  const makeCity = c => ({ ...c, kind: "city", alive: true, interceptors: wopr_pickInterceptorCount(),
    casualties: 0, bias: 1 + (Math.random() - 0.5) * 0.6 });
  // Silo data doesn't carry a kind field; subs/bombers come from generators that set it.
  const makeSource = s => ({ ...s, kind: s.kind || "silo", alive: true, launched: false });

  // Per-side independent rolls — each game has a different operational arsenal.
  // Bounded by the data above (at least 8 silo sites, 3 patrol zones and 4 usable bomber bases a side).
  const usCities = WOPR_US_CITIES.map(makeCity);
  const ruCities = WOPR_RU_CITIES.map(makeCity);
  const usSilos = wopr_pickRandomN(WOPR_US_SILOS, wopr_pickInRange(5, 8)).map(makeSource);
  const ruSilos = wopr_pickRandomN(WOPR_RU_SILOS, wopr_pickInRange(5, 8)).map(makeSource);
  const usSubs  = wopr_genSubs("us", wopr_pickInRange(1, 3)).map(makeSource);
  const ruSubs  = wopr_genSubs("ru", wopr_pickInRange(1, 3)).map(makeSource);
  const usBmbrs = wopr_genBombers("us", wopr_pickInRange(2, 4), usSilos).map(makeSource);
  const ruBmbrs = wopr_genBombers("ru", wopr_pickInRange(2, 4), ruSilos).map(makeSource);
  const usMaxInterceptors = usCities.reduce((n, c) => n + c.interceptors, 0);
  const ruMaxInterceptors = ruCities.reduce((n, c) => n + c.interceptors, 0);

  return {
    gameId: Math.random(),   // lets the UI notice a fresh arsenal
    phase: "intro",
    outcome: null,           // { kind, title, quote } once the game ends
    defcon: 3,
    round: 1,
    usMode, ruMode,
    usPersonality: personality(usMode),
    ruPersonality: personality(ruMode),
    usPassedLast: false,
    ruPassedLast: false,
    log: ["WOPR ONLINE.", "GREETINGS, PROFESSOR FALKEN.", "SHALL WE PLAY A GAME?"],
    us: { cities: usCities, silos: usSilos, subs: usSubs, bombers: usBmbrs, maxInterceptors: usMaxInterceptors },
    ru: { cities: ruCities, silos: ruSilos, subs: ruSubs, bombers: ruBmbrs, maxInterceptors: ruMaxInterceptors },
    usLaunches:   [],   // {siloId, targetId, targetSide}  — siloId is the LAUNCH SOURCE id (silo / sub / bomber)
    ruLaunches:   [],
    usIntercepts: [],   // {cityId, missileIdx, chance}  — defending against ruLaunches
    ruIntercepts: [],   // defending against usLaunches
    selectedSilo: null,
    selectedInterceptCity: null,
  };
}

// ── CPU AI: target ranking ────────────────────────────────────────────────────
function wopr_rankCityTargets(state, attackerSide, personality) {
  const cities = wopr_aliveCities(state, wopr_oppSide(attackerSide));
  if (personality === "erratic") return wopr_pickRandomN(cities, cities.length);
  const ranked = cities.sort((a, b) => b.pop * b.bias - a.pop * a.bias);
  return personality === "deescalatory" ? ranked.reverse() : ranked;
}

// ── CPU AI: launches ──────────────────────────────────────────────────────────
function wopr_pickLaunches(state, side, personality, difficulty) {
  const p = WOPR_PERSONALITIES[personality];
  const opponentPassed = side === "us" ? state.ruPassedLast : state.usPassedLast;
  const passProb = wopr_passProbability(state, side, personality, opponentPassed);
  if (Math.random() < passProb) return [];

  const sources = wopr_aliveSources(state, side);
  if (sources.length === 0) return [];

  // Decide volume — fraction of sources that fire (each source fires up to 2 missiles)
  let baseRate = p.baseLaunch === "rand" ? Math.random() : p.baseLaunch;
  if (difficulty === "easy") baseRate *= 0.7 + Math.random() * 0.6; // 0.7-1.3x noise
  if (difficulty === "medium") baseRate *= 0.85 + Math.random() * 0.3;
  // Hard/Impossible: full base rate

  // Heavy escalation if own cities heavily damaged
  const ownCasualtyFrac = (10 - wopr_aliveCities(state, side).length) / 10;
  if (ownCasualtyFrac > 0.5 && personality !== "deescalatory") baseRate = Math.min(1, baseRate * 1.3);

  const numSourcesToFire = Math.max(1, Math.round(sources.length * baseRate));
  const silosToUse = sources.slice(0, Math.min(numSourcesToFire, sources.length));

  const foe = wopr_oppSide(side);
  const cityTargets = wopr_rankCityTargets(state, side, personality);
  const siloTargets = wopr_aliveSilos(state, foe);

  const launches = [];
  let cityIdx = 0, siloIdx = 0;

  for (const silo of silosToUse) {
    // Bombers fire 1 missile (single target); silos and subs fire up to 2.
    const isBomber = silo.kind === "bomber";
    const maxFromSource = isBomber ? 1 : 2;
    const missilesFromSilo = Math.min(maxFromSource, Math.random() < 0.6 ? 2 : 1);
    for (let m = 0; m < missilesFromSilo; m++) {
      // Decapitation goes for silos until they run out; first strike splits its fire.
      const takeSilo = siloIdx < siloTargets.length
        && (personality === "decapitation" || (personality === "firstStrike" && Math.random() < 0.5));
      const target = takeSilo ? siloTargets[siloIdx++] : cityTargets[cityIdx++];
      if (target) launches.push({ siloId: silo.id, targetId: target.id, targetSide: foe, isBomber });
    }
  }

  // Difficulty-based mistakes — easy may target destroyed cities
  if (difficulty === "easy" && launches.length > 0 && Math.random() < 0.25) {
    const dead = wopr_getSide(state, foe).cities.filter(c => !c.alive);
    if (dead.length) {
      const idx = Math.floor(Math.random() * launches.length);
      launches[idx] = { ...launches[idx], targetId: pick(dead).id };
    }
  }

  return launches;
}

// ── CPU AI: pass probability (REFERENCE §9.7) ───────────────────────────────────────
function wopr_passProbability(state, side, personality, opponentPassed) {
  const p = WOPR_PERSONALITIES[personality];
  let pp = p.basePass === "rand" ? Math.random() * 0.6 : p.basePass;
  if (opponentPassed) {
    const mult = { deescalatory: 4, defenseHeavy: 3 }[personality] || 2.5;
    pp = Math.min(0.95, pp * mult);
  }
  // Heavy own casualties → escalate de-escalation pressure
  const ownLost = 10 - wopr_aliveCities(state, side).length;
  if (ownLost > 5) pp = Math.min(0.95, pp * 1.4);
  // ±20% noise
  pp = Math.max(0, Math.min(1, pp * (0.8 + Math.random() * 0.4)));
  return pp;
}

// ── CPU AI: intercepts ────────────────────────────────────────────────────────
function wopr_pickIntercepts(state, side, personality, difficulty, incomingLaunches) {
  if (incomingLaunches.length === 0) return [];
  const p = WOPR_PERSONALITIES[personality];

  const cities = wopr_aliveCities(state, side).map(c => ({ ...c, available: c.interceptors }));
  let totalUsable = wopr_usableInterceptors(state, side);
  if (totalUsable === 0) return [];

  // Score incoming missiles: prioritize highest-pop targets
  const attackerSide = wopr_oppSide(side);
  const allMissiles = incomingLaunches.map((l, idx) => {
    const tgt = wopr_findTarget(state, l.targetSide, l.targetId);
    const src = wopr_findSource(state, attackerSide, l.siloId);
    return { idx, launch: l, target: tgt, source: src, value: tgt?.pop || 0.3 };
  }).filter(m => m.target?.alive);   // nothing to save if the target is already gone
  // Sort by value desc — highest-value first
  allMissiles.sort((a, b) => b.value - a.value);

  // Stacking style by personality
  const maxStack =
    p.intercept === "max"    ? 3 :
    p.intercept === "high"   ? 2 :
    p.intercept === "medium" ? 2 :
    p.intercept === "low"    ? 1 :
    p.intercept === "rand"   ? (1 + Math.floor(Math.random() * 3)) : 1;

  // Easy/medium chance of mistakes — sometimes intercept low-value targets first
  if (difficulty === "easy" && Math.random() < 0.4) {
    allMissiles.reverse();
  }

  const intercepts = [];
  for (const m of allMissiles) {
    if (totalUsable === 0) break;
    const stack = Math.min(maxStack, totalUsable);
    let assigned = 0;
    while (assigned < stack && totalUsable > 0) {
      // Find best city: prefer same-region (90% chance), with available interceptor
      let pool = cities.filter(c => c.available > 0);
      if (pool.length === 0) break;
      const sameRegion = pool.filter(c => c.region === (m.target?.region || ""));
      const candidate = sameRegion.length ? sameRegion[0] : pool[0];
      candidate.available--;
      const chance = wopr_interceptChance(candidate, m.source, m.target);
      intercepts.push({ cityId: candidate.id, missileIdx: m.idx, chance });
      totalUsable--;
      assigned++;
    }
  }
  return intercepts;
}

// ── Resolution ────────────────────────────────────────────────────────────────
// Which silos are destroyed this round. A silo falls to any shot that gets through, and a fallen
// silo never fires, so its own shots can't hit anything. That is settled from the outside in:
// subs and bombers always fire, which decides the silos they hit, which decides the next ones.
// What's left is silos aimed at each other, where a coin flip says whose missiles land first.
function wopr_silosHit(shots) {
  const threats = new Map();   // silo → the launchers whose shots at it would get through
  for (const { source, target, outcome } of shots) {
    if (target.kind !== "silo" || !target.alive || outcome !== "hit") continue;
    threats.set(target, [...(threats.get(target) || []), source]);
  }
  const lost = new Set(), open = new Set(threats.keys());
  const first = Math.random() < 0.5 ? "us" : "ru";
  const sideOf = silo => shots.find(shot => shot.target === silo).launch.targetSide;
  while (open.size) {
    const before = open.size;
    for (const silo of open) {
      const live = threats.get(silo).filter(source => !lost.has(source));
      if (live.some(source => !open.has(source))) { lost.add(silo); open.delete(silo); }
      else if (!live.length) open.delete(silo);
    }
    if (open.size === before) for (const silo of open) if (sideOf(silo) === first) open.delete(silo);
  }
  return lost;
}

function wopr_resolveRound(state) {
  const s = wopr_deepClone(state);
  const log = [];
  s.strikes = [];   // what happened to each launch, for the globe to animate

  // Step 1: roll every shot. Interceptors only work on missiles, air defense only on bombers.
  const shots = ["us", "ru"].flatMap(side => s[`${side}Launches`].map((launch, index) => {
    const def = wopr_oppSide(side);
    const shot = { side, index, launch, source: wopr_findSource(s, side, launch.siloId),
      target: wopr_findTarget(s, launch.targetSide, launch.targetId), outcome: "hit", tries: [] };
    if (launch.isBomber) {
      shot.reach = wopr_bomberReach(shot.source, shot.target);
      if (Math.random() > shot.reach) shot.outcome = "shotdown";
      return shot;
    }
    for (const ic of s[`${def}Intercepts`]) {
      if (ic.missileIdx !== index || shot.outcome === "intercepted") continue;
      const stopped = Math.random() < ic.chance;
      shot.tries.push({ ...ic, stopped });
      if (stopped) shot.outcome = "intercepted";
    }
    return shot;
  }));

  // Step 2: silos that are hit lose the missiles they were about to fire.
  const lost = wopr_silosHit(shots);
  const flown = shots.filter(shot => !lost.has(shot.source));
  for (const silo of lost) {
    silo.alive = false;
    const grounded = shots.filter(shot => shot.source === silo).length;
    log.push(`▸ SILO ${silo.name} DESTROYED${grounded ? ` BEFORE LAUNCH — ${wopr_plural(grounded, "MISSILE")} LOST` : ""}`);
  }

  // Step 3: everything that got off the ground plays out.
  for (const { side, index, launch, source, target, outcome, tries, reach } of flown) {
    s.strikes.push({ side, index, launch, outcome });
    source.launched = true;
    if (source.kind === "sub") Object.assign(source, wopr_subRoute(side, source).at(-1));   // it stays where it fired
    for (const { cityId, chance, stopped } of tries) {
      wopr_getSide(s, wopr_oppSide(side)).cities.find(c => c.id === cityId).interceptors--;
      log.push(`▸ INTERCEPT ${stopped ? "" : "FAILED "}[${Math.round(chance * 100)}%] — MISSILE ${stopped ? "NEUTRALIZED" : "THROUGH"}`);
    }
    if (outcome === "shotdown")
      log.push(`▸ BOMBER SHOT DOWN BY AAA [${Math.round(reach * 100)}% REACH]${target.alive ? " — TARGET INTACT" : ""}`);
    if (outcome === "hit" && target.kind === "city" && target.alive) {
      target.alive = false;
      target.casualties = Math.round(target.pop * (0.5 + Math.random() * 0.4) * 10) / 10;
      log.push(`▸ CITY ${target.name} [${launch.targetSide.toUpperCase()}] ${launch.isBomber ? "BOMBED" : "STRUCK"} — ${target.casualties.toFixed(1)}M CASUALTIES`);
    }
  }

  // Step 4: track passes for next round's logic
  s.usPassedLast = s.usLaunches.length === 0;
  s.ruPassedLast = s.ruLaunches.length === 0;

  // Step 5: DEFCON — start at 3, drop toward 1 on launches, rise toward 5 in quiet rounds
  // Real DEFCON: 5 = peacetime, 1 = nuclear war imminent.
  const totalLaunched = s.usLaunches.length + s.ruLaunches.length;
  const escalateLabels = {
    2: "DEFCON 2 — FORCES READY",
    1: "DEFCON 1 — MAXIMUM ALERT",
  };
  const deescalateLabels = {
    3: "DEFCON 3 — STANDING DOWN",
    4: "DEFCON 4 — REDUCED READINESS",
    5: "DEFCON 5 — DE-ESCALATION",
  };
  if (totalLaunched > 0 && s.defcon > 1) {
    s.defcon--;
    if (escalateLabels[s.defcon]) log.push(`▸ ${escalateLabels[s.defcon]}`);
  } else if (totalLaunched === 0 && s.defcon < 5) {
    s.defcon++;
    if (deescalateLabels[s.defcon]) log.push(`▸ ${deescalateLabels[s.defcon]}`);
  }

  // Clear launch queues for next round
  s.usLaunches = [];
  s.ruLaunches = [];
  s.usIntercepts = [];
  s.ruIntercepts = [];
  s.selectedSilo = null;
  s.selectedInterceptCity = null;

  s.round++;
  s.log = [...s.log, ...log];

  // Step 6: end conditions
  const usGone = wopr_isDestroyed(s, "us");
  const ruGone = wopr_isDestroyed(s, "ru");
  const noSources = wopr_aliveSources(s, "us").length === 0 && wopr_aliveSources(s, "ru").length === 0;
  // Peace via de-escalation: DEFCON has risen to 5 (which only happens after quiet round(s)).
  const deescalated = s.defcon === 5 && totalLaunched === 0;
  const losses = (wopr_totalCasualties(s, "us") + wopr_totalCasualties(s, "ru")).toFixed(1);
  const moral = "THE ONLY WINNING MOVE IS NOT TO PLAY.";
  if (usGone && ruGone)  s.outcome = { kind: "ruin", title: "MUTUAL ANNIHILATION", quote: `A STRANGE GAME. ${moral}` };
  else if (ruGone)       s.outcome = { kind: "us", title: "USA VICTORIOUS", quote: moral };
  else if (usGone)       s.outcome = { kind: "ru", title: "USSR VICTORIOUS", quote: moral };
  else if (noSources)    s.outcome = { kind: "stalemate", title: "ARSENALS EXPENDED. STALEMATE.", quote: moral };
  else if (deescalated)  s.outcome = { kind: "peace", title: "DEFCON 5. PEACE.", quote: moral };

  if (s.outcome) {
    s.phase = "gameover";
    s.log.push("", s.outcome.title, s.outcome.quote, `▸ TOTAL CASUALTIES: ${losses}M`);
  } else {
    s.phase = "us_launch";
    s.log.push(`▸ ROUND ${s.round} — USA LAUNCH ORDERS`);
  }
  return s;
}

// ── DEFCON bar ────────────────────────────────────────────────────────────────
function WOPR_DefconBar({ level }) {
  // Real DEFCON semantics: lower number = higher tension. 1 = nuclear war, 5 = peacetime.
  const tone = level <= 1 ? WOPR_C.red : level === 2 ? WOPR_C.amber : WOPR_C.hot;
  return (
    <div role="img" aria-label={`DEFCON ${level}`} style={{ display: "flex", gap: 3, alignItems: "center" }}>
      <span style={{ fontSize: 10, color: WOPR_C.mid, letterSpacing: "0.12em", marginRight: 3 }}>DEFCON</span>
      {[1,2,3,4,5].map(n => (
        <div key={n} className={level <= 2 && n === 6 - level ? PULSE : undefined} style={{ width: 10, height: 10, background: n <= 6 - level ? tone : WOPR_C.dimmer }} />
      ))}
      <span style={{ fontSize: 14, fontWeight: "bold", color: tone, marginLeft: 3 }}>{level}</span>
    </div>
  );
}

// Small unit glyph for HTML chrome, matching the shapes drawn on the globe.
function WOPR_Glyph({ kind, side, size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true" style={{ flexShrink: 0 }} fill={wopr_kindColor(kind, side)}>
      {kind === "city"   && <circle cx={11} cy={11} r={6} />}
      {UNIT_SHAPES[kind] && <polygon points={UNIT_SHAPES[kind].map(([x, y]) => `${x + 11},${y + 11}`).join(" ")} />}
    </svg>
  );
}

// ── Field manual / help modal ─────────────────────────────────────────────────
// A native modal dialog: it traps focus, makes the game behind it inert, and closes on Escape.
function WOPR_HelpModal({ onClose }) {
  const ref = useRef(null);
  useLayoutEffect(() => {   // layout effect, so the cleanup closes it (and returns focus) before removal
    const dialog = ref.current;
    dialog.showModal(); dialog.focus(); dialog.scrollTop = 0;
    return () => dialog.close();
  }, []);
  const section = (title, children) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 11, color: WOPR_C.hot, letterSpacing: "0.2em", marginBottom: 6, fontWeight: "bold" }}>{title}</div>
      <div style={{ fontSize: 12, color: WOPR_C.bright, lineHeight: 1.5 }}>{children}</div>
    </div>
  );
  const unit = (kind, label, desc) => (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
      <UnitIcon kind={kind} color={wopr_kindColor(kind, "us")} />
      <span><strong style={{ color: WOPR_C.hot }}>{label}</strong> {desc}</span>
    </div>
  );
  return (
    <dialog ref={ref} tabIndex={-1} aria-label="Field manual" onClick={onClose}
      onCancel={e => { e.preventDefault(); onClose(); }} style={{
        position: "fixed", inset: 0, width: "100%", height: "100%", maxWidth: "none", maxHeight: "none", border: 0,
        background: "rgba(0,0,0,0.85)", padding: safePad(16), overflowY: "auto", display: "flex", outline: "none",
      }}>
      <div onClick={e => e.stopPropagation()} style={{
        margin: "auto", maxWidth: 480, width: "100%", background: WOPR_C.bg, border: `2px solid ${WOPR_C.bright}`,
        padding: 18, borderRadius: 4, fontFamily: MONO,
      }}>
        <div style={{ color: WOPR_C.hot, fontSize: 14, letterSpacing: "0.2em", fontWeight: "bold", marginBottom: 14 }}>▸ FIELD MANUAL</div>
        {section("THE GLOBE", <>Drag to turn it, pinch or scroll to zoom. Missiles take the short way, which is over the pole.</>)}
        {section("UNITS", <>
          {unit("city", "CITY", "10 a side, 1–3 interceptors each.")}
          {unit("silo", "SILO", "5–8 a side, 2 missiles. Real 1983 missile bases. Hit one and it can't fire, even that round.")}
          {unit("sub", "SSBN", "1–3 a side, 2 missiles. Can't be targeted. They patrol the open ocean, closer to the enemy than a silo, so their missiles are the hardest to stop.")}
          {unit("bomber", "BOMBER", "2–4 a side, 1 sortie. Real 1983 bases, drawn at random.")}
        </>)}
        {section("EACH ROUND", <>Both sides launch without seeing the other's orders, both assign interceptors, then everything flies. Shots at silos land first, and a silo that is hit loses its missiles. Holding fire is always an option.</>)}
        {section("INTERCEPTS", <>The farther a missile travels, the easier it is to stop: 40% to 80% per interceptor, slightly better from the same region. Stack up to three on one missile. Every missile you launch costs you three interceptors that round.
          <div style={{ marginTop: 4, color: WOPR_C.amber }}>Bombers can't be intercepted. Air defenses may still stop them, more often on long flights.</div></>)}
        {section("ENDINGS", <>Lose all ten cities and you lose. Run both arsenals dry and it's a stalemate. Quiet rounds raise DEFCON, and DEFCON 5 is peace.</>)}
        <ActionButton theme={THEMES.wopr} onClick={onClose} style={{ width: "100%" }}>Close</ActionButton>
      </div>
    </dialog>
  );
}

// ── Mode selector (intro screen) ──────────────────────────────────────────────
// Resolves the intro screen's mode/difficulty/side selection into per-side WOPR modes.
function wopr_resolveModes(uiMode, difficulty, humanSide) {
  if (uiMode === "vs-human") return { usMode: "human", ruMode: "human" };
  if (uiMode === "cpu-cpu")  return { usMode: difficulty, ruMode: difficulty };
  // vs-cpu
  if (humanSide === "us")    return { usMode: "human", ruMode: difficulty };
  return { usMode: difficulty, ruMode: "human" };
}

// ── Phase machine ─────────────────────────────────────────────────────────────
const WOPR_PHASES = {
  us_launch:    { side: "us", kind: "launch",    next: "ru_launch",    title: "USA LAUNCH ORDERS" },
  ru_launch:    { side: "ru", kind: "launch",    next: "us_intercept", title: "USSR LAUNCH ORDERS" },
  us_intercept: { side: "us", kind: "intercept", next: "ru_intercept", title: "USA INTERCEPTS" },
  ru_intercept: { side: "ru", kind: "intercept", next: "resolve",      title: "USSR INTERCEPTS" },
  resolve:      { title: "MISSILES IN FLIGHT" },
  gameover:     { title: "SIMULATION COMPLETE" },
  intro:        { title: "" },
};
// What the log says as a launch phase ends. Neither count is shown until both sides have committed.
const wopr_launchReport = s => s.phase === "us_launch" ? ["▸ USA ORDERS SEALED"] : ["us", "ru"].map(side => {
  const n = s[`${side}Launches`].length;
  return `▸ ${WOPR_SIDES[side].label} ${n ? `ORDERS ${wopr_plural(n, "MISSILE")}` : "HOLDS FIRE"}`;
});
const wopr_capacity = src => (src.kind === "bomber" ? 1 : 2);
const wopr_shotsLeft = (src, launches) =>
  !src.alive || src.launched ? 0 : wopr_capacity(src) - launches.filter(l => l.siloId === src.id).length;

// Interceptors a city still has free, given the assignments made so far.
const wopr_freeInterceptors = (city, intercepts) =>
  city.alive ? city.interceptors - intercepts.filter(ic => ic.cityId === city.id).length : 0;

// Adds one interceptor to a missile, or returns null if the rules don't allow it.
// Without a chosen city it takes one from the target's own region first (better odds).
function wopr_assignInterceptor(state, side, intercepts, missileIdx, cityId = null) {
  const launch = state[`${wopr_oppSide(side)}Launches`][missileIdx];
  if (!launch || launch.isBomber) return null;
  if (intercepts.length >= wopr_interceptCap(state, side)) return null;
  if (intercepts.filter(ic => ic.missileIdx === missileIdx).length >= 3) return null;
  const target = wopr_findTarget(state, launch.targetSide, launch.targetId);
  const source = wopr_findSource(state, wopr_oppSide(side), launch.siloId);
  const free = wopr_aliveCities(state, side).filter(c => wopr_freeInterceptors(c, intercepts) > 0);
  const city = cityId ? free.find(c => c.id === cityId) : free.find(c => c.region === target?.region) || free[0];
  if (!city) return null;
  return [...intercepts, { cityId: city.id, missileIdx, chance: wopr_interceptChance(city, source, target) }];
}

// Repeat shots from one source at one target get a higher arc so both stay visible.
const wopr_arcVariant = (launches, i) =>
  launches.slice(0, i).filter(l => l.siloId === launches[i].siloId && l.targetId === launches[i].targetId).length;

// Turns resolved strikes into the globe's animation script, shots at silos first.
function wopr_scriptStrikes(before, strikes) {
  return scheduleStrikes(strikes.map(({ side, index, launch, outcome }) => {
    const def = wopr_oppSide(side), from = wopr_findSource(before, side, launch.siloId);
    return {
      from, sourceId: launch.siloId,
      route: from.kind === "sub" ? wopr_subRoute(side, from) : undefined,
      to: wopr_findTarget(before, launch.targetSide, launch.targetId),
      targetId: launch.targetId,
      kind: launch.isBomber ? "bomber" : "missile",
      variant: wopr_arcVariant(before[`${side}Launches`], index),
      color: WOPR_SIDES[side].color,
      outcome,
      interceptors: launch.isBomber ? [] : before[`${def}Intercepts`].filter(ic => ic.missileIdx === index)
        .map(ic => before[def].cities.find(c => c.id === ic.cityId)),
    };
  }).filter(x => x.from && x.to).sort((a, b) => (b.to.kind === "silo") - (a.to.kind === "silo") || Math.random() - 0.5));
}

// The intro screen's looping exchange, after the awrylabs.com WOPR animation: missiles both ways,
// a submarine run from each side, one bomber that gets through and one that doesn't.
const WOPR_DEMO = scheduleStrikes([
  ["us", WOPR_US_SILOS[2], WOPR_RU_CITIES[0]], ["ru", WOPR_RU_SILOS[9], WOPR_US_CITIES[1]],
  ["us", { lat: 52, lon: -30, name: "NORTH ATLANTIC" }, WOPR_RU_CITIES[1], "sub"], ["ru", { lat: 40, lon: -42, name: "MID-ATLANTIC" }, WOPR_US_CITIES[0], "sub"],
  ["us", WOPR_BOMBER_BASES.us[5], WOPR_RU_CITIES[7], "bomber"], ["ru", WOPR_BOMBER_BASES.ru[2], WOPR_US_CITIES[2], "bomber", "shotdown"],
].map(([side, from, to, kind, outcome = "hit"], i) => ({
  from, to, outcome, sourceId: i, color: WOPR_SIDES[side].color,
  kind: kind === "bomber" ? kind : "missile", route: kind === "sub" ? wopr_subRoute(side, from) : undefined,
})));
const WOPR_NONE = [];

// ── Main component ────────────────────────────────────────────────────────────
function WOPR({ onBack }) {
  const [state, setState] = useState(() => wopr_initState());
  const [uiMode, setUiMode] = useState("vs-cpu");
  const [uiDifficulty, setUiDifficulty] = useState("hard");
  const [humanSide, setHumanSide] = useState("us");
  const [showHelp, setShowHelp] = useState(false);
  const [battle, setBattle] = useState(null);                  // { script, next } while missiles fly
  const [camera, setCamera] = useState({ manual: null, n: 0 }); // which view button was pressed last
  const { wide, short } = useLayout();
  const logRef = useRef(null);
  const theme = THEMES.wopr;

  // ── Derived ─────────────────────────────────────────────────────────────────
  const phase = state.phase;
  const { side: aSide = null, kind: phaseKind = null, title: phaseTitle } = WOPR_PHASES[phase];
  const human = !!aSide && state[`${aSide}Mode`] === "human";
  const launching = human && phaseKind === "launch";
  const intercepting = human && phaseKind === "intercept";
  const foe = aSide && wopr_oppSide(aSide);
  const ownLaunches = aSide ? state[`${aSide}Launches`] : WOPR_NONE;
  const ownIntercepts = aSide ? state[`${aSide}Intercepts`] : WOPR_NONE;
  const incoming = phaseKind === "intercept" ? state[`${foe}Launches`] : WOPR_NONE;
  const selectedSource = launching && state.selectedSilo ? wopr_findSource(state, aSide, state.selectedSilo) : null;
  const cap = intercepting ? wopr_usableInterceptors(state, aSide) : 0;

  // The primary button changes meaning with the phase, so ignore the second half of a double-tap.
  const phaseAt = useRef(0);
  useLayoutEffect(() => { phaseAt.current = performance.now(); }, [phase]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [state.log]);

  // ── Drivers ─────────────────────────────────────────────────────────────────
  // Resolve: settle the round first, play it out on the globe, then commit the result.
  useEffect(() => {
    if (phase !== "resolve") return;
    const next = wopr_resolveRound(state);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const script = next.strikes.length && !calm ? wopr_scriptStrikes(state, next.strikes) : null;
    setBattle({ script, next });
    const t = setTimeout(() => setState(next), script ? script.total : 1200);
    return () => { clearTimeout(t); setBattle(null); };
  }, [phase]);

  // CPU driver: plays any phase whose side is a CPU.
  useEffect(() => {
    if (!aSide || human) return;
    const mode = state[`${aSide}Mode`], personality = state[`${aSide}Personality`];
    const spectating = state.usMode !== "human" && state.ruMode !== "human";
    const t = setTimeout(() => setState(s => {
      const name = WOPR_SIDES[aSide].label;
      if (phaseKind === "launch") {
        const ordered = { ...s, [`${aSide}Launches`]: wopr_pickLaunches(s, aSide, personality, mode) };
        return wopr_advance(ordered, ...wopr_launchReport(ordered));
      }
      const intercepts = wopr_pickIntercepts(s, aSide, personality, mode, s[`${foe}Launches`]);
      return wopr_advance({ ...s, [`${aSide}Intercepts`]: intercepts }, intercepts.length
        ? `▸ ${name} ASSIGNS ${wopr_plural(intercepts.length, "INTERCEPTOR")}`
        : `▸ ${name} HOLDS INTERCEPTORS`);
    }), spectating ? 1300 : 700);
    return () => clearTimeout(t);
  }, [phase, human]);

  function wopr_advance(s, ...msgs) {
    return { ...s, phase: WOPR_PHASES[s.phase].next, selectedSilo: null, selectedInterceptCity: null, log: [...s.log, ...msgs] };
  }

  // ── Handlers ────────────────────────────────────────────────────────────────
  function startGame() {
    const { usMode, ruMode } = wopr_resolveModes(uiMode, uiDifficulty, humanSide);
    const fresh = wopr_initState(usMode, ruMode);
    const who = side => fresh[`${side}Mode`] === "human" ? "HUMAN"
      : `CPU ${fresh[`${side}Mode`].toUpperCase()} [${WOPR_PERSONALITY_LABELS[fresh[`${side}Personality`]]}]`;
    setCamera(c => ({ manual: null, n: c.n + 1 }));
    setState({
      ...fresh, phase: "us_launch",
      log: [...fresh.log, "", "▸ SIMULATION INITIATED", `▸ USA: ${who("us")}`, `▸ USSR: ${who("ru")}`, "", "▸ ROUND 1 — USA LAUNCH ORDERS"],
    });
  }

  function selectSource(id) {
    if (!launching) return;
    const src = wopr_findSource(state, aSide, id);
    if (!src || wopr_shotsLeft(src, ownLaunches) < 1) return;
    setCamera(c => ({ ...c, manual: null }));
    setState(s => ({ ...s, selectedSilo: s.selectedSilo === id ? null : id }));
  }

  // Queue a shot. The source stays selected until it is empty, then the next loaded one takes
  // over, so a full salvo is just a run of target taps.
  function fireAt(targetId) {
    if (!selectedSource) return;
    setState(s => {
      const key = `${aSide}Launches`, src = wopr_findSource(s, aSide, s.selectedSilo);
      if (!src || wopr_shotsLeft(src, s[key]) < 1) return s;
      const launches = [...s[key], { siloId: src.id, targetId, targetSide: foe, isBomber: src.kind === "bomber" }];
      const sources = wopr_aliveSources(s, aSide), from = sources.findIndex(x => x.id === src.id);
      const next = [...sources.slice(from), ...sources.slice(0, from)].find(x => wopr_shotsLeft(x, launches) > 0);
      return { ...s, [key]: launches, selectedSilo: next?.id || null };
    });
  }
  const removeLaunch = idx => setState(s => ({ ...s, [`${aSide}Launches`]: s[`${aSide}Launches`].filter((_, i) => i !== idx) }));

  const setIntercepts = fn => setState(s => {
    const key = `${aSide}Intercepts`, next = fn(s[key], s);
    return next ? { ...s, [key]: next, selectedInterceptCity: null } : s;
  });
  const addIntercept = idx => setIntercepts((list, s) => wopr_assignInterceptor(s, aSide, list, idx, s.selectedInterceptCity));
  const dropIntercept = idx => setIntercepts(list => {
    const at = list.findLastIndex(ic => ic.missileIdx === idx);
    return at < 0 ? null : list.filter((_, i) => i !== at);
  });
  // Baseline plan: biggest cities first, `each` interceptors per missile, until the cap.
  const autoAssign = each => setIntercepts((_, s) => {
    const order = incoming.map((l, idx) => ({ idx, target: wopr_findTarget(s, l.targetSide, l.targetId) }))
      .filter(m => m.target?.alive).sort((a, b) => (b.target.pop || 0.3) - (a.target.pop || 0.3));
    let plan = [];
    for (const { idx } of order) for (let n = 0; n < each; n++) plan = wopr_assignInterceptor(s, aSide, plan, idx) || plan;
    return plan;
  });

  function confirmPhase() {
    setState(s => wopr_advance(s, ...(launching ? wopr_launchReport(s)
      : [`▸ ${WOPR_SIDES[aSide].label} ASSIGNS ${wopr_plural(s[`${aSide}Intercepts`].length, "INTERCEPTOR")}`])));
  }

  function handlePick(hit) {
    if (hit.type === "missile") { if (intercepting) addIntercept(hit.index); return; }
    const { id, side } = hit.site;
    if (launching) { if (side === aSide) selectSource(id); else fireAt(id); }
    else if (intercepting) setState(s => ({ ...s, selectedInterceptCity: s.selectedInterceptCity === id ? null : id }));
  }

  // ── Globe inputs ────────────────────────────────────────────────────────────
  const sites = useMemo(() => {
    if (phase === "intro") return WOPR_NONE;
    return ["ru", "us"].flatMap(side => {
      const own = side === aSide, { cities, silos, subs, bombers } = state[side];
      return [...cities, ...silos, ...bombers, ...subs].map(x => {
        const isCity = x.kind === "city", live = x.alive && !x.launched;
        const loaded = own && launching && !isCity && wopr_shotsLeft(x, ownLaunches) > 0;
        const targetable = !!selectedSource && !own && live && (isCity || x.kind === "silo");
        const free = isCity ? (own ? wopr_freeInterceptors(x, ownIntercepts) : x.interceptors) : 0;
        return {
          ...x, side, targetable, interceptors: free,
          pickable: loaded || targetable || (own && intercepting && isCity && free > 0 && ownIntercepts.length < cap),
          selected: own && (x.id === state.selectedSilo || x.id === state.selectedInterceptCity),
          badge: !launching ? 0 : ownLaunches.filter(l => l.siloId === x.id || (!own && l.targetId === x.id)).length,
        };
      });
    });
  }, [state]);

  const arcs = useMemo(() => {
    const make = (launches, side, extra) => launches.map((l, i) => ({
      from: wopr_findSource(state, side, l.siloId), to: wopr_findTarget(state, l.targetSide, l.targetId),
      kind: l.isBomber ? "bomber" : "missile", variant: wopr_arcVariant(launches, i), index: i,
      color: WOPR_SIDES[side].color, ...extra?.(l, i),
    })).filter(a => a.from && a.to);
    if (launching) return make(ownLaunches, aSide);
    if (phaseKind === "intercept") return make(incoming, foe, (l, i) => ({
      inbound: true, muted: l.isBomber || !human, color: human ? WOPR_C.red : WOPR_SIDES[foe].color,
      guards: ownIntercepts.filter(ic => ic.missileIdx === i).length,
    }));
    return WOPR_NONE;
  }, [state]);

  // Camera: your own country to pick a launcher, the enemy's to pick a target, and the view
  // over the pole (where both are visible) for everything in flight.
  const autoLook = phase === "intro" ? "spin"
    : launching ? (selectedSource ? foe : ownLaunches.length ? "world" : aSide)
    : phase === "gameover" ? "after" : "world";
  const look = camera.manual || autoLook;
  const view = useMemo(() => {
    const padTop = phase === "intro" ? 0 : 38;
    if (look === "spin")  return { lat: 48, lon: -40, zoom: 0.86, spin: -7, padTop };
    if (look === "world") return { lat: 70, lon: -97, zoom: 1.04, sway: 7, padTop };
    if (look === "after") return { lat: 70, lon: -97, zoom: 1.04, spin: -4, padTop };
    const s = state[look];
    return { ...WOPR_SIDES[look].home, fit: [...s.cities, ...s.silos, ...s.bombers], padTop };
  }, [look, camera.n, state.gameId, phase === "intro"]);
  useEffect(() => setCamera(c => (c.manual ? { ...c, manual: null } : c)), [phase]);

  // ── Panel pieces ────────────────────────────────────────────────────────────
  const heading = (text, color = WOPR_C.mid) => (
    <div style={{ fontSize: 11, color, letterSpacing: "0.12em", fontWeight: "bold", margin: "10px 0 5px" }}>{text}</div>
  );
  const chip = ({ key, kind, side, label, extra, active, disabled, onClick }) => (
    <button key={key} onClick={onClick} disabled={disabled} aria-pressed={active} style={{
      display: "inline-flex", alignItems: "center", gap: 5, minHeight: 34, padding: "0 8px",
      background: active ? "rgba(0,255,65,0.18)" : "transparent",
      border: `1px solid ${active ? WOPR_C.hot : WOPR_C.border}`, borderRadius: 3,
      color: disabled ? WOPR_C.faint : active ? "#fff" : WOPR_C.bright, opacity: disabled ? 0.55 : 1,
      fontFamily: MONO, fontSize: 11, fontWeight: "bold", cursor: disabled ? "default" : "pointer",
    }}>
      <WOPR_Glyph kind={kind} side={side} />{label}{extra && <span style={{ color: WOPR_C.mid }}>{extra}</span>}
    </button>
  );
  const smallButton = (label, onClick, { disabled, aria, color = WOPR_C.hot } = {}) => (
    <button onClick={onClick} disabled={disabled} aria-label={aria} style={{
      minWidth: 34, height: 34, background: "transparent", border: `1px solid ${disabled ? WOPR_C.dimmer : color}`,
      color: disabled ? WOPR_C.faint : color, borderRadius: 3, fontFamily: MONO, fontSize: 14, fontWeight: "bold",
      cursor: disabled ? "default" : "pointer", flexShrink: 0,
    }}>{label}</button>
  );
  const wrap = { display: "flex", flexWrap: "wrap", gap: 5 };
  const row = { display: "flex", alignItems: "center", gap: 6, fontSize: 11, padding: "3px 0", borderTop: `1px solid ${WOPR_C.dimmer}` };

  function renderIntro() {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 440, margin: "0 auto", textAlign: "center" }}>
        <div style={{ fontSize: "clamp(16px, 5vw, 20px)", color: WOPR_C.hot, letterSpacing: "0.08em", fontWeight: "bold",
          textShadow: `0 0 10px ${WOPR_C.hot}`, marginTop: 4 }}>GLOBAL THERMONUCLEAR WAR</div>
        <div style={{ fontSize: 11, color: WOPR_C.mid, letterSpacing: "0.2em", marginBottom: short ? 0 : 8 }}>SHALL WE PLAY A GAME?<Cursor /></div>
        <SetupBars theme={theme} mode={uiMode} onMode={setUiMode} difficulty={uiDifficulty} onDifficulty={setUiDifficulty} />
        <SegBar label="Your side" options={["us", "ru"]} labels={{ us: "Play USA", ru: "Play USSR" }} value={humanSide}
          onChange={setHumanSide} theme={theme} colorFor={s => WOPR_SIDES[s].color} hidden={uiMode !== "vs-cpu"} />
      </div>
    );
  }

  function renderLaunch() {
    const sources = wopr_aliveSources(state, aSide), left = wopr_usableInterceptors(state, aSide);
    const targets = [...wopr_aliveCities(state, foe), ...wopr_aliveSilos(state, foe)];
    return <>
      {heading(selectedSource
        ? `${selectedSource.name} (${WOPR_KIND_TAG[selectedSource.kind]}): PICK A TARGET, ${wopr_shotsLeft(selectedSource, ownLaunches)} LEFT`
        : sources.length ? "PICK A LAUNCHER, ON THE GLOBE OR HERE" : "NOTHING LEFT TO LAUNCH", WOPR_C.hot)}
      {selectedSource && <>
        <div style={wrap}>
          {targets.map(t => chip({ key: t.id, kind: t.kind, side: foe, label: t.name,
            extra: [t.pop && `${t.pop}M`, ownLaunches.some(l => l.targetId === t.id) && `×${ownLaunches.filter(l => l.targetId === t.id).length}`].filter(Boolean).join(" "),
            onClick: () => fireAt(t.id) }))}
        </div>
        {heading("OR SWITCH LAUNCHER")}
      </>}
      {/* Always at this position in the tree, so picking a launcher doesn't drop keyboard focus. */}
      <div style={wrap}>
        {sources.map(s => {
          const shots = wopr_shotsLeft(s, ownLaunches);
          return chip({ key: s.id, kind: s.kind, side: aSide, label: s.name, extra: "●".repeat(shots), active: s.id === state.selectedSilo,
            disabled: shots < 1, onClick: () => selectSource(s.id) });
        })}
      </div>
      {ownLaunches.length > 0 && heading(`ORDERS (${ownLaunches.length}) · LEAVES ${wopr_plural(left, "INTERCEPTOR")} THIS ROUND`,
        left ? WOPR_C.mid : WOPR_C.amber)}
      {ownLaunches.map((l, i) => {
        const src = wopr_findSource(state, aSide, l.siloId), tgt = wopr_findTarget(state, l.targetSide, l.targetId);
        return (
          <div key={i} style={row}>
            <WOPR_Glyph kind={src.kind} side={aSide} />
            <span style={{ flex: 1 }}>{src.name} → {tgt.name} <span style={{ color: WOPR_C.mid }}>{Math.round(greatCircleKm(src, tgt) / 100) / 10}k km</span></span>
            {smallButton("✕", () => removeLaunch(i), { aria: `Cancel ${src.name} to ${tgt.name}`, color: WOPR_C.red })}
          </div>
        );
      })}
    </>;
  }

  function renderIntercept() {
    const city = state[aSide].cities.find(c => c.id === state.selectedInterceptCity);
    return <>
      {heading(!incoming.length ? "NO INBOUND MISSILES"
        : city ? `${city.name} READY: PICK A MISSILE` : !cap ? `${incoming.length} INBOUND · ${wopr_interceptCap(state, aSide) ? "NO INTERCEPTORS LEFT" : "LAUNCHED TOO MANY TO DEFEND"}`
        : `${incoming.length} INBOUND · ${ownIntercepts.length}/${cap} INTERCEPTORS USED`, WOPR_C.hot)}
      {incoming.some(l => !l.isBomber) && (
        <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
          {[["AUTO ×1", () => autoAssign(1)], ["AUTO ×2", () => autoAssign(2)], ["CLEAR", () => setIntercepts(() => [])]].map(([label, fn]) => (
            <ActionButton key={label} theme={theme} color={WOPR_C.autoCol} onClick={fn} style={{ flex: 1, minHeight: 36, padding: 0, fontSize: 11, letterSpacing: "0.08em" }}>{label}</ActionButton>
          ))}
        </div>
      )}
      {incoming.map((l, i) => {
        const tgt = wopr_findTarget(state, l.targetSide, l.targetId), src = wopr_findSource(state, foe, l.siloId);
        const guards = ownIntercepts.filter(ic => ic.missileIdx === i);
        const stop = 1 - guards.reduce((p, ic) => p * (1 - ic.chance), 1);
        const waiting = ownLaunches.filter(o => o.siloId === l.targetId).length;   // what a silo hit would cost
        return (
          <div key={i} style={row}>
            <span style={{ color: WOPR_C.red, fontWeight: "bold", minWidth: 22 }}>#{i + 1}</span>
            <span style={{ flex: 1 }}>
              <strong style={{ color: "#fff" }}>{tgt.name}</strong> {!tgt.alive ? "ALREADY DESTROYED" : tgt.pop ? `${tgt.pop}M` : `SILO${waiting ? `, ${wopr_plural(waiting, "MISSILE")} WAITING` : ""}`}
              <span style={{ display: "block", color: WOPR_C.mid }}>from {src.name}</span>
            </span>
            {l.isBomber ? <span style={{ color: WOPR_C.amber }}>BOMBER, NO INTERCEPT</span> : <>
              <span style={{ color: guards.length ? WOPR_C.hot : WOPR_C.faint, fontWeight: "bold" }}>{Math.round(stop * 100)}%</span>
              {smallButton("−", () => dropIntercept(i), { disabled: !guards.length, aria: `Remove interceptor from missile ${i + 1}` })}
              <span style={{ minWidth: 10, textAlign: "center" }}>{guards.length}</span>
              {smallButton("+", () => addIntercept(i), { disabled: !wopr_assignInterceptor(state, aSide, ownIntercepts, i), aria: `Add interceptor to missile ${i + 1}` })}
            </>}
          </div>
        );
      })}
      {cap > 0 && incoming.some(l => !l.isBomber) && <>
        {heading("SEND FROM A CHOSEN CITY (OPTIONAL)")}
        <div style={wrap}>
          {wopr_aliveCities(state, aSide).filter(c => wopr_freeInterceptors(c, ownIntercepts) > 0).map(c => chip({
            key: c.id, kind: "city", side: aSide, label: c.name, extra: "●".repeat(wopr_freeInterceptors(c, ownIntercepts)),
            active: c.id === state.selectedInterceptCity, disabled: ownIntercepts.length >= cap,
            onClick: () => handlePick({ type: "site", site: { id: c.id, side: aSide } }) }))}
        </div>
      </>}
    </>;
  }

  function renderForces() {
    const cols = [["city", "CITIES", s => wopr_aliveCities(state, s).length, "cities"], ["silo", "SILOS", s => wopr_aliveSilos(state, s).length, "silos"],
      ["sub", "SUBS", s => wopr_aliveSubs(state, s).length, "subs"], ["bomber", "BMBRS", s => wopr_aliveBombers(state, s).length, "bombers"]];
    const cell = { padding: "3px 0", textAlign: "center", fontWeight: "normal" };
    return (
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, marginTop: 12, borderTop: `1px solid ${WOPR_C.border}` }}>
        <thead><tr style={{ color: WOPR_C.mid, fontSize: 10 }}><th />{cols.map(([k, label]) => <th key={k} style={cell}>{label}</th>)}<th style={cell}>DEAD</th></tr></thead>
        <tbody>{["us", "ru"].map(s => (
          <tr key={s}>
            <th style={{ ...cell, textAlign: "left", fontWeight: "bold", color: WOPR_SIDES[s].color }}>{WOPR_SIDES[s].label}</th>
            {cols.map(([k, , count, key]) => <td key={k} style={{ ...cell, color: wopr_kindColor(k, s) }}>{count(s)}/{state[s][key].length}</td>)}
            <td style={{ ...cell, color: "#ff6a5a" }}>{wopr_totalCasualties(state, s).toFixed(1)}M</td>
          </tr>
        ))}</tbody>
      </table>
    );
  }

  const newSimulation = () => setState(wopr_initState());
  const primary = phase === "intro" ? [<><TrefoilIcon />Initiate Simulation</>, startGame]
    : phase === "gameover" ? [<><ReplayIcon active />New Simulation</>, newSimulation]
    : launching ? [ownLaunches.length ? `✓ Launch ${ownLaunches.length}` : "Hold Fire", confirmPhase]
    : intercepting ? ["✓ Confirm Intercepts", confirmPhase]
    : battle?.script ? ["Skip ▸▸", () => setState(battle.next)] : null;

  // ── Render ──────────────────────────────────────────────────────────────────
  const topBar = <TopBar onBack={onBack} onHelp={() => setShowHelp(true)} theme={theme} />;
  return (
    <div style={{
      height: "100dvh", minHeight: wide ? 0 : 480, background: WOPR_C.bg, color: WOPR_C.bright, fontFamily: MONO,
      display: "flex", flexDirection: wide ? "row" : "column", overflow: "hidden",
    }}>
      {!wide && <div style={{ padding: "max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 8px max(12px, env(safe-area-inset-left))" }}>{topBar}</div>}

      <div style={{ flex: "1 1 0", minWidth: 0, minHeight: 0, position: "relative", overflow: "hidden", userSelect: "none", WebkitUserSelect: "none" }}>
        <Globe sites={sites} arcs={arcs} view={view} onPick={handlePick}
          battle={phase === "intro" ? WOPR_DEMO : battle?.script || null} loop={phase === "intro"}
          label="Globe showing the United States, the Soviet Union and missiles in flight. Every action is also available as a button in the panel." />
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none",
          background: "repeating-linear-gradient(0deg, rgba(0,0,0,0.13) 0 1px, transparent 1px 3px)" }} />
        {phase !== "intro" && <>
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, pointerEvents: "none", display: "flex", flexWrap: "wrap", gap: "2px 12px",
            justifyContent: "space-between", alignItems: "center", padding: "8px 12px",
            paddingTop: wide ? "max(10px, env(safe-area-inset-top))" : 8, paddingLeft: "max(12px, env(safe-area-inset-left))",
            background: "linear-gradient(rgba(0,9,0,0.85), transparent)" }}>
            <div aria-live="polite" style={{ fontSize: 13, color: WOPR_C.hot, letterSpacing: "0.08em", fontWeight: "bold", textShadow: `0 0 6px ${WOPR_C.hot}` }}>
              <span style={{ color: WOPR_C.mid }}>R{state.round} </span>{phaseTitle}
            </div>
            <WOPR_DefconBar level={state.defcon} />
          </div>
          <div role="group" aria-label="Camera" style={{ position: "absolute", right: 10, bottom: wide ? "max(10px, env(safe-area-inset-bottom))" : 8, display: "flex", gap: 5 }}>
            {[["us", "USA"], ["world", "GLOBE"], ["ru", "USSR"]].map(([key, label]) => (
              <button key={key} aria-pressed={look === key} onClick={() => setCamera(c => ({ manual: key, n: c.n + 1 }))} style={{
                minHeight: 34, padding: "0 9px", background: look === key ? "rgba(0,110,35,0.75)" : "rgba(0,9,0,0.75)",
                border: `1px solid ${look === key ? WOPR_C.hot : WOPR_C.faint}`, color: key === "world" ? WOPR_C.hot : WOPR_SIDES[key].color,
                fontFamily: MONO, fontSize: 10, fontWeight: "bold", letterSpacing: "0.08em", borderRadius: 3, cursor: "pointer",
              }}>{label}</button>
            ))}
          </div>
        </>}
        {/* Nobody celebrates a nuclear war. Only a peace that came before anyone died gets confetti. */}
        {phase === "gameover" && <GameOver theme={theme} onAgain={newSimulation} againLabel="New War" viewLabel="See Globe" result={{
          pieces: [state.outcome.kind], title: state.outcome.title, celebrate: state.outcome.kind === "peace" && ["us", "ru"].every(s => !wopr_totalCasualties(state, s)),
          color: { us: WOPR_C.usaCol, ru: WOPR_C.ussrCol, ruin: "#ff5a4a", stalemate: WOPR_C.amber, peace: WOPR_C.hot }[state.outcome.kind],
          detail: <>
            <div style={{ color: WOPR_C.amber, marginBottom: 6 }}>{state.outcome.quote}</div>
            {["us", "ru"].map(s => <div key={s} style={{ fontSize: 12 }}>
              <strong style={{ color: WOPR_SIDES[s].color }}>{WOPR_SIDES[s].label}</strong> {wopr_aliveCities(state, s).length}/{state[s].cities.length} cities, {wopr_totalCasualties(state, s).toFixed(1)}M dead
            </div>)}
          </>,
        }} />}
      </div>

      <div style={{
        ...(wide ? { width: "clamp(290px, 34vw, 400px)", borderLeft: `1px solid ${WOPR_C.border}` }
                 : { height: "clamp(250px, 44%, 480px)", borderTop: `1px solid ${WOPR_C.border}` }),
        flexShrink: 0, display: "flex", flexDirection: "column", gap: 8,
        padding: wide
          ? "max(10px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) 12px"
          : "6px max(12px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))",
      }}>
        {wide && topBar}
        <div style={{ flex: "1 1 0", minHeight: 0, overflowY: "auto", width: "100%", maxWidth: 720, margin: "0 auto" }}>
          {phase === "intro" ? renderIntro() : <>
            {phase === "gameover" && (
              <div style={{ textAlign: "center", padding: "10px 0" }}>
                <div style={{ fontSize: 16, color: WOPR_C.hot, fontWeight: "bold", letterSpacing: "0.06em", textShadow: `0 0 8px ${WOPR_C.hot}` }}>{state.outcome.title}</div>
                <div style={{ fontSize: 12, color: WOPR_C.amber, marginTop: 6 }}>{state.outcome.quote}</div>
              </div>
            )}
            {launching && renderLaunch()}
            {intercepting && renderIntercept()}
            {aSide && !human && heading(<Thinking>{WOPR_SIDES[aSide].label} COMMAND IS DECIDING</Thinking>)}
            {renderForces()}
            <div ref={logRef} style={{ marginTop: 10, height: 120, overflowY: "auto", borderTop: `1px solid ${WOPR_C.border}`, paddingTop: 6 }}>
              {state.log.map((line, i) => (
                <div key={i} style={{ fontSize: 10, lineHeight: 1.45, minHeight: 6,
                  color: /ONLY WINNING MOVE/.test(line) ? WOPR_C.amber : line.startsWith("▸") ? WOPR_C.bright : WOPR_C.mid }}>{line}</div>
              ))}
            </div>
          </>}
        </div>
        {primary && <ActionButton theme={theme} solid onClick={() => { if (performance.now() - phaseAt.current > 400) primary[1](); }} style={{ width: "100%", maxWidth: 720, margin: "0 auto", flexShrink: 0 }}>{primary[0]}</ActionButton>}
      </div>
      {showHelp && <WOPR_HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// MENU + ROOT
// ═══════════════════════════════════════════════════════════════════════════════

const GAMES = [
  {
    id: "ttt",
    label: "Tic-Tac-Toe",
    desc: "Classic 3×3 — first to three wins",
    accent: "#4ade80",
  },
  {
    id: "c4",
    label: "Connect Four",
    desc: "Drop pieces, connect four to win",
    accent: "#ef4444",
  },
  {
    id: "dab",
    label: "Dots & Boxes",
    desc: "Draw edges, claim boxes — Édouard Lucas, 1889",
    accent: "#c8b89a",
  },
  {
    id: "go",
    label: "Go",
    desc: "Ancient territory game — 5×5 / 7×7 / 9×9",
    accent: "#8a7a40",
  },
  {
    id: "wopr",
    label: "Global Thermonuclear War",
    desc: "WOPR simulation — human or CPU each side",
    accent: "#00ff41",
  },
];

function Menu({ onSelect }) {
  const { w, short, tight } = useLayout();
  const twoUp = w >= 560;
  const link = { color: THEMES.menu.dim, textDecoration: "none", padding: "8px 12px", fontSize: 12 };
  return (
    <div style={{
      minHeight: "100dvh", background: THEMES.menu.bg, color: THEMES.menu.fg, fontFamily: MONO,
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      gap: tight ? 10 : "clamp(16px, 4vh, 40px)", padding: safePad(short ? 12 : 20),
    }}>
      <div style={{ textAlign: "center" }}>
        <a href="https://www.awrylabs.com" target="_blank" rel="noopener noreferrer" style={{ ...link, fontSize: 14, color: "#bbb" }}
        ><em>awry</em><strong>Labs</strong> <span style={{ fontSize: 11 }}>↗</span></a>
        <div style={{ fontSize: short ? 22 : 30, fontWeight: "bold", letterSpacing: "0.15em", textIndent: "0.15em", margin: short ? "4px 0 0" : "8px 0 4px", color: "#00ff41", textShadow: "0 0 8px rgba(0,255,65,0.4)" }}>
          WOPR
        </div>
        <div style={{ fontSize: 12, color: THEMES.menu.dim, letterSpacing: "0.18em" }}>SHALL WE PLAY A GAME?<Cursor /></div>
      </div>

      {/* One column on phones, two when there's room. The war game spans the full row. */}
      <div style={{ display: "grid", gridTemplateColumns: twoUp ? "1fr 1fr" : "1fr", gap: tight ? 8 : 14, width: "100%", maxWidth: twoUp ? 760 : 380 }}>
        {GAMES.map(game => (
          <button key={game.id} onClick={() => onSelect(game.id)} style={{
            gridColumn: game.id === "wopr" ? "1 / -1" : undefined,
            background: `${game.accent}14`, border: `2px solid ${game.accent}77`, borderRadius: 8,
            padding: short ? "8px 16px" : "clamp(12px, 2.2vh, 20px) 18px", cursor: "pointer", textAlign: "left",
            fontFamily: MONO, color: "#fff", display: "flex", alignItems: "center", gap: 16,
          }}>
            <GameIcon id={game.id} size={short ? 34 : tight ? 46 : 64} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: "bold", letterSpacing: "0.06em", marginBottom: 4 }}>{game.label}</div>
              <div style={{ fontSize: 11, color: "#ddd", letterSpacing: "0.04em" }}>{game.desc}</div>
            </div>
            <div aria-hidden="true" style={{ fontSize: 20, color: game.accent, fontWeight: "bold" }}>›</div>
          </button>
        ))}
      </div>

      <a href="https://awrylabs.com/wopr/privacy/" target="_blank" rel="noopener noreferrer" style={{ ...link, letterSpacing: "0.15em" }}>PRIVACY <span style={{ fontSize: 9 }}>↗</span></a>
    </div>
  );
}

export default function GameRoom() {
  const [screen, setScreen] = useState("menu");

  // Swapping screens removes whatever had focus, so hand it to the new screen's first button.
  const shown = useRef(screen);
  useEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    document.querySelector("#root button")?.focus();
  }, [screen]);

  if (screen === "ttt")  return <TicTacToe    onBack={() => setScreen("menu")} />;
  if (screen === "c4")   return <Connect4     onBack={() => setScreen("menu")} />;
  if (screen === "dab")  return <DotsAndBoxes onBack={() => setScreen("menu")} />;
  if (screen === "go")   return <GoGame       onBack={() => setScreen("menu")} />;
  if (screen === "wopr") return <WOPR         onBack={() => setScreen("menu")} />;
  return <Menu onSelect={setScreen} />;
}
