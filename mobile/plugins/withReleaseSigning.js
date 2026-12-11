// Release imzası: anahtar ve şifreler depoya girmez (depo herkese açık).
//
// `expo prebuild` sonrası android/app/build.gradle'a "release" imza ayarı eklenir. Değerler
// kullanıcının Gradle ayarından (%USERPROFILE%\.gradle\gradle.properties) ya da ortam
// değişkeninden (ORG_GRADLE_PROJECT_<ad>) okunur:
//
//   INNCOS_STORE_FILE=C:/Users/<kullanıcı>/.inncos-android/inncos-release.jks
//   INNCOS_STORE_PASSWORD=...
//   INNCOS_KEY_ALIAS=inncos
//   INNCOS_KEY_PASSWORD=...
//
// Ayar yoksa release derlemesi açık bir hatayla durur; hata ayıklama anahtarıyla imzalı bir
// "release" APK'sı yanlışlıkla dağıtılmaz.
const { withAppBuildGradle } = require("expo/config-plugins");

const MARKER = "// inncos-release-signing";

const SIGNING_BLOCK = `
        release { ${MARKER}
            if (project.hasProperty("INNCOS_STORE_FILE")) {
                storeFile file(project.property("INNCOS_STORE_FILE"))
                storePassword project.property("INNCOS_STORE_PASSWORD")
                keyAlias project.property("INNCOS_KEY_ALIAS")
                keyPassword project.property("INNCOS_KEY_PASSWORD")
            }
        }`;

const GUARD = `
${MARKER}
gradle.taskGraph.whenReady { graph ->
    def wantsRelease = graph.allTasks.any { it.name.toLowerCase().contains("release") }
    if (wantsRelease && !project.hasProperty("INNCOS_STORE_FILE")) {
        throw new GradleException(
            "Release imzası için INNCOS_STORE_FILE, INNCOS_STORE_PASSWORD, INNCOS_KEY_ALIAS ve " +
            "INNCOS_KEY_PASSWORD Gradle ayarlarında tanımlı olmalı (mobile/README.md)."
        )
    }
}
`;

function addReleaseSigning(src) {
  if (src.includes(MARKER)) return src;
  const signingStart = src.indexOf("signingConfigs {");
  if (signingStart === -1) throw new Error("build.gradle: signingConfigs bloğu bulunamadı");
  const insertAt = signingStart + "signingConfigs {".length;
  let out = src.slice(0, insertAt) + SIGNING_BLOCK + src.slice(insertAt);

  const releaseType = out.search(/buildTypes\s*\{[\s\S]*?release\s*\{/);
  if (releaseType === -1) throw new Error("build.gradle: release derleme türü bulunamadı");
  const releaseOpen = out.indexOf("release {", out.indexOf("buildTypes", releaseType));
  const releaseClose = out.indexOf("}", releaseOpen);
  const releaseBody = out.slice(releaseOpen, releaseClose);
  const replaced = releaseBody.replace(
    /signingConfig signingConfigs\.debug/,
    "signingConfig signingConfigs.release",
  );
  if (replaced === releaseBody) throw new Error("build.gradle: release imza satırı bulunamadı");
  out = out.slice(0, releaseOpen) + replaced + out.slice(releaseClose);
  return out + GUARD;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== "groovy") {
      throw new Error("build.gradle Groovy değil; imza eklentisi güncellenmeli");
    }
    mod.modResults.contents = addReleaseSigning(mod.modResults.contents);
    return mod;
  });
};

module.exports.addReleaseSigning = addReleaseSigning;
