import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import GameRoom from "./games.jsx";
import { IconStyles } from "./icons.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <IconStyles />
    <GameRoom />
  </StrictMode>
);
