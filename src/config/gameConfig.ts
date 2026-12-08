// ============================================================================
// CONFIG: MODULAR ISTANBUL OPEN-WORLD CONFIGURATION
// Swap GPS coordinates, .glb avatar URLs, face photos, graphics settings,
// and Step 2 story missions right here.
// ============================================================================

export interface GpsCoordinate {
  lat: number;
  lng: number;
}

export interface AvatarProfileConfig {
  id: 'player' | 'partner';
  displayName: string;
  /** Optional Ready Player Me / GLB avatar URL (e.g. "https://models.readyplayer.me/xxx.glb") */
  glbUrl: string;
  /** Optional front-facing face photo URL or data-URI mapped onto the stylized character head */
  faceTextureUrl: string;
  jacketColor: string;
  pantsColor: string;
  hairColor: string;
  skinTone: string;
  heightMeters: number;
  hasBackpack?: boolean;
}

export interface GraphicsConfig {
  aaMode: 'SMAA' | 'FXAA';
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  ssaoEnabled: boolean;
  sharpness: number;
  pixelRatioCap: number;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  durationSec: number;
}

export interface MemoryGalleryPayload {
  title: string;
  dateLabel: string;
  locationLabel: string;
  caption: string;
  imageUrl: string;
  /** Optional custom MP3 URL (falls back to procedural Web Audio Istanbul acoustic loop if empty) */
  audioUrl: string;
  audioMood: 'sunset-oud' | 'bosphorus-breeze' | 'galata-night';
}

export interface MissionDefinition {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  district: string;
  objectiveText: string;
  waypoint: GpsCoordinate & { label: string };
  triggerRadiusMeters: number;
  rewardLabel: string;
  dialogue: DialogueLine[];
  memoryGallery: MemoryGalleryPayload;
}

export interface IstanbulDistrictPreset {
  id: string;
  name: string;
  lat: number;
  lng: number;
  subtitle: string;
}

export const ISTANBUL_DISTRICTS: IstanbulDistrictPreset[] = [
  {
    id: 'karakoy-galata',
    name: 'Karaköy · Galata Waterfront',
    lat: 41.0256,
    lng: 28.9744,
    subtitle: 'Galata Tower, Karaköy Pier & Tram',
  },
  {
    id: 'ortakoy-bridge',
    name: 'Ortaköy Mosque & Bosphorus Bridge',
    lat: 41.0474,
    lng: 29.0268,
    subtitle: 'Iconic waterfront mosque beneath the suspension bridge',
  },
  {
    id: 'istiklal-pera',
    name: 'İstiklal Avenue · Pera',
    lat: 41.0335,
    lng: 28.9778,
    subtitle: 'Neoclassical arcades & nostalgic tram corridor',
  },
  {
    id: 'sultanahmet',
    name: 'Sultanahmet · Historic Peninsula',
    lat: 41.0086,
    lng: 28.9802,
    subtitle: 'Hagia Sophia & Blue Mosque historic square',
  },
];

// ----------------------------------------------------------------------------
// 1. REAL-WORLD GPS & OVERPASS MAP CONFIG
// Default centered on Karaköy / Galata / Bosphorus waterfront, Istanbul.
// ----------------------------------------------------------------------------
export const MAP_CONFIG = {
  center: {
    lat: 41.0256,
    lng: 28.9744,
  } as GpsCoordinate,
  districtName: 'Karaköy · Galata Waterfront',
  radiusMeters: 440,
  useLiveOverpassApi: true,
  overpassEndpoints: [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ],
};

// ----------------------------------------------------------------------------
// 2. CUSTOM PLAYER & PARTNER AVATARS (PHOTO & .GLB READY)
// ----------------------------------------------------------------------------
export const AVATAR_CONFIG: {
  player: AvatarProfileConfig;
  partner: AvatarProfileConfig;
} = {
  player: {
    id: 'player',
    displayName: 'You',
    glbUrl: '',
    faceTextureUrl: '',
    jacketColor: '#2d445c', // Classic Istanbul denim/field jacket
    pantsColor: '#1e2530',
    hairColor: '#231c18',
    skinTone: '#e2b594',
    heightMeters: 1.78,
    hasBackpack: true,
  },
  partner: {
    id: 'partner',
    displayName: 'Partner',
    glbUrl: '',
    faceTextureUrl: '',
    jacketColor: '#8f3a2e',
    pantsColor: '#292524',
    hairColor: '#3b2417',
    skinTone: '#e8c1a3',
    heightMeters: 1.68,
    hasBackpack: false,
  },
};

// ----------------------------------------------------------------------------
// 3. "DLSS-STYLE" GRAPHICS PIPELINE CONFIG
// ----------------------------------------------------------------------------
export const DEFAULT_GRAPHICS_CONFIG: GraphicsConfig = {
  aaMode: 'SMAA',
  bloomEnabled: true,
  bloomStrength: 0.36,
  bloomRadius: 0.52,
  bloomThreshold: 0.85,
  ssaoEnabled: true,
  sharpness: 0.84,
  pixelRatioCap: 2,
};

