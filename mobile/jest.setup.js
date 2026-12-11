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

// Yazıcıya TCP (yerel modül) testte yok: sahte soket. `globalThis.__tcp` testin denetimindedir:
// `fail` verilirse bağlantı hata verir, `sent` gönderilenleri toplar.
jest.mock("react-native-tcp-socket", () => {
  const state = { sent: [], fail: null, hang: false };
  globalThis.__tcp = state;
  function createConnection(options, onConnect) {
    const handlers = {};
    const socket = {
      on: (event, handler) => {
        handlers[event] = handler;
        return socket;
      },
      write: (data, _encoding, callback) => {
        state.sent.push({ host: options.host, port: options.port, data });
        callback?.();
        return true;
      },
      end: () => undefined,
      destroy: () => undefined,
    };
    setTimeout(() => {
      if (state.hang) return;
      if (state.fail) handlers.error?.(new Error(state.fail));
      else onConnect();
    }, 0);
    return socket;
  }
  return { __esModule: true, default: { createConnection } };
});
