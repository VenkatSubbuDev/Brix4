import { Alert, Linking, Share } from "react-native";
import { webUrl } from "./web";

const PACKAGE = "com.brix4.app";
const SUPPORT = "support@brix4.com";

function email(subject: string, body?: string) {
  const query = `subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;
  Linking.openURL(`mailto:${SUPPORT}?${query}`).catch(() => Alert.alert("No email app found", `Write to us at ${SUPPORT}.`));
}

export const emailHelp = () => email("Brix4 app");

/** Google Play requires an in-app way to ask for account deletion. */
export const askToDeleteAccount = () => email("Delete my Brix4 account", "Please delete my Brix4 account and its data.");

/** The Play Store page for this app. */
export const rateApp = () =>
  Linking.openURL(`market://details?id=${PACKAGE}`).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${PACKAGE}`));

export const shareApp = () => Share.share({ message: `Brix4: homes for rent and sale, direct from owners and agents. ${webUrl("https://brix4.com/app")}` });
