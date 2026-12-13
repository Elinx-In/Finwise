import { storage } from "../lib/storage";

export const PROFILE_KEY = "finwise_profile_v1";

/** Saved on the phone at first launch; `token` is filled in once the server has registered the device. */
export interface UserProfile {
  email: string;
  displayName?: string;
  countryCode: string;
  currency: string;
  deviceId: string;
  token?: string;
  userId?: string;
}

const randomId = (): string => {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return "dev-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
};

export const loadProfile = (): UserProfile | null => storage.getJSON<UserProfile | null>(PROFILE_KEY, null);

export const saveProfile = (profile: UserProfile) => storage.setJSON(PROFILE_KEY, profile);

export const newDeviceId = randomId;
