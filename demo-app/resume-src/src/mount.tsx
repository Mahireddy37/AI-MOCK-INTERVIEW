/**
 * Entry point used by the host application (web/app.js).
 *
 * The Resume Builder is compiled to a single ES module and mounted straight into the host page's
 * DOM - no iframe, no second server. It renders inside a shadow root so its Tailwind styles and
 * generic class names (.card, .btn, ...) cannot leak into, or be overridden by, the host's CSS.
 */
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation, useNavigate, useNavigationType } from "react-router-dom";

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
  /** Route to open first, e.g. "/session/abc/job" (default "/"). Lets the host restore a deep link. */
  initialPath?: string;
  /** Called whenever the user moves between Resume Builder steps, so the host can record a browser
   * history entry (Back/Forward and trackpad swipes then move one step at a time). */
  onRoute?: (path: string, replace: boolean) => void;
}

export interface ResumeBuilderHandle {
  unmount: () => void;
  /** Go to a Resume Builder route (used by the host when the browser's Back/Forward changes the URL). */
  navigate: (path: string) => void;
}

/** Lives inside the router: reports route changes to the host and lets the host drive navigation. */
function HostBridge({
  onRoute,
  registerNavigate,
}: {
  onRoute?: (path: string, replace: boolean) => void;
  registerNavigate: (fn: ((path: string) => void) | null) => void;
}) {
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();

  useEffect(() => {
    registerNavigate((path) => navigate(path));
    return () => registerNavigate(null);
  }, [navigate, registerNavigate]);

  useEffect(() => {
    onRoute?.(pathname, navType === "REPLACE");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return null;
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

  let navigateTo: ((path: string) => void) | null = null;
  const registerNavigate = (fn: ((path: string) => void) | null) => {
    navigateTo = fn;
  };

  // In-memory routing: the host owns the browser URL (it mirrors each step into the address bar and
  // history); the module routes among its own steps.
  const root = createRoot(container);
  root.render(
    <StrictMode>
      <MemoryRouter initialEntries={[options.initialPath || "/"]}>
        <HostBridge onRoute={options.onRoute} registerNavigate={registerNavigate} />
        <App />
      </MemoryRouter>
    </StrictMode>
  );

  return {
    unmount() {
      root.unmount();
      shadow.replaceChildren();
    },
    navigate(path: string) {
      navigateTo?.(path);
    },
  };
}
