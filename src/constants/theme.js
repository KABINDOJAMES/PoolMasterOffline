export const COLORS = {
  bg: '#0E1726',
  card: '#152238',
  cardElevated: '#1C2D4A',
  border: '#2A3F63',
  gold: '#D4AF37',
  goldLight: '#FACC15',
  neonGreen: '#00E676',
  skyBlue: '#38BDF8',
  yellow: '#FACC15',
  danger: '#FF4D4F',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',

  // Mahogany & Tournament Blue Palette (Image 2)
  woodRail: '#8B1E1E',
  woodRailDark: '#561010',
  woodBorder: '#3B0909',
  metalCorner: '#94A3B8',
  metalHighlight: '#E2E8F0',
  metalShadow: '#475569',
  feltBlue: '#2E93C8',
  feltBlueLight: '#4BB0E0',
  feltBlueDark: '#1C6996',
  cushionBlue: '#1E78AA',
  cushionShadow: '#0D3A57',
  pocket: '#05070A',

  // HUD & Power Bar
  socketEmpty: '#0A0F1A',
  socketBorder: '#334155',
  powerTrack: '#0A0F1A',
  powerFrame: '#475569',
  powerFillLow: '#00E676',
  powerFillMid: '#FACC15',
  powerFillHigh: '#EF4444',
};

export const APP_LINKS = {
  PLAY_STORE_URL: 'https://play.google.com/store/apps/details?id=com.anotech.poolmaster',
  MARKET_URL: 'market://details?id=com.anotech.poolmaster',
  PRIVACY_POLICY_URL: 'https://bk.anotechdigital.com/poolmaster/privacy.html',
  TERMS_URL: 'https://bk.anotechdigital.com/poolmaster/termsandservices.html',
  DEVELOPER_URL: 'https://anotechdigital.com/pricing',
};

export const DEFAULT_SETTINGS = {
  aimingWheel: false,
  tapToShoot: false,
  sounds: true,
  pocketSize: 'NORMAL',
};

export const POCKET_SCALES = {
  SMALL: 0.82,
  NORMAL: 1.0,
  LARGE: 1.28,
};

// Exact Image 2 landscape ratio (~2.13 : 1)
export const TABLE = {
  WIDTH: 640,
  HEIGHT: 300,
  RAIL: 22,
  BALL_RADIUS: 10.5,
  POCKET_RADIUS: 17,
  CORNER_POCKET_RADIUS: 18.5,
  SIDE_POCKET_RADIUS: 16.5,
};

export const BALL_COLORS = {
  0: '#FFFFFF',
  1: '#FACC15',
  2: '#2563EB',
  3: '#DC2626',
  4: '#7C3AED',
  5: '#F97316',
  6: '#16A34A',
  7: '#991B1B',
  8: '#111827',
  9: '#FACC15',
  10: '#2563EB',
  11: '#DC2626',
  12: '#7C3AED',
  13: '#F97316',
  14: '#16A34A',
  15: '#991B1B',
};

export const CUE_STICKS = [
  {
    id: 'maple',
    name: 'Classic Maple',
    price: 0,
    shaftColor: '#E8C589',
    buttColor: '#4A1D12',
    inlayColor: '#C2410C',
    tipColor: '#38BDF8',
    deflectionLength: 72,
    powerBonus: 1.0,
  },
  {
    id: 'emerald',
    name: 'Emerald Viper',
    price: 250,
    shaftColor: '#E2E8F0',
    buttColor: '#064E3B',
    inlayColor: '#00E676',
    tipColor: '#00E676',
    deflectionLength: 110,
    powerBonus: 1.06,
  },
  {
    id: 'sovereign',
    name: 'Gold Sovereign',
    price: 600,
    shaftColor: '#FEF3C7',
    buttColor: '#451A03',
    inlayColor: '#FACC15',
    tipColor: '#FACC15',
    deflectionLength: 155,
    powerBonus: 1.12,
  },
  {
    id: 'obsidian',
    name: 'Obsidian Pro',
    price: 1200,
    shaftColor: '#CBD5E1',
    buttColor: '#090D16',
    inlayColor: '#F43F5E',
    tipColor: '#F43F5E',
    deflectionLength: 215,
    powerBonus: 1.18,
  },
];