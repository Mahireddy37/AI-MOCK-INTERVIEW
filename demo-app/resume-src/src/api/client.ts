import type { DiffResponse } from "@/types/analysis";
import type { TailoredResume } from "@/types/resume";
import type { SessionDetail, SessionSummary } from "@/types/session";

/** Set by the host application when the module is mounted (see mount.tsx). */
let API_BASE_URL = "";
let getAuthToken: () => string | null = () => null;

export function configureApi(opts: { baseUrl: string; getToken: () => string | null }) {
  API_BASE_URL = opts.baseUrl.replace(/\/$/, "");
  getAuthToken = opts.getToken;
}

function authHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...authHeaders(),
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      // response wasn't JSON — keep statusText
    }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  getConfig: () => request<{ ai_provider: string; max_upload_size_mb: number; supported_formats: string[] }>("/api/config"),

  createSession: () => request<SessionSummary>("/api/sessions", { method: "POST" }),
  createDemoSession: () => request<SessionSummary>("/api/sessions/demo", { method: "POST" }),
  listSessions: () => request<SessionSummary[]>("/api/sessions"),
  getSession: (id: string) => request<SessionDetail>(`/api/sessions/${id}`),
  deleteSession: (id: string) => request<void>(`/api/sessions/${id}`, { method: "DELETE" }),

  uploadResume: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<SessionDetail>(`/api/sessions/${id}/resume`, { method: "POST", body: form });
  },

  setJdText: (id: string, text: string) =>
    request<SessionDetail>(`/api/sessions/${id}/jd/text`, { method: "POST", body: JSON.stringify({ text }) }),

  uploadJd: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<SessionDetail>(`/api/sessions/${id}/jd/upload`, { method: "POST", body: form });
  },

  runAnalysis: (id: string) => request<SessionDetail>(`/api/sessions/${id}/analyze`, { method: "POST" }),

  generate: (id: string) => request<SessionDetail>(`/api/sessions/${id}/generate`, { method: "POST" }),

  updateEditedResume: (id: string, resume: TailoredResume) =>
    request<SessionDetail>(`/api/sessions/${id}/edited-resume`, {
      method: "PUT",
      body: JSON.stringify({ edited_resume: resume }),
    }),

  resetEdits: (id: string) => request<SessionDetail>(`/api/sessions/${id}/reset-edits`, { method: "POST" }),

  regenerate: (
    id: string,
    payload: { target: string; entry_index?: number; bullet_index?: number; instruction?: string }
  ) => request<SessionDetail>(`/api/sessions/${id}/regenerate`, { method: "POST", body: JSON.stringify(payload) }),

  getDiff: (id: string) => request<DiffResponse>(`/api/sessions/${id}/diff`),

  getAts: (id: string) => request<{ original: unknown; generated: unknown }>(`/api/sessions/${id}/ats`),

  /** Downloads an export. Plain links cannot carry the Authorization header, so fetch it and save the blob. */
  downloadExport: async (id: string, format: "pdf" | "docx") => {
    const res = await fetch(`${API_BASE_URL}/api/sessions/${id}/export/${format}`, { headers: authHeaders() });
    if (!res.ok) {
      let detail = res.statusText;
      try {
        detail = (await res.json()).detail || detail;
      } catch {
        // not JSON
      }
      throw new ApiError(res.status, detail);
    }
    const match = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") || "");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = match?.[1] || `resume.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
