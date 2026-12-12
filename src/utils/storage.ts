import type { GlobalStats, QuizSession, UserPreferences } from '../types';

const SESSION_KEY = 'gate_cse_2027_session_v1';
const STATS_KEY = 'gate_cse_2027_stats_v1';
const PREFS_KEY = 'gate_cse_2027_prefs_v1';
const FESTIVE_KEY = 'gate_cse_2027_festive_v1';

export interface FestiveProgress {
  openedGifts: string[];
  starClicks: number;
}

export function loadFestiveProgress(): FestiveProgress {
  try {
    const raw = localStorage.getItem(FESTIVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        openedGifts: Array.isArray(parsed.openedGifts) ? parsed.openedGifts : [],
        starClicks: typeof parsed.starClicks === 'number' ? parsed.starClicks : 0,
      };
    }
  } catch {
    // ignore
  }
  return { openedGifts: [], starClicks: 0 };
}

export function saveFestiveProgress(fp: FestiveProgress): void {
  try {
    localStorage.setItem(FESTIVE_KEY, JSON.stringify(fp));
  } catch {
    // ignore
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        soundEnabled: parsed.soundEnabled !== false,
        fontSize: parsed.fontSize === 'large' ? 'large' : 'normal',
        snowEnabled: parsed.snowEnabled !== false,
        lightsEnabled: parsed.lightsEnabled !== false,
      };
    }
  } catch {
    // ignore storage errors
  }
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  return {
    theme: prefersDark ? 'dark' : 'light',
    soundEnabled: true,
    fontSize: 'normal',
    snowEnabled: true,
    lightsEnabled: true,
  };
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadGlobalStats(): GlobalStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        attempts: parsed.attempts && typeof parsed.attempts === 'object' ? parsed.attempts : {},
        bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      };
    }
  } catch {
    // ignore
  }
  return { attempts: {}, bookmarks: [] };
}

export function saveGlobalStats(stats: GlobalStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export function loadSession(): QuizSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuizSession;
    if (!parsed || !Array.isArray(parsed.questionIds) || parsed.questionIds.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: QuizSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}
