// app.json'un üstüne derlemeye özgü ayarlar.
//
// Anlık bildirim (A8) Firebase'in google-services.json dosyasını ister. Dosya depoya girmez:
// derleme betiği yolunu INNCOS_GOOGLE_SERVICES ile verir (varsayılan %USERPROFILE%\.inncos-android\
// google-services.json). Dosya yoksa APK yine derlenir, uygulamada anlık bildirim "bu sürümde
// kapalı" görünür.
const fs = require("fs");

module.exports = ({ config }) => {
  const file = process.env.INNCOS_GOOGLE_SERVICES;
  if (file && fs.existsSync(file)) {
    config.android = { ...config.android, googleServicesFile: file };
  }
  return config;
};
