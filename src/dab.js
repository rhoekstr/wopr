// Dots & Boxes rules and CPU player. No React here, so the CPU can think in a worker (dab.worker.js).

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export function dab_makeState(N) {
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

export function dab_apply(state, move, N) {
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

// `stopAt` is a clock time. Past it the search throws OUT_OF_TIME, however deep it is.
const OUT_OF_TIME = new Error("out of time");
function dab_minimax(state, N, mark, depth, alpha, beta, stopAt = Infinity) {
  if (performance.now() >= stopAt) throw OUT_OF_TIME;
  if (state.done) return (state.scores[mark] - state.scores[mark === "P1" ? "P2" : "P1"]) * 100;
  if (depth === 0) return dab_heuristic(state, N, mark);
  const moves = dab_legal(state, N);
  const isMyTurn = state.turn === mark;
  if (isMyTurn) {
    let best = -Infinity;
    for (const m of moves) {
      const score = dab_minimax(dab_apply(state, m, N), N, mark, depth-1, alpha, beta, stopAt);
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const score = dab_minimax(dab_apply(state, m, N), N, mark, depth-1, alpha, beta, stopAt);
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

export function dab_getCpuMove(state, N, mark, difficulty) {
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
  // Look one move further each time. A depth cut short by the clock is thrown away.
  try {
    for (let depth = 2; depth <= 12; depth++)
      bestMove = dab_bestAmong(candidates.map(m => ({ move: m, score: dab_minimax(dab_apply(state,m,N), N, mark, depth, -Infinity, Infinity, deadline) })));
  } catch (e) { if (e !== OUT_OF_TIME) throw e; }
  return bestMove;
}
