// Thinks about one Dots & Boxes move off the main thread, so the screen stays live for the 3 to 6
// seconds that Hard and Impossible take.
import { dab_getCpuMove } from "./dab.js";

onmessage = ({ data: { state, N, difficulty } }) => postMessage(dab_getCpuMove(state, N, state.turn, difficulty));
