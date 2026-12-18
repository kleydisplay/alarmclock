export type ClockThemeColor =
  | 'amber'
  | 'crimson'
  | 'emerald'
  | 'cobalt'
  | 'violet'
  | 'coral'
  | 'gold'
  | 'ice'
  | 'chalk'
  | 'custom';
export type PlaybackOrder = 'sequential' | 'shuffle' | 'specific';
export type VideoFitMode = 'cover' | 'contain';

export interface AlarmItem {
  id: string;
  time: string; // "HH:MM" 24h format
  label: string;
  enabled: boolean;
  days: number[]; // 0 = Sun, 1 = Mon ... 6 = Sat. Empty = one-time
  snoozeMinutes: number;
  playbackOrder: PlaybackOrder;
  specificVideoId?: string;
  gradualVolume: boolean;
  backupTone: boolean;
}

export interface VideoAsset {
  id: string;
  name: string;
  relativePath: string;
  size: number;
  type: string;
  lastModified: number;
  source: 'indexeddb' | 'directory-handle';
  duration?: number;
}

export interface FolderConfig {
  folderName: string;
  sourceType: 'fs-access' | 'webkitdirectory' | 'none';
  lastScannedAt: number;
  fileCount: number;
}

export interface ClockSettings {
  use24Hour: boolean;
  showSeconds: boolean;
  showDateAndNextAlarm: boolean;
  clockColor: ClockThemeColor;
  customClockColor: string;
  portraitStacked: boolean;
  brightness: number; // 15 to 100
  burnInProtection: boolean;
  keepScreenAwake: boolean;
  videoFitMode: VideoFitMode;
  tapAnywhereForSettings: boolean;
  dimInNightHours: boolean;
}

export interface RingingState {
  alarm: AlarmItem;
  video: VideoAsset | null;
  videoUrl: string | null;
  startedAt: number;
  isTest: boolean;
}
