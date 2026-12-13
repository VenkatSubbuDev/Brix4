import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import { colors } from "../components/ui";

const ROOT = process.env.EXPO_PUBLIC_ROOT_DOMAIN || "brix4.com";

/** Points a brix4.com link at this build's own site: qa.brix4.com in the test app, unchanged in the live app. */
export const webUrl = (url: string) =>
  ROOT === "brix4.com" ? url : url.replace(/^https:\/\/((?:[\w-]+\.)?)brix4\.com(?=[/?#]|$)/, `https://$1${ROOT}`);

/**
 * Opens a web page inside the app (an in-app browser sheet with a close button) instead of sending the
 * user out to Chrome. tel:, mailto: and WhatsApp links still go to their own apps.
 */
export function openWeb(link: string) {
  const url = webUrl(link);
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
