import { render } from "preact";
import { startSession } from "./account/start.ts";
import { App } from "./app";
import "./styles/tokens.css";
import "./styles/motion.css";
import "./styles/themes.css";

const root = document.getElementById("app");
if (root) render(<App />, root);
startSession();
