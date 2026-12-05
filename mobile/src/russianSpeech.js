import { Platform } from 'react-native';

// Expo Speech on Android uses Locale.Builder.setLanguage, which takes a language code.
export const russianSpeechLanguage = Platform.OS === 'android' ? 'ru' : 'ru-RU';
