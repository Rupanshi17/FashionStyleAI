export type WardrobeCategory =
  | 'Tops'
  | 'Bottoms'
  | 'Dresses'
  | 'Outerwear'
  | 'Footwear'
  | 'Accessories';

export type WardrobeStatus = 'available' | 'laundry' | 'archived';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  location: string;
  budgetMonthly: number;
  clothingSize: string;
  shoeSize: string;
  preferredColors: string[];
  preferredStyles: string[];
  preferredOccasions: string[];
  notificationsEnabled: boolean;
  weatherAlertsEnabled: boolean;
  laundryWarningsEnabled: boolean;
  privacyHideProfile: boolean;
  subscriptionTier: string;
  createdAt?: string;
}

export interface WardrobeItem {
  id: number;
  name: string;
  category: WardrobeCategory | string;
  color: string;
  secondaryColor?: string | null;
  pattern: string;
  style: string;
  season: string;
  brand?: string | null;
  size?: string | null;
  imageUrl: string;
  imageHash: string;
  status: WardrobeStatus | string;
  isFavorite: boolean;
  wearCount: number;
  lastWornDate?: string | null;
  notes?: string | null;
  createdAt?: string;
}

export interface OutfitRecord {
  id: number;
  name: string;
  occasion: string;
  season: string;
  rationale: string;
  colorHarmony?: string | null;
  itemIds: number[];
  feedback?: 'like' | 'dislike' | null | string;
  isSaved: boolean;
  createdAt?: string;
}

export interface PlannerConflict {
  type: 'laundry' | 'archived' | 'repetition';
  message: string;
  itemId?: number;
}

export interface PlannerEvent {
  id: number;
  outfitId?: number | null;
  title: string;
  date: string;
  occasion: string;
  reminderTime?: string | null;
  notes?: string | null;
  status: 'scheduled' | 'worn' | 'cancelled' | string;
  conflicts?: PlannerConflict[];
  createdAt?: string;
}

export interface TryOnResult {
  id: number;
  garmentName: string;
  garmentCategory: string;
  garmentImageUrl: string;
  modelPreset: string;
  resultImageUrl: string;
  promptNotes?: string | null;
  isSaved: boolean;
  createdAt?: string;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant' | string;
  content: string;
  createdAt?: string;
}

export interface AppNotification {
  id: number;
  type: 'daily' | 'event' | 'weather' | 'laundry' | 'subscription' | string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt?: string;
}

export interface WeatherInfo {
  city: string;
  country: string;
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  condition: string;
  dressingTip: string;
  updatedAt: string;
}

export interface ShoppingGapSuggestion {
  title: string;
  category: string;
  colorRecommendation: string;
  whyItUnlocksWardrobe: string;
  estimatedBudgetRange: string;
  searchQuery: string;
  retailerLinks: Array<{ label: string; url: string }>;
}

export const STUDIO_IMAGES = {
  heroModel: '/src/assets/images/hero_studio_model_1797957459873.jpg',
  oxbloodDress: '/src/assets/images/garment_oxblood_dress_1797957463991.jpg',
  ivoryBlazerLook: '/src/assets/images/tryon_ivory_blazer_look_1797957464395.jpg',
  cashmereKnit: '/src/assets/images/garment_cashmere_knit_1797957464357.jpg',
  sandTrench: '/src/assets/images/garment_sand_trench_1797957465507.jpg',
  oxbloodBoots: '/src/assets/images/garment_oxblood_boots_1797957465828.jpg',
};
