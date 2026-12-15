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

// Anlık bildirim (yerel modül) testte yok. `globalThis.__push` testin denetimindedir; varsayılanda
// izin verilmemiş ve sorulamaz (bildirim testi olmayan akışlar sunucuya cihaz kaydı göndermez).
jest.mock("expo-notifications", () => {
  const state = {};
  const reset = () =>
    Object.assign(state, {
      granted: false,
      canAskAgain: false,
      askAnswer: true,
      token: "fcm-jeton",
      tokenError: null,
      lastResponse: null,
      tapListeners: [],
      tokenListeners: [],
      asked: 0,
    });
  reset();
  state.reset = reset;
  globalThis.__push = state;
  const permission = () => ({
    granted: state.granted,
    canAskAgain: state.canAskAgain,
    status: state.granted ? "granted" : "denied",
  });
  return {
    AndroidImportance: { HIGH: 4 },
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: jest.fn(async () => null),
    getPermissionsAsync: jest.fn(async () => permission()),
    requestPermissionsAsync: jest.fn(async () => {
      state.asked += 1;
      state.granted = state.askAnswer;
      state.canAskAgain = state.askAnswer;
      return permission();
    }),
    getDevicePushTokenAsync: jest.fn(async () => {
      if (state.tokenError) throw new Error(state.tokenError);
      return { type: "android", data: state.token };
    }),
    addPushTokenListener: jest.fn((listener) => {
      state.tokenListeners.push(listener);
      return { remove: () => undefined };
    }),
    getLastNotificationResponseAsync: jest.fn(async () => state.lastResponse),
    clearLastNotificationResponseAsync: jest.fn(async () => {
      state.lastResponse = null;
    }),
    addNotificationResponseReceivedListener: jest.fn((listener) => {
      state.tapListeners.push(listener);
      return {
        remove: () => {
          state.tapListeners = state.tapListeners.filter((item) => item !== listener);
        },
      };
    }),
  };
});

// Dosya sistemi ve paylaşım (yerel modül) testte yok. `globalThis.__files` testin denetimindedir:
// yazılan dosyalar (`written`) ve paylaşılanlar (`shared`) toplanır; `pick` seçicinin vereceği
// dosyadır (yoksa vazgeçilmiş sayılır).
jest.mock("expo-file-system", () => {
  const state = { written: [], shared: [], pick: null };
  globalThis.__files = state;
  class File {
    constructor(dir, name) {
      this.name = name;
      this.uri = `file:///cache/${name}`;
      this.exists = false;
    }
    create() {
      this.exists = true;
    }
    delete() {
      this.exists = false;
    }
    async write(content) {
      state.written.push({ name: this.name, size: content.byteLength ?? content.length });
    }
    static async pickFileAsync() {
      return state.pick
        ? { canceled: false, result: state.pick }
        : { canceled: true, result: null };
    }
  }
  return { File, Paths: { cache: { uri: "file:///cache/" } } };
});

jest.mock("expo-sharing", () => ({
  isAvailableAsync: async () => true,
  shareAsync: async (uri, options) => {
    globalThis.__files.shared.push({ uri, ...options });
  },
}));
