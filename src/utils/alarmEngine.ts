import type { AlarmItem, ClockSettings, ClockThemeColor, FolderConfig, VideoAsset } from '../types/alarm';

const ALARMS_STORAGE_KEY = 'nightwatch_alarms_v1';
const SETTINGS_STORAGE_KEY = 'nightwatch_settings_v1';
const FOLDER_STORAGE_KEY = 'nightwatch_folder_v1';
const VIDEO_CURSOR_KEY = 'nightwatch_video_cursor_v1';

export const CLOCK_COLOR_PRESETS: {
  id: Exclude<ClockThemeColor, 'custom'>;
  label: string;
  hex: string;
}[] = [
  { id: 'amber', label: 'Amber LED', hex: '#FBBF24' },
  { id: 'crimson', label: 'Night Red', hex: '#EF4444' },
  { id: 'emerald', label: 'Phosphor', hex: '#34D399' },
  { id: 'cobalt', label: 'Cobalt', hex: '#60A5FA' },
  { id: 'violet', label: 'Violet', hex: '#C084FC' },
  { id: 'coral', label: 'Coral', hex: '#FB7185' },
  { id: 'gold', label: 'Brass Gold', hex: '#FDE047' },
  { id: 'ice', label: 'Cool Ice', hex: '#BAE6FD' },
  { id: 'chalk', label: 'Warm White', hex: '#F4F4F5' },
];

export function resolveClockColorHex(settings: ClockSettings): string {
  if (settings.clockColor === 'custom') {
    return settings.customClockColor || '#38BDF8';
  }
  const preset = CLOCK_COLOR_PRESETS.find((c) => c.id === settings.clockColor);
  return preset ? preset.hex : '#FBBF24';
}

export const DEFAULT_SETTINGS: ClockSettings = {
  use24Hour: true,
  showSeconds: false,
  showDateAndNextAlarm: true,
  clockColor: 'amber',
  customClockColor: '#38BDF8',
  portraitStacked: true,
  brightness: 90,
  burnInProtection: true,
  keepScreenAwake: true,
  videoFitMode: 'cover',
  tapAnywhereForSettings: true,
  dimInNightHours: false,
};

export const DEFAULT_ALARMS: AlarmItem[] = [
  {
    id: 'alarm_morning_default',
    time: '07:00',
    label: 'Morning Wake Up',
    enabled: true,
    days: [1, 2, 3, 4, 5],
    snoozeMinutes: 9,
    playbackOrder: 'shuffle',
    gradualVolume: true,
    backupTone: true,
  },
];

export const DEFAULT_FOLDER_CONFIG: FolderConfig = {
  folderName: 'No folder connected',
  sourceType: 'none',
  lastScannedAt: 0,
  fileCount: 0,
};

export function loadAlarms(): AlarmItem[] {
  try {
    const raw = localStorage.getItem(ALARMS_STORAGE_KEY);
    if (!raw) return DEFAULT_ALARMS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_ALARMS;
  } catch {
    return DEFAULT_ALARMS;
  }
}

export function saveAlarms(alarms: AlarmItem[]): void {
  localStorage.setItem(ALARMS_STORAGE_KEY, JSON.stringify(alarms));
}

export function loadSettings(): ClockSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ClockSettings): void {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

export function loadFolderConfig(): FolderConfig {
  try {
    const raw = localStorage.getItem(FOLDER_STORAGE_KEY);
    if (!raw) return DEFAULT_FOLDER_CONFIG;
    return { ...DEFAULT_FOLDER_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_FOLDER_CONFIG;
  }
}

export function saveFolderConfig(config: FolderConfig): void {
  localStorage.setItem(FOLDER_STORAGE_KEY, JSON.stringify(config));
}

export function selectVideoForAlarm(alarm: AlarmItem, videos: VideoAsset[]): VideoAsset | null {
  if (videos.length === 0) return null;

  if (alarm.playbackOrder === 'specific' && alarm.specificVideoId) {
    const match = videos.find((v) => v.id === alarm.specificVideoId);
    if (match) return match;
  }

  if (alarm.playbackOrder === 'shuffle') {
    const index = Math.floor(Math.random() * videos.length);
    return videos[index];
  }

  // Sequential rotation persisted across days
  const rawIdx = localStorage.getItem(VIDEO_CURSOR_KEY);
  const currentIdx = rawIdx ? parseInt(rawIdx, 10) : 0;
  const safeIdx = Number.isFinite(currentIdx) ? currentIdx % videos.length : 0;
  localStorage.setItem(VIDEO_CURSOR_KEY, String((safeIdx + 1) % videos.length));
  return videos[safeIdx];
}

export function getNextOccurrenceDate(alarm: AlarmItem, from: Date): Date | null {
  if (!alarm.enabled) return null;
  const [hh, mm] = alarm.time.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;

  for (let offsetDays = 0; offsetDays <= 7; offsetDays++) {
    const candidate = new Date(from);
    candidate.setDate(from.getDate() + offsetDays);
    candidate.setHours(hh, mm, 0, 0);

    if (candidate.getTime() <= from.getTime()) {
      continue;
    }

    if (alarm.days.length === 0) {
      return candidate;
    }

    if (alarm.days.includes(candidate.getDay())) {
      return candidate;
    }
  }
  return null;
}

export function getNextAlarmSummary(
  alarms: AlarmItem[],
  now: Date,
  snoozedUntil: number | null
): { alarm: AlarmItem | null; targetTime: number; countdownText: string } | null {
  let earliest: { alarm: AlarmItem | null; time: number } | null = null;

  if (snoozedUntil && snoozedUntil > now.getTime()) {
    earliest = { alarm: null, time: snoozedUntil };
  }

  for (const alarm of alarms) {
    const nextDate = getNextOccurrenceDate(alarm, now);
    if (nextDate) {
      const t = nextDate.getTime();
      if (!earliest || t < earliest.time) {
        earliest = { alarm, time: t };
      }
    }
  }

  if (!earliest) return null;

  const diffMs = Math.max(0, earliest.time - now.getTime());
  const totalMinutes = Math.ceil(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  let countdownText = '';
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    countdownText = `in ${days}d ${remHours}h`;
  } else if (hours > 0) {
    countdownText = `in ${hours}h ${mins}m`;
  } else if (mins > 0) {
    countdownText = `in ${mins}m`;
  } else {
    countdownText = 'in <1m';
  }

  return {
    alarm: earliest.alarm,
    targetTime: earliest.time,
    countdownText,
  };
}

export function formatTimeDisplay(time24: string, use24Hour: boolean): { main: string; meridiem: string } {
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return { main: time24, meridiem: '' };
  if (use24Hour) {
    return { main: `${h.toString().padStart(2, '0')}:${mStr}`, meridiem: '' };
  }
  const meridiem = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return { main: `${h12}:${mStr}`, meridiem };
}

export const DAY_SHORT_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
