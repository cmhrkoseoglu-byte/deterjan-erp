// Koyu tema: siyaha yakın zemin, yarı saydam "cam" yüzeyler, üstte parlak yeşil ışıma
// (sahibin seçtiği görsel dil, 2026-12-10). Yeşil vurgu INNCOS logosundaki yeşildir.
export const colors = {
  background: "#050505",
  surface: "#1c1c1e",
  surfaceHigh: "#2a2a2d",
  glass: "rgba(255,255,255,0.10)",
  glassStrong: "rgba(255,255,255,0.16)",
  border: "rgba(255,255,255,0.10)",
  text: "#ffffff",
  muted: "#9a9aa0",
  accent: "#3dbe29",
  accentSoft: "rgba(61,190,41,0.18)",
  onLight: "#050505",
  danger: "#ff6b6b",
  dangerBg: "rgba(255,107,107,0.14)",
  warning: "#ffc857",
  warningBg: "rgba(255,200,87,0.14)",
};

// Üstteki yeşil ışıma: parlak yeşilden zemine.
export const glow = ["#46c62f", "#1f6b17", "#0b2a09", colors.background] as const;

export const radius = { pill: 999, card: 28, field: 28 };
