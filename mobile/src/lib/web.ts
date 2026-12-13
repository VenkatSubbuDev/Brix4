import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import { colors } from "../components/ui";

/**
 * Opens a web page inside the app (an in-app browser sheet with a close button) instead of sending the
 * user out to Chrome. tel:, mailto: and WhatsApp links still go to their own apps.
 */
export function openWeb(url: string) {
  if (!/^https?:\/\//.test(url) || /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(url)) {
    Linking.openURL(url);
    return;
  }
  WebBrowser.openBrowserAsync(url, {
    toolbarColor: colors.surface,
    controlsColor: colors.brand,
    showTitle: true,
    enableBarCollapsing: true
  }).catch(() => Linking.openURL(url));
}

/** The agent web app, opened in the in-app browser. */
export const openCrm = (path = "") => openWeb(`https://agent.brix4.com/dashboard${path ? `/${path}` : ""}`);
