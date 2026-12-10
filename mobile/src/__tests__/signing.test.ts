// Release imza eklentisi: anahtar bilgisi build.gradle'a yazılmaz, Gradle ayarından okunur.
const { addReleaseSigning } = require("../../plugins/withReleaseSigning");

const GRADLE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled false
        }
    }
}
`;

it("release türünü release imzasına bağlar, debug türüne dokunmaz", () => {
  const out: string = addReleaseSigning(GRADLE);
  expect(out).toContain('storeFile file(project.property("INNCOS_STORE_FILE"))');
  const debugType = out.slice(
    out.indexOf("buildTypes"),
    out.indexOf("release {", out.indexOf("buildTypes")),
  );
  expect(debugType).toContain("signingConfig signingConfigs.debug");
  const releaseType = out.slice(out.indexOf("release {", out.indexOf("buildTypes")));
  expect(releaseType).toContain("signingConfig signingConfigs.release");
  expect(out).toContain("GradleException");
  expect(out).not.toMatch(/storePassword\s+["']/);
});

it("iki kez uygulanınca değişmez", () => {
  const once: string = addReleaseSigning(GRADLE);
  expect(addReleaseSigning(once)).toBe(once);
});
