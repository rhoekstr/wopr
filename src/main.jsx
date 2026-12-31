import { Component, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import GameRoom from "./games.jsx";
import { IconStyles } from "./icons.jsx";

// A crash in a game shows a way back to the menu rather than a blank page.
class CrashGuard extends Component {
  state = { crashed: false };
  static getDerivedStateFromError() { return { crashed: true }; }
  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <div role="alert" style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 20, padding: 20, textAlign: "center" }}>
        <div>WOPR HIT AN ERROR. START A NEW GAME FROM THE MENU.</div>
        <button autoFocus onClick={() => {
          window.history.replaceState(null, "", window.location.pathname);  // or the same game would open again
          this.setState({ crashed: false });
        }} style={{
          minHeight: 44, padding: "0 20px", background: "#00ff41", color: "#000900", border: 0, borderRadius: 3, font: "bold 14px 'Courier New', monospace", cursor: "pointer",
        }}>BACK TO MENU</button>
      </div>
    );
  }
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <IconStyles />
    <CrashGuard><GameRoom /></CrashGuard>
  </StrictMode>
);
