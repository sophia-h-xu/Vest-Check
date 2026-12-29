// The page starts here: it puts the App component into index.html's empty <div>.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html is missing the root element.");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
