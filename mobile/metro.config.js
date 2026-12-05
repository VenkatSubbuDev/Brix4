// Lets the app import the web app's plain-TS helpers (src/lib/format.ts, src/lib/leads/constants.ts)
// so phone, ₹ and IST rules live in one place.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [path.resolve(__dirname, "../src/lib")];

module.exports = config;
