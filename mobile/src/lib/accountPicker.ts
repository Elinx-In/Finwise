import { registerPlugin } from "@capacitor/core";
import { isNative } from "./platform";

interface AccountPickerPlugin {
  pickGoogleAccount(): Promise<{ email: string | null }>;
}

const AccountPicker = registerPlugin<AccountPickerPlugin>("AccountPicker");

/**
 * Opens Android's Google account chooser (the account used for Play Store) and returns the chosen email.
 * Needs no permission. Returns null in the browser, on cancel, or if the phone has no Google account.
 */
export async function pickGoogleAccountEmail(): Promise<string | null> {
  if (!isNative()) return null;
  try {
    const { email } = await AccountPicker.pickGoogleAccount();
    return email || null;
  } catch (e) {
    console.warn("Account picker unavailable:", e);
    return null;
  }
}
