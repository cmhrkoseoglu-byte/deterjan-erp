// Testte güvenli alan ölçüleri yok; paketin kendi benzetimi kullanılır.
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
