const fs = require("fs");

// app.json holds the settings. The Firebase file (phone notifications) isn't in the repo: builds that have it use it,
// and builds without it still work, only without notifications. See docs/phone-notifications.md.
module.exports = ({ config }) => {
  const file = "./google-services.json";
  if (!fs.existsSync(`${__dirname}/${file}`)) return config;
  return { ...config, android: { ...config.android, googleServicesFile: file } };
};
