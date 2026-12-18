import React, { useRef, useState } from 'react';
import {
  AlarmClock,
  ArrowLeft,
  FolderOpen,
  HardDrive,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  Sliders,
  Smartphone,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type {
  AlarmItem,
  ClockSettings,
  FolderConfig,
  PlaybackOrder,
  VideoAsset,
} from '../types/alarm';
import {
  CLOCK_COLOR_PRESETS,
  DAY_SHORT_LABELS,
  formatTimeDisplay,
  resolveClockColorHex,
} from '../utils/alarmEngine';
import {
  formatBytes,
  formatDuration,
  getVideoBlobUrl,
  supportsFileSystemAccess,
} from '../utils/videoStorage';
import { AndroidLauncherGuide } from './AndroidLauncherGuide';
import { InstalledAppsModal } from './InstalledAppsModal';
import { PWAInstallButton } from './PWAInstallButton';

interface AlarmSettingsModalProps {
  alarms: AlarmItem[];
  videos: VideoAsset[];
  folderConfig: FolderConfig;
  settings: ClockSettings;
  wakeLockActive: boolean;
  wakeLockSupported: boolean;
  isScanning: boolean;
  storageMessage: string | null;
  isFullscreen: boolean;
  fullscreenMessage: string | null;
  onClose: () => void;
  onUpdateAlarms: (alarms: AlarmItem[]) => void;
  onUpdateSettings: (settings: ClockSettings) => void;
  onPickDirectory: () => void;
  onImportFileList: (files: FileList) => void;
  onRescanDirectory: () => void;
  onDeleteVideo: (videoId: string) => void;
  onClearVideos: () => void;
  onTestAlarm: (alarm?: AlarmItem) => void;
  onRequestFullscreen: () => void;
}

type SettingsTab = 'alarms' | 'storage' | 'display' | 'launcher';

export const AlarmSettingsModal: React.FC<AlarmSettingsModalProps> = ({
  alarms,
  videos,
  folderConfig,
  settings,
  wakeLockActive,
  wakeLockSupported,
  isScanning,
  storageMessage,
  isFullscreen,
  fullscreenMessage,
  onClose,
  onUpdateAlarms,
  onUpdateSettings,
  onPickDirectory,
  onImportFileList,
  onRescanDirectory,
  onDeleteVideo,
  onClearVideos,
  onTestAlarm,
  onRequestFullscreen,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('alarms');
  const [editingAlarm, setEditingAlarm] = useState<AlarmItem | null>(null);
  const [previewVideo, setPreviewVideo] = useState<{ title: string; url: string } | null>(null);
  const [appsModalOpen, setAppsModalOpen] = useState(false);

  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  const fsAccessAvailable = supportsFileSystemAccess();

  const toggleAlarmEnabled = (id: string) => {
    onUpdateAlarms(
      alarms.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))
    );
  };

  const deleteAlarm = (id: string) => {
    onUpdateAlarms(alarms.filter((a) => a.id !== id));
    if (editingAlarm?.id === id) setEditingAlarm(null);
  };

  const openNewAlarmEditor = () => {
    const now = new Date();
    const nextHour = ((now.getHours() + 1) % 24).toString().padStart(2, '0');
    setEditingAlarm({
      id: `alarm_${Date.now()}`,
      time: `${nextHour}:00`,
      label: 'Video Alarm',
      enabled: true,
      days: [1, 2, 3, 4, 5],
      snoozeMinutes: 9,
      playbackOrder: 'shuffle',
      gradualVolume: true,
      backupTone: true,
    });
  };

  const saveEditingAlarm = () => {
    if (!editingAlarm) return;
    const exists = alarms.some((a) => a.id === editingAlarm.id);
    if (exists) {
      onUpdateAlarms(alarms.map((a) => (a.id === editingAlarm.id ? editingAlarm : a)));
    } else {
      onUpdateAlarms([...alarms, editingAlarm]);
    }
    setEditingAlarm(null);
  };

  const handleOpenPreview = async (video: VideoAsset) => {
    const url = await getVideoBlobUrl(video.id);
    if (url) {
      setPreviewVideo({ title: video.name, url });
    }
  };

  const handleClosePreview = () => {
    if (previewVideo) {
      URL.revokeObjectURL(previewVideo.url);
      setPreviewVideo(null);
    }
  };

  const formatDaysSummary = (days: number[]) => {
    if (days.length === 0) return 'Once';
    if (days.length === 7) return 'Every day';
    if (
      days.length === 5 &&
      [1, 2, 3, 4, 5].every((d) => days.includes(d))
    ) {
      return 'Weekdays';
    }
    if (days.length === 2 && days.includes(0) && days.includes(6)) {
      return 'Weekends';
    }
    return days
      .slice()
      .sort((a, b) => a - b)
      .map((d) => DAY_SHORT_LABELS[d])
      .join(', ');
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#08080A] text-zinc-100">
      {/* Compact Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#08080A]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0 sm:px-3.5"
          >
            <ArrowLeft className="h-4 w-4 text-amber-400" />
            <span className="sm:hidden">Clock</span>
            <span className="hidden sm:inline">Back to Clock</span>
          </button>

          <h1 className="hidden text-base font-semibold tracking-tight text-zinc-100 md:block truncate">
            NightWatch Settings
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setAppsModalOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="h-4 w-4 text-amber-400" />
              <span>Apps</span>
            </button>
            <button
              type="button"
              onClick={() => onTestAlarm(alarms.find((a) => a.enabled) || alarms[0])}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0 sm:px-4"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Test Alarm</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Settings sections"
          className="mx-auto grid max-w-5xl grid-cols-4 gap-1 px-4 pb-2.5 sm:px-6"
        >
          {(
            [
              { id: 'alarms', label: 'Alarms', Icon: AlarmClock },
              { id: 'storage', label: 'MicroSD', Icon: HardDrive },
              { id: 'display', label: 'Display', Icon: Sliders },
              { id: 'launcher', label: 'Launcher', Icon: Smartphone },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-2 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-800 text-amber-400'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-5xl pb-16">
          {/* TAB 1: ALARMS */}
          {activeTab === 'alarms' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-zinc-100">Scheduled Alarms</h2>
                  <p className="mt-1 text-sm text-zinc-400">
                    {videos.length > 0
                      ? `${videos.length} video${videos.length === 1 ? '' : 's'} ready from ${folderConfig.folderName}`
                      : 'No microSD videos loaded yet — fallback sunrise animation and chime active'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openNewAlarmEditor}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Alarm</span>
                </button>
              </div>

              {alarms.length === 0 ? (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8 text-center">
                  <p className="text-base font-medium text-zinc-200">No alarms configured</p>
                  <p className="mt-1 text-sm text-zinc-400">
                    Create an alarm to play full-screen videos from your microSD folder.
                  </p>
                  <button
                    type="button"
                    onClick={openNewAlarmEditor}
                    className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create First Alarm</span>
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {alarms.map((alarm) => {
                    const fmt = formatTimeDisplay(alarm.time, settings.use24Hour);
                    const playbackText =
                      alarm.playbackOrder === 'shuffle'
                        ? 'Shuffle folder'
                        : alarm.playbackOrder === 'sequential'
                        ? 'Sequential folder'
                        : videos.find((v) => v.id === alarm.specificVideoId)?.name || 'Specific video';

                    return (
                      <div
                        key={alarm.id}
                        className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 transition-colors ${
                          alarm.enabled
                            ? 'border-zinc-700/80 bg-zinc-900/70'
                            : 'border-zinc-800/60 bg-zinc-950/60 opacity-75'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <button
                            type="button"
                            onClick={() => setEditingAlarm({ ...alarm })}
                            className="text-left focus:outline-none"
                          >
                            <div className="flex items-baseline gap-2">
                              <span className="font-clock text-5xl font-bold tracking-tight text-zinc-100">
                                {fmt.main}
                              </span>
                              {fmt.meridiem && (
                                <span className="font-clock text-xl font-medium text-zinc-400">
                                  {fmt.meridiem}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm font-medium text-zinc-200">
                              {alarm.label || 'Alarm'}
                            </p>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={alarm.enabled}
                            aria-label={`Toggle ${alarm.label || alarm.time}`}
                            onClick={() => toggleAlarmEnabled(alarm.id)}
                            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors ${
                              alarm.enabled ? 'bg-amber-500' : 'bg-zinc-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-6 w-6 rounded-full bg-zinc-950 transition-transform ${
                                alarm.enabled ? 'translate-x-6' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-3">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
                            <span>{formatDaysSummary(alarm.days)}</span>
                            <span aria-hidden="true">·</span>
                            <span>Snooze {alarm.snoozeMinutes}m</span>
                            <span aria-hidden="true">·</span>
                            <span className="max-w-[150px] truncate">{playbackText}</span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingAlarm({ ...alarm })}
                              className="min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              aria-label="Delete alarm"
                              onClick={() => deleteAlarm(alarm.id)}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MICROSD FOLDER STORAGE */}
          {activeTab === 'storage' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <h2 className="text-xl font-semibold text-zinc-100">
                      MicroSD & Local Video Folder
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-400">
                      <span className="text-zinc-200 font-medium">{folderConfig.folderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{videos.length} videos</span>
                      {folderConfig.lastScannedAt > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            Scanned {new Date(folderConfig.lastScannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {fsAccessAvailable && (
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={onPickDirectory}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
                      >
                        <FolderOpen className="h-4 w-4" />
                        <span>Select MicroSD Folder</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => folderInputRef.current?.click()}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        fsAccessAvailable
                          ? 'border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                          : 'bg-amber-500 font-semibold text-zinc-950 hover:bg-amber-400'
                      }`}
                    >
                      <FolderOpen className="h-4 w-4" />
                      <span>{fsAccessAvailable ? 'Import Folder (Fallback)' : 'Select MicroSD Folder'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => filesInputRef.current?.click()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 whitespace-nowrap"
                    >
                      <Video className="h-4 w-4" />
                      <span>Pick Video Files</span>
                    </button>

                    {folderConfig.sourceType === 'fs-access' && (
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={onRescanDirectory}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-zinc-800 whitespace-nowrap"
                      >
                        <RefreshCw className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`} />
                        <span>Rescan</span>
                      </button>
                    )}
                  </div>
                </div>

                {storageMessage && (
                  <p className="mt-4 text-sm text-amber-300">{storageMessage}</p>
                )}

                <p className="mt-4 text-xs leading-relaxed text-zinc-400">
                  In Android Chrome, tap <strong className="text-zinc-200">Select MicroSD Folder</strong>, open the navigation menu inside the file picker, select your SD card volume, and pick your alarm videos folder. Selected videos are indexed offline in local storage so alarms ring reliably even without internet.
                </p>

                {/* Hidden inputs for folder/file selection */}
                <input
                  ref={(el) => {
                    folderInputRef.current = el;
                    if (el) {
                      el.setAttribute('webkitdirectory', '');
                      el.setAttribute('directory', '');
                    }
                  }}
                  type="file"
                  multiple
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onImportFileList(e.target.files);
                    }
                    e.target.value = '';
                  }}
                />
                <input
                  ref={filesInputRef}
                  type="file"
                  multiple
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onImportFileList(e.target.files);
                    }
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Video List */}
              {videos.length === 0 ? (
                <div className="rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-8 text-center">
                  <Video className="mx-auto h-8 w-8 text-zinc-600" />
                  <h3 className="mt-3 text-base font-medium text-zinc-200">
                    No videos loaded from storage
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-sm text-zinc-400">
                    Connect a folder on your microSD card or internal storage containing MP4 or WebM videos. Until then, NightWatch plays a full-screen sunrise canvas and alarm chime.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
                    <span className="text-sm font-medium text-zinc-200">
                      Loaded Alarm Videos
                    </span>
                    <button
                      type="button"
                      onClick={onClearVideos}
                      className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                    >
                      Clear All
                    </button>
                  </div>

                  <ul className="divide-y divide-zinc-800/70">
                    {videos.map((video) => (
                      <li
                        key={video.id}
                        className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-zinc-900/60"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {video.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-400 font-mono-tabular">
                            <span className="truncate max-w-[200px]">{video.relativePath}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDuration(video.duration)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatBytes(video.size)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenPreview(video)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-amber-400 hover:bg-zinc-800"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${video.name}`}
                            onClick={() => onDeleteVideo(video.id)}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DISPLAY & NIGHTSTAND */}
          {activeTab === 'display' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-zinc-100">Clock Appearance</h2>

                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="block text-sm font-medium text-zinc-300">
                      Clock Digit Color
                    </span>
                    <span
                      className="font-clock text-2xl font-bold leading-none"
                      style={{
                        color: resolveClockColorHex(settings),
                        opacity: Math.max(0.2, settings.brightness / 100),
                      }}
                    >
                      {settings.use24Hour ? '07:00' : '7:00 AM'}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {CLOCK_COLOR_PRESETS.map((opt) => {
                      const selected = settings.clockColor === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({ ...settings, clockColor: opt.id })
                          }
                          className={`flex min-h-[46px] items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-amber-400 bg-zinc-800 text-zinc-100'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full shrink-0 border border-white/15"
                            style={{ backgroundColor: opt.hex }}
                          />
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}

                    <label
                      className={`flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                        settings.clockColor === 'custom'
                          ? 'border-amber-400 bg-zinc-800 text-zinc-100'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <input
                        type="color"
                        aria-label="Custom clock color"
                        value={settings.customClockColor || '#38BDF8'}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            clockColor: 'custom',
                            customClockColor: e.target.value,
                          })
                        }
                        className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0 shrink-0"
                      />
                      <span className="truncate">Custom</span>
                    </label>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="clock-brightness" className="text-sm font-medium text-zinc-300">
                      Clock Brightness
                    </label>
                    <span className="text-xs text-zinc-400 font-mono-tabular">
                      {settings.brightness}%
                    </span>
                  </div>
                  <input
                    id="clock-brightness"
                    type="range"
                    min={15}
                    max={100}
                    value={settings.brightness}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        brightness: parseInt(e.target.value, 10),
                      })
                    }
                    className="mt-3 h-2 w-full cursor-pointer accent-amber-500"
                  />
                </div>

                <div className="space-y-3 border-t border-zinc-800 pt-4">
                  {(
                    [
                      {
                        key: 'use24Hour',
                        label: '24-Hour Clock Format',
                        desc: 'Display 00:00–23:59 instead of AM/PM',
                      },
                      {
                        key: 'portraitStacked',
                        label: 'Stack Digits in Portrait',
                        desc: 'Show hours above minutes on vertical phones to fill 85% of screen',
                      },
                      {
                        key: 'showSeconds',
                        label: 'Show Seconds',
                        desc: 'Display live seconds beside minutes',
                      },
                      {
                        key: 'showDateAndNextAlarm',
                        label: 'Show Date & Next Alarm',
                        desc: 'Turn off to show strictly the big clock on home screen',
                      },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-4 py-1"
                    >
                      <div>
                        <p className="text-sm font-medium text-zinc-200">{item.label}</p>
                        <p className="text-xs text-zinc-400">{item.desc}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings[item.key]}
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            [item.key]: !settings[item.key],
                          })
                        }
                        className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors ${
                          settings[item.key] ? 'bg-amber-500' : 'bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-6 w-6 rounded-full bg-zinc-950 transition-transform ${
                            settings[item.key] ? 'translate-x-6' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-zinc-100">Nightstand & Video Behavior</h2>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-4 py-1">
                    <div>
                      <p className="text-sm font-medium text-zinc-200">Keep Screen Awake</p>
                      <p className="text-xs text-zinc-400">
                        {wakeLockSupported
                          ? wakeLockActive
                            ? 'Wake lock active — screen will stay on'
                            : 'Uses Wake Lock API while plugged in'
                          : 'Not supported in this browser — enable Stay Awake in Android Developer Options'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.keepScreenAwake}
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          keepScreenAwake: !settings.keepScreenAwake,
                        })
                      }
                      className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors ${
                        settings.keepScreenAwake ? 'bg-amber-500' : 'bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 rounded-full bg-zinc-950 transition-transform ${
                          settings.keepScreenAwake ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-1">
                    <div>
                      <p className="text-sm font-medium text-zinc-200">Auto-Dim Night Hours</p>
                      <p className="text-xs text-zinc-400">
                        Automatically dim clock between 23:00 and 06:00
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.dimInNightHours}
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          dimInNightHours: !settings.dimInNightHours,
                        })
                      }
                      className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors ${
                        settings.dimInNightHours ? 'bg-amber-500' : 'bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 rounded-full bg-zinc-950 transition-transform ${
                          settings.dimInNightHours ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-1">
                    <div>
                      <p className="text-sm font-medium text-zinc-200">OLED Burn-In Shift</p>
                      <p className="text-xs text-zinc-400">
                        Subtly shifts clock pixels each minute to protect old screens
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.burnInProtection}
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          burnInProtection: !settings.burnInProtection,
                        })
                      }
                      className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors ${
                        settings.burnInProtection ? 'bg-amber-500' : 'bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 rounded-full bg-zinc-950 transition-transform ${
                          settings.burnInProtection ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-4">
                  <span className="block text-sm font-medium text-zinc-300">
                    Full-Screen Alarm Video Framing
                  </span>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl bg-zinc-950 p-1">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, videoFitMode: 'cover' })}
                      className={`min-h-[42px] rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                        settings.videoFitMode === 'cover'
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Fill Screen (Crop)
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, videoFitMode: 'contain' })}
                      className={`min-h-[42px] rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                        settings.videoFitMode === 'contain'
                          ? 'bg-zinc-800 text-zinc-100'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Fit Whole Video
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onRequestFullscreen}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-4 w-4 text-amber-400" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                    <span>
                      {isFullscreen
                        ? 'Exit Fullscreen Clock Mode'
                        : 'Enter Fullscreen Clock Mode'}
                    </span>
                  </button>
                  {fullscreenMessage && (
                    <p className="text-xs leading-relaxed text-zinc-400">
                      {fullscreenMessage}
                    </p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: ANDROID LAUNCHER */}
          {activeTab === 'launcher' && (
            <AndroidLauncherGuide
              isFullscreen={isFullscreen}
              fullscreenMessage={fullscreenMessage}
              onRequestFullscreen={onRequestFullscreen}
            />
          )}
        </div>
      </div>

      {/* ALARM EDITOR MODAL */}
      {editingAlarm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-lg rounded-t-3xl border border-zinc-800 bg-zinc-950 p-6 sm:rounded-2xl max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-100">Edit Alarm</h3>
              <button
                type="button"
                aria-label="Close editor"
                onClick={() => setEditingAlarm(null)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="alarm-time-input" className="block text-xs font-medium text-zinc-400">
                  Alarm Time
                </label>
                <input
                  id="alarm-time-input"
                  type="time"
                  value={editingAlarm.time}
                  onChange={(e) =>
                    setEditingAlarm({ ...editingAlarm, time: e.target.value || '07:00' })
                  }
                  className="mt-2 w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 font-clock text-4xl font-bold text-amber-400 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="alarm-label-input" className="block text-xs font-medium text-zinc-400">
                  Label
                </label>
                <input
                  id="alarm-label-input"
                  type="text"
                  value={editingAlarm.label}
                  onChange={(e) => setEditingAlarm({ ...editingAlarm, label: e.target.value })}
                  placeholder="Morning Wake Up"
                  className="mt-2 min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-zinc-400">Repeat Days</span>
                <div className="mt-2 grid grid-cols-7 gap-1.5">
                  {DAY_SHORT_LABELS.map((dayLabel, dayIdx) => {
                    const active = editingAlarm.days.includes(dayIdx);
                    return (
                      <button
                        key={dayLabel}
                        type="button"
                        onClick={() => {
                          const days = active
                            ? editingAlarm.days.filter((d) => d !== dayIdx)
                            : [...editingAlarm.days, dayIdx];
                          setEditingAlarm({ ...editingAlarm, days });
                        }}
                        className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-amber-500 text-zinc-950'
                            : 'border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {dayLabel.slice(0, 2)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="alarm-snooze" className="block text-xs font-medium text-zinc-400">
                    Snooze Duration
                  </label>
                  <select
                    id="alarm-snooze"
                    value={editingAlarm.snoozeMinutes}
                    onChange={(e) =>
                      setEditingAlarm({
                        ...editingAlarm,
                        snoozeMinutes: parseInt(e.target.value, 10),
                      })
                    }
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                  >
                    <option value={5}>5 minutes</option>
                    <option value={9}>9 minutes</option>
                    <option value={10}>10 minutes</option>
                    <option value={15}>15 minutes</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="alarm-playback" className="block text-xs font-medium text-zinc-400">
                    Video Selection
                  </label>
                  <select
                    id="alarm-playback"
                    value={editingAlarm.playbackOrder}
                    onChange={(e) =>
                      setEditingAlarm({
                        ...editingAlarm,
                        playbackOrder: e.target.value as PlaybackOrder,
                      })
                    }
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="shuffle">Shuffle MicroSD Folder</option>
                    <option value="sequential">Play in Order</option>
                    <option value="specific">Specific Video</option>
                  </select>
                </div>
              </div>

              {editingAlarm.playbackOrder === 'specific' && (
                <div>
                  <label htmlFor="specific-video" className="block text-xs font-medium text-zinc-400">
                    Choose Video
                  </label>
                  <select
                    id="specific-video"
                    value={editingAlarm.specificVideoId || ''}
                    onChange={(e) =>
                      setEditingAlarm({ ...editingAlarm, specificVideoId: e.target.value })
                    }
                    className="mt-2 min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="">Select from folder...</option>
                    {videos.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-3 border-t border-zinc-800 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-200">Gradual Volume Fade-In</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editingAlarm.gradualVolume}
                    onClick={() =>
                      setEditingAlarm({
                        ...editingAlarm,
                        gradualVolume: !editingAlarm.gradualVolume,
                      })
                    }
                    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                      editingAlarm.gradualVolume ? 'bg-amber-500' : 'bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 rounded-full bg-zinc-950 transition-transform ${
                        editingAlarm.gradualVolume ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-200">Play Backup Chime if Silent</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editingAlarm.backupTone}
                    onClick={() =>
                      setEditingAlarm({
                        ...editingAlarm,
                        backupTone: !editingAlarm.backupTone,
                      })
                    }
                    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${
                      editingAlarm.backupTone ? 'bg-amber-500' : 'bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 rounded-full bg-zinc-950 transition-transform ${
                        editingAlarm.backupTone ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setEditingAlarm(null)}
                className="min-h-[48px] flex-1 rounded-xl border border-zinc-800 bg-zinc-900 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEditingAlarm}
                className="min-h-[48px] flex-1 rounded-xl bg-amber-500 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Save Alarm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIDEO PREVIEW MODAL */}
      {previewVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
              <span className="truncate text-sm font-medium text-zinc-200">
                {previewVideo.title}
              </span>
              <button
                type="button"
                onClick={handleClosePreview}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <video
              src={previewVideo.url}
              controls
              autoPlay
              playsInline
              className="max-h-[70dvh] w-full bg-black"
            />
          </div>
        </div>
      )}

      {/* INSTALLED APPS LAUNCHER MODAL */}
      {appsModalOpen && (
        <InstalledAppsModal onClose={() => setAppsModalOpen(false)} />
      )}
    </div>
  );
};