// ----------------------------------------------------------------------------
// 4. MODULAR MISSION & CUTSCENE ENGINE (missions.json schema for Step 2)
// ----------------------------------------------------------------------------
export const MISSIONS: MissionDefinition[] = [
  {
    id: 'mission-01-simit-pier',
    order: 1,
    title: 'Buy One Simit',
    subtitle: 'New Mission · Karaköy Pier',
    district: 'Karaköy Waterfront',
    objectiveText: 'Walk along the stone promenade to the red-striped Simit cart by the ferry pier.',
    waypoint: {
      lat: 41.023,
      lng: 28.9754,
      label: 'Karaköy Simit Cart & Pier',
    },
    triggerRadiusMeters: 12,
    rewardLabel: 'Warm Sesame Simit & Ferry Memory',
    dialogue: [
      {
        speaker: 'Simitçi',
        text: 'Taze sıcak simit! Fresh out of the oven—perfect with Bosphorus tea.',
        durationSec: 3.2,
      },
      {
        speaker: 'Partner',
        text: 'The ferry is pulling away right in front of us. Ready to explore the waterfront?',
        durationSec: 3.4,
      },
    ],
    memoryGallery: {
      title: 'Bosphorus Ferry & Simit',
      dateLabel: 'Golden Hour · Karaköy Pier',
      locationLabel: '41.0230° N, 28.9754° E',
      caption:
        'A customizable MemoryGallery slot triggered at the ferry pier—replace this imageUrl and audioUrl in gameConfig.ts with your own photo and MP3.',
      imageUrl: '/src/assets/images/istanbul_bosphorus_ferry_1796725925057.jpg',
      audioUrl: '',
      audioMood: 'bosphorus-breeze',
    },
  },
  {
    id: 'mission-02-cat-terrace',
    order: 2,
    title: 'Explore Istanbul',
    subtitle: 'New Mission · Kemankeş Quay',
    district: 'Kemankeş Promenade',
    objectiveText: 'Stroll past the fishermen and street cats along the Bosphorus seawall.',
    waypoint: {
      lat: 41.0241,
      lng: 28.9776,
      label: 'Kemankeş Seawall',
    },
    triggerRadiusMeters: 14,
    rewardLabel: 'Seawall Memory Unlocked',
    dialogue: [
      {
        speaker: 'Partner',
        text: 'Even the Karaköy cats know the best sunset spots overlooking the strait.',
        durationSec: 3.4,
      },
      {
        speaker: 'You',
        text: 'Let’s hop in a yellow taxi or walk up past the nostalgic tram to Galata.',
        durationSec: 3.4,
      },
    ],
    memoryGallery: {
      title: 'The Sunset Watcher of Karaköy',
      dateLabel: 'Golden Hour · Kemankeş Wall',
      locationLabel: '41.0241° N, 28.9776° E',
      caption:
        'Stray Istanbul cats patrol the sunlit stone ledges while ferries cross the Bosphorus.',
      imageUrl: '/src/assets/images/istanbul_karakoy_cat_1796725927649.jpg',
      audioUrl: '',
      audioMood: 'sunset-oud',
    },
  },
  {
    id: 'mission-03-galata-summit',
    order: 3,
    title: 'Climb to Galata Tower',
    subtitle: 'New Mission · Galata Square',
    district: 'Galata Square',
    objectiveText: 'Cross the tram avenue and climb the cobblestone street to Galata Tower.',
    waypoint: {
      lat: 41.0256,
      lng: 28.9741,
      label: 'Galata Tower Plaza',
    },
    triggerRadiusMeters: 16,
    rewardLabel: 'Galata Summit Memory Unlocked',
    dialogue: [
      {
        speaker: 'Partner',
        text: 'We made it up the hill—the whole Golden Horn is glowing from here.',
        durationSec: 3.6,
      },
      {
        speaker: 'You',
        text: 'Two glasses of Turkish tea at the corner table, and the night is ours.',
        durationSec: 3.4,
      },
    ],
    memoryGallery: {
      title: 'Golden Hour Beneath Galata',
      dateLabel: 'Sunset · Galata Kulesi',
      locationLabel: '41.0256° N, 28.9741° E',
      caption:
        'Steep cobblestone alleys opening onto the medieval stone tower above Karaköy.',
      imageUrl: '/src/assets/images/istanbul_galata_memory_1796725925932.jpg',
      audioUrl: '',
      audioMood: 'galata-night',
    },
  },
];

// ----------------------------------------------------------------------------
// 5. INSTRUCTIONS FOR FREE 3D FACE-SCANNED .GLB AVATARS
// ----------------------------------------------------------------------------
export const AVATAR_SETUP_INSTRUCTIONS = [
  {
    title: 'Option A — Instant Face Photo (Zero 3D Tools Needed)',
    steps: [
      'Take a well-lit, front-facing selfie of each face (cropped cleanly around the head).',
      'Upload both photos inside the Avatar Studio tab below, or paste image URLs / data URIs into AVATAR_CONFIG.player.faceTextureUrl and AVATAR_CONFIG.partner.faceTextureUrl.',
    ],
  },
  {
    title: 'Option B — Free 3D Face-Scanned .GLB (Ready Player Me / Avaturn)',
    steps: [
      'Visit readyplayer.me or avaturn.me (free) on your phone or desktop and choose "Create Avatar from Selfie".',
      'Customize hair and jacket, then click Export / Copy .GLB URL (e.g. https://models.readyplayer.me/YOUR_ID.glb).',
      'Paste the .glb URL into the Avatar Studio tab or into AVATAR_CONFIG.player.glbUrl / partner.glbUrl in src/config/gameConfig.ts.',
    ],
  },
];
