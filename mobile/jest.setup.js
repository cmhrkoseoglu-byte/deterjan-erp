// Testte güvenli alan ölçüleri yok; paketin kendi benzetimi kullanılır.
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);

// Kamera yerel modülü testte yok: izin verilmiş sayılır, CameraView düz bir görünüm.
jest.mock("expo-camera", () => {
  const { View } = require("react-native");
  return {
    CameraView: (props) => require("react").createElement(View, props),
    useCameraPermissions: () => [
      { granted: true, canAskAgain: true, status: "granted" },
      jest.fn(),
    ],
  };
});

// Cihaz depolaması (terazi seçimi) testte bellekte.
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
