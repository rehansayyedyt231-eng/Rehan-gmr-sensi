export const RAM_OPTIONS = ['2GB', '3GB', '4GB', '6GB', '8GB', '12GB', '16GB'] as const;

export type RamOption = (typeof RAM_OPTIONS)[number];

export const PRESET_LIMITS = {
  MIN_DEVICE_NAME_LEN: 2,
  MAX_DEVICE_NAME_LEN: 80,
  MIN_BRAND_LEN: 2,
  MAX_BRAND_LEN: 40,
  MAX_NOTES_LEN: 240,
  SENSITIVITY_MIN: 0,
  SENSITIVITY_MAX: 200,
  DPI_MIN: 200,
  DPI_MAX: 1440,
  FIRE_BUTTON_MIN: 10,
  FIRE_BUTTON_MAX: 100,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
} as const;

export interface SensitivityValues {
  general: number;
  redDot: number;
  scope2x: number;
  scope4x: number;
  sniperScope: number;
  freeLook: number;
  dpi: number;
  fireButton: number;
}

export interface DevicePreset extends SensitivityValues {
  id: string;
  deviceName: string;
  normalizedName: string;
  ram: RamOption;
  notes?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
  source?: 'cloud' | 'local' | 'default';
}

export interface DevicePresetInput extends SensitivityValues {
  deviceName: string;
  ram: RamOption;
  notes?: string;
}

export interface RamPreset extends SensitivityValues {
  id: RamOption;
  ram: RamOption;
  enabled: boolean;
  label?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
  source?: 'cloud' | 'local' | 'default';
}

export interface RamPresetInput extends SensitivityValues {
  ram: RamOption;
  enabled: boolean;
  label?: string;
}

export interface SmartphoneModel {
  id: string;
  brand: string;
  model: string;
  normalizedModel: string;
  ramOptions: RamOption[];
  source?: 'built-in' | 'cloud' | 'local';
  createdAt?: string;
  updatedAt?: string;
}

export interface SmartphoneModelInput {
  brand: string;
  model: string;
  ramOptions: RamOption[];
}

export interface MissingDeviceRequest {
  id: string;
  brand: string;
  model: string;
  ram: RamOption;
  status: 'pending' | 'added';
  createdAt?: string;
  source?: 'cloud' | 'local';
}

export type FeedbackRating = 'great' | 'too_fast' | 'too_slow' | 'headshot_boost';

export interface SensitivityFeedback {
  id: string;
  deviceModel: string;
  ram: RamOption;
  rating: FeedbackRating;
  comment?: string;
  createdAt?: string;
  source?: 'cloud' | 'local';
}

export interface RamDetectionResult {
  detectedRam: RamOption | null;
  rawDeviceMemoryGb: number | null;
  isReliable: boolean;
  message: string;
}

export interface GeneratedSensiResult {
  queryDevice: string;
  matchedModel: SmartphoneModel | null;
  selectedRam: RamOption;
  status: 'available' | 'unavailable';
  values: SensitivityValues | null;
  presetLabel: string;
  ramSource: 'auto' | 'model' | 'manual';
}

export type StorageBackendMode = 'firebase' | 'local';

export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export const PAYMENT_CONSTANTS = {
  UPI_ID: '9657828565@fam',
  PAYEE_NAME: 'REHAN GMR',
  DEFAULT_AMOUNT: 199,
  MIN_UTR_LEN: 6,
  MAX_UTR_LEN: 32,
  UTR_PATTERN: /^[A-Z0-9]{6,32}$/,
  MAX_REVIEW_NOTE_LEN: 200,
} as const;

export interface PremiumPaymentRequest {
  id: string;
  uid: string;
  userEmail: string;
  userName: string;
  utr: string;
  amount: number;
  upiId: string;
  status: PaymentStatus;
  reviewedBy?: string;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  source?: 'cloud' | 'local';
}

export interface PremiumUserEntitlement {
  uid: string;
  userEmail?: string;
  status: 'active';
  approvedPaymentId: string;
  utr: string;
  approvedBy: string;
  approvedAt?: string;
  updatedAt?: string;
  source?: 'cloud' | 'local';
}
