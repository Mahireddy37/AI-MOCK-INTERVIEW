/**
 * Entry point used by the host application (web/app.js).
 *
 * The Resume Builder is compiled to a single ES module and mounted straight into the host page's
 * DOM - no iframe, no second server. It renders inside a shadow root so its Tailwind styles and
 * generic class names (.card, .btn, ...) cannot leak into, or be overridden by, the host's CSS.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";

import App from "./App";
import { configureApi } from "./api/client";
import { configureHost } from "./host";
import styles from "./index.css?inline";

export interface ResumeBuilderOptions {
  /** Base URL of the Resume Builder API (from the host's /api/config). */
  apiBase: string;
  /** Returns the host's current auth token, so login/session is shared. */
  getToken: () => string | null;
  /** Called when the user presses "Home" on the Resume Builder's start page. */
  onHome?: () => void;
}

export interface ResumeBuilderHandle {
  unmount: () => void;
}

export function mountResumeBuilder(host: HTMLElement, options: ResumeBuilderOptions): ResumeBuilderHandle {
  configureApi({ baseUrl: options.apiBase, getToken: options.getToken });
  configureHost({ onHome: options.onHome });

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  shadow.replaceChildren();

  const style = document.createElement("style");
  style.textContent = styles;
  const container = document.createElement("div");
  shadow.append(style, container);

  // In-memory routing: the host owns the browser URL; the module routes among its own steps.
  const root = createRoot(container);
  root.render(
    <StrictMode>
      <MemoryRouter>
        <App />
      </MemoryRouter>
    </StrictMode>
  );

  return {
    unmount() {
      root.unmount();
      shadow.replaceChildren();
    },
  };
}
