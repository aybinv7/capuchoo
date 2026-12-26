import { PushNotifications } from "@capacitor/push-notifications";
import { deviceAvailable } from "./device";

/**
 * Asks for Android's notification permission if it was never asked, so a download can show its
 * progress outside the app. A refusal is an answer: nothing is asked again and nothing waits on it.
 */
export async function askForNotifications(): Promise<void> {
  if (!deviceAvailable()) return;
  try {
    const { receive } = await PushNotifications.checkPermissions();
    if (receive === "prompt" || receive === "prompt-with-rationale")
      await PushNotifications.requestPermissions();
  } catch (error) {
    console.warn("[notifications] permission could not be asked", error);
  }
}
