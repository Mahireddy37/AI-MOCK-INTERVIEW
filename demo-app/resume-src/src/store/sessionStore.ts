import { create } from "zustand";

import { api } from "@/api/client";
import type { TailoredResume } from "@/types/resume";
import type { SessionDetail } from "@/types/session";

export const STEPS = ["job", "processing", "review"] as const;
export type Step = (typeof STEPS)[number];

interface SessionState {
  session: SessionDetail | null;
  loading: boolean;
  error: string | null;

  clearError: () => void;

  loadSession: (id: string) => Promise<void>;
  createSession: () => Promise<string>;
  createDemoSession: () => Promise<string>;
  uploadResume: (file: File) => Promise<void>;
  setJdText: (text: string) => Promise<void>;
  uploadJd: (file: File) => Promise<void>;
  runAnalysis: () => Promise<void>;
  generate: () => Promise<void>;
  updateEditedResume: (resume: TailoredResume) => Promise<void>;
  resetEdits: () => Promise<void>;
  regenerate: (payload: { target: string; entry_index?: number; bullet_index?: number; instruction?: string }) => Promise<void>;
  reset: () => void;
}

async function guarded<T>(set: (partial: Partial<SessionState>) => void, fn: () => Promise<T>): Promise<T | undefined> {
  set({ loading: true, error: null });
  try {
    const result = await fn();
    set({ loading: false });
    return result;
  } catch (err) {
    set({ loading: false, error: err instanceof Error ? err.message : "Something went wrong" });
    return undefined;
  }
}

export const useSessionStore = create<SessionState>((set, get) => ({
  session: null,
  loading: false,
  error: null,

  clearError: () => set({ error: null }),

  loadSession: async (id) => {
    await guarded(set, async () => {
      const session = await api.getSession(id);
      set({ session });
    });
  },

  createSession: async () => {
    const result = await guarded(set, async () => {
      const summary = await api.createSession();
      const session = await api.getSession(summary.id);
      set({ session });
      return summary.id;
    });
    if (!result) throw new Error("Failed to create session");
    return result;
  },

  createDemoSession: async () => {
    const result = await guarded(set, async () => {
      const summary = await api.createDemoSession();
      const session = await api.getSession(summary.id);
      set({ session });
      return summary.id;
    });
    if (!result) throw new Error("Failed to create demo session");
    return result;
  },

  uploadResume: async (file) => {
    const session = get().session;
    if (!session) return;
    await guarded(set, async () => {
      const updated = await api.uploadResume(session.id, file);
      set({ session: updated });
    });
  },

  setJdText: async (text) => {
    const session = get().session;
    if (!session) return;
    await guarded(set, async () => {
      const updated = await api.setJdText(session.id, text);
      set({ session: updated });
    });
  },

  uploadJd: async (file) => {
    const session = get().session;
    if (!session) return;
    await guarded(set, async () => {
      const updated = await api.uploadJd(session.id, file);
      set({ session: updated });
    });
  },

  runAnalysis: async () => {
    const session = get().session;
    if (!session) return;
    await guarded(set, async () => {
      const updated = await api.runAnalysis(session.id);
      set({ session: updated });
    });
  },

  generate: async () => {
    const session = get().session;
    if (!session) return;
    await guarded(set, async () => {
      const updated = await api.generate(session.id);
      set({ session: updated });
    });
  },

  updateEditedResume: async (resume) => {
    const session = get().session;
    if (!session) return;
    await guarded(set, async () => {
      const updated = await api.updateEditedResume(session.id, resume);
      set({ session: updated });
    });
  },

  resetEdits: async () => {
    const session = get().session;
    if (!session) return;
    await guarded(set, async () => {
      const updated = await api.resetEdits(session.id);
      set({ session: updated });
    });
  },

  regenerate: async (payload) => {
    const session = get().session;
    if (!session) return;
    await guarded(set, async () => {
      const updated = await api.regenerate(session.id, payload);
      set({ session: updated });
    });
  },

  reset: () => set({ session: null, error: null, loading: false }),
}));
