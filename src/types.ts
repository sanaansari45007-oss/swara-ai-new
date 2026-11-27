export interface LineExplanation {
  line: string;
  explanation: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  createdAt: string;
}

export interface SavedStory {
  id: string;
  userId: string;
  title: string;
  filename: string;
  language: string;
  voiceTone?: string;
  summary?: string[];
  story: string;
  explanation: string;
  breakdown: LineExplanation[];
  audioUrl?: string;
  createdAt: string;
}

export interface VoiceOption {
  id: string;
  name: string;
  description: string;
  icon: string;
  voiceName: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  { id: 'Storyteller', name: 'Storyteller (Swara)', description: 'Warm, soulful & emotional KukuFM narrator', icon: '🎙️', voiceName: 'Kore' },
  { id: 'Calm', name: 'Calm & Gentle', description: 'Serene, slow-paced & relaxing study voice', icon: '🧘', voiceName: 'Aoede' },
  { id: 'Dramatic', name: 'Cinematic Dramatic', description: 'High suspense, gripping & theatrical', icon: '🎭', voiceName: 'Fenrir' },
  { id: 'Energetic', name: 'Energetic & Upbeat', description: 'Enthusiastic, fast & engaging teacher', icon: '⚡', voiceName: 'Puck' },
];

export interface LanguageOption {
  id: string;
  name: string;
  nativeName: string;
  flag: string;
}

export const LANGUAGES: LanguageOption[] = [
  { id: 'Hinglish', name: 'Hinglish', nativeName: 'Hindi + English', flag: '🇮🇳' },
  { id: 'Hindi', name: 'Hindi', nativeName: 'हिंदी', flag: '🇮🇳' },
  { id: 'English', name: 'English', nativeName: 'English', flag: '🇬🇧' },
  { id: 'Urdu', name: 'Urdu', nativeName: 'اردو', flag: '🇵🇰' },
  { id: 'Bengali', name: 'Bengali', nativeName: 'বাংলা', flag: '🇮🇳' },
  { id: 'Tamil', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳' },
  { id: 'Telugu', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳' },
  { id: 'Marathi', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳' },
  { id: 'Gujarati', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳' },
  { id: 'Punjabi', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', flag: '🇮🇳' },
  { id: 'Kannada', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳' },
  { id: 'Malayalam', name: 'Malayalam', nativeName: 'മലയാളം', flag: '🇮🇳' },
  { id: 'Spanish', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸' },
  { id: 'French', name: 'French', nativeName: 'Français', flag: '🇫🇷' },
];

export {};

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}
