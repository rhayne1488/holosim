import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import HoloSimGame from "./HoloSim/HoloSimGame.jsx";

createRoot(document.getElementById("root")).render(<StrictMode><HoloSimGame /></StrictMode>);
