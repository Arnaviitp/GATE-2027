import type { AttemptRecord, GlobalStats, QuizSession, UserPreferences } from '../types';

const SESSION_KEY = 'gate_cse_2027_session_v1';
const STATS_KEY = 'gate_cse_2027_stats_v1';
const PREFS_KEY = 'gate_cse_2027_prefs_v1';
const FESTIVE_KEY = 'gate_cse_2027_festive_v1';
const USER_ID_KEY = 'gate_cse_2027_user_id_v1';
const ATTEMPTS_KEY = 'gate_cse_2027_attempts_v1';
const PENDING_SYNC_KEY = 'gate_cse_2027_pending_sync_v1';
const LEGACY_MIGRATED_KEY = 'gate_cse_2027_legacy_migrated_v1';

export interface FestiveProgress {
  openedGifts: string[];
  starClicks: number;
}

export function getOrCreateUserId(): string {
  try {
    const existing = localStorage.getItem(USER_ID_KEY);
    if (existing && existing.trim()) return existing.trim();
    const fallback = 'local-student';
    localStorage.setItem(USER_ID_KEY, fallback);
    return fallback;
  } catch {
    return 'local-student';
  }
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

export function loadLocalAttempts(): Record<string, AttemptRecord> {
  try {
    const raw = localStorage.getItem(ATTEMPTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, AttemptRecord>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveLocalAttempts(attempts: Record<string, AttemptRecord>): void {
  try {
    localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(attempts));
  } catch {
    // ignore
  }
}

export function loadPendingSyncIds(): string[] {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function savePendingSyncIds(ids: string[]): void {
  try {
    const unique = Array.from(new Set(ids));
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(unique));
  } catch {
    // ignore
  }
}

export function isLegacyMigrationDone(): boolean {
  try {
    return localStorage.getItem(LEGACY_MIGRATED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markLegacyMigrationDone(): void {
  try {
    localStorage.setItem(LEGACY_MIGRATED_KEY, '1');
  } catch {
    // ignore
  }
}
