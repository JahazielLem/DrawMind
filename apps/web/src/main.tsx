import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { Toasts } from "./ui";
import "./styles.css";
import { board } from "./board";

// debugging handle in development builds
if (import.meta.env.DEV) (window as any).drawmind = board;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <Toasts />
  </React.StrictMode>,
);
