import { CapacitorHttp } from "@capacitor/core";
import { ENV } from "../config/env";
import { isNative } from "./platform";
import { storage } from "./storage";

const API_URL_KEY = "finwise_api_url_v1";
const TIMEOUT_MS = 15000;

/** The server address: the value saved in Settings, otherwise the one built into the app. */
export const getApiBaseUrl = (): string => (storage.get(API_URL_KEY) || ENV.apiBaseUrl || "").replace(/\/+$/, "");

export const setApiBaseUrl = (url: string) => {
  const clean = url.trim().replace(/\/+$/, "");
  if (!clean || clean === ENV.apiBaseUrl) storage.remove(API_URL_KEY);
  else storage.set(API_URL_KEY, clean);
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const errorMessage = (status: number, body: unknown): string => {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
  return `Server returned ${status}`;
};

/**
 * JSON request to the FinWise API.
 * In the Android app requests go through Capacitor's native HTTP client, so they are not subject to
 * WebView CORS rules. The ngrok header skips ngrok's free-plan browser warning page.
 */
export async function apiRequest<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  options: { body?: unknown; token?: string | null; baseUrl?: string } = {},
): Promise<T> {
  const base = (options.baseUrl ?? getApiBaseUrl()).replace(/\/+$/, "");
  if (!base) throw new ApiError("No server address is set", 0);
  const headers: Record<string, string> = {
    Accept: "application/json",
    "ngrok-skip-browser-warning": "true",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const url = base + path;

  let status: number;
  let data: unknown;
  try {
    if (isNative()) {
      const res = await CapacitorHttp.request({
        url,
        method,
        headers,
        data: options.body,
        connectTimeout: TIMEOUT_MS,
        readTimeout: TIMEOUT_MS,
      });
      status = res.status;
      data = res.data;
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(url, {
          method,
          headers,
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: controller.signal,
        });
        status = res.status;
        const text = await res.text();
        data = text ? JSON.parse(text) : null;
      } finally {
        clearTimeout(timer);
      }
    }
  } catch (e) {
    throw new ApiError(e instanceof Error ? `Cannot reach server: ${e.message}` : "Cannot reach server", 0);
  }
  if (typeof data === "string" && data.trim().startsWith("<")) {
    // ngrok offline page or another HTML page instead of the API.
    throw new ApiError("Server address is not answering as the FinWise API (is ngrok running?)", status);
  }
  if (status < 200 || status >= 300) throw new ApiError(errorMessage(status, data), status);
  return data as T;
}
