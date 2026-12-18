import { useCallback, useEffect, useRef, useState } from 'react';
import { useWakeLock } from './hooks/usePWAInstall';
import { AlarmSettingsModal } from './components/AlarmSettingsModal';
import { ClockLauncherScreen } from './components/ClockLauncherScreen';
import { VideoAlarmOverlay } from './components/VideoAlarmOverlay';
import type { AlarmItem, ClockSettings, FolderConfig, RingingState, VideoAsset } from './types/alarm';
import {
  loadAlarms,
  loadFolderConfig,
  loadSettings,
  saveAlarms,
  saveFolderConfig,
  saveSettings,
  selectVideoForAlarm,
} from './utils/alarmEngine';
import { unlockAudioContext } from './utils/alarmAudio';
import {
  clearSavedDirectoryHandle,
  clearStoredVideos,
  deleteSingleVideo,
  getSavedDirectoryHandle,
  getVideoBlobUrl,
  importFilesFromInput,
  loadCachedVideos,
  pickAndScanMicroSDFolder,
  scanSavedDirectoryHandle,
} from './utils/videoStorage';

interface NightWatchNativeBridge {
  isFullscreen?: () => boolean;
  setFullscreen?: (enabled: boolean) => boolean;
  toggleFullscreen?: () => boolean;
}

declare global {
  interface Window {
    NightWatchNative?: NightWatchNativeBridge;
  }
}

export default function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [alarms, setAlarms] = useState<AlarmItem[]>(() => loadAlarms());
  const [settings, setSettings] = useState<ClockSettings>(() => loadSettings());
  const [folderConfig, setFolderConfig] = useState<FolderConfig>(() => loadFolderConfig());
  const [videos, setVideos] = useState<VideoAsset[]>([]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ringing, setRinging] = useState<RingingState | null>(null);
  const [snoozedUntil, setSnoozedUntil] = useState<number | null>(null);
  const [snoozedAlarm, setSnoozedAlarm] = useState<AlarmItem | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [storageMessage, setStorageMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState<string | null>(null);

  const lastTriggeredMinuteRef = useRef<string>('');
  const activeVideoUrlRef = useRef<string | null>(null);

  const {
    supported: wakeLockSupported,
    isActive: wakeLockActive,
    requestWakeLock,
  } = useWakeLock(settings.keepScreenAwake);

  // Live 1-second clock ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Load cached microSD videos from IndexedDB on boot
  useEffect(() => {
    let mounted = true;
    loadCachedVideos()
      .then((cached) => {
        if (mounted) {
          setVideos(cached);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const triggerRinging = useCallback(
    async (alarm: AlarmItem, isTest = false) => {
      if (activeVideoUrlRef.current) {
        URL.revokeObjectURL(activeVideoUrlRef.current);
        activeVideoUrlRef.current = null;
      }

      const selectedVideo = selectVideoForAlarm(alarm, videos);
      let videoUrl: string | null = null;
      if (selectedVideo) {
        videoUrl = await getVideoBlobUrl(selectedVideo.id);
        activeVideoUrlRef.current = videoUrl;
      }

      setSettingsOpen(false);
      setRinging({
        alarm,
        video: selectedVideo,
        videoUrl,
        startedAt: Date.now(),
        isTest,
      });
    },
    [videos]
  );

  // Alarm scheduler check every second
  useEffect(() => {
    if (ringing) return;

    const currentMs = now.getTime();
    if (snoozedUntil && snoozedAlarm && currentMs >= snoozedUntil) {
      const alarmToRing = snoozedAlarm;
      setSnoozedUntil(null);
      setSnoozedAlarm(null);
      triggerRinging(alarmToRing, false);
      return;
    }

    const hh = now.getHours().toString().padStart(2, '0');
    const mm = now.getMinutes().toString().padStart(2, '0');
    const hhmm = `${hh}:${mm}`;
    const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${hhmm}`;

    if (lastTriggeredMinuteRef.current === minuteKey) return;

    const dayOfWeek = now.getDay();
    for (const alarm of alarms) {
      if (!alarm.enabled) continue;
      if (alarm.time !== hhmm) continue;
      if (alarm.days.length > 0 && !alarm.days.includes(dayOfWeek)) continue;

      lastTriggeredMinuteRef.current = minuteKey;

      // Disable one-time alarms automatically once triggered
      if (alarm.days.length === 0) {
        const updated = alarms.map((a) =>
          a.id === alarm.id ? { ...a, enabled: false } : a
        );
        setAlarms(updated);
        saveAlarms(updated);
      }

      triggerRinging(alarm, false);
      break;
    }
  }, [now, alarms, ringing, snoozedUntil, snoozedAlarm, triggerRinging]);

  const syncFullscreenState = useCallback(() => {
    if (window.NightWatchNative?.isFullscreen) {
      try {
        setIsFullscreen(Boolean(window.NightWatchNative.isFullscreen()));
        return;
      } catch {
        // Fall through to DOM fullscreen check
      }
    }
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
  }, []);

  useEffect(() => {
    syncFullscreenState();
    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);
    window.addEventListener('focus', syncFullscreenState);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      document.removeEventListener('webkitfullscreenchange', syncFullscreenState);
      window.removeEventListener('focus', syncFullscreenState);
    };
  }, [syncFullscreenState]);

  const enterImmersiveFullscreen = useCallback(async () => {
    if (window.NightWatchNative?.setFullscreen) {
      try {
        const active = Boolean(window.NightWatchNative.setFullscreen(true));
        setIsFullscreen(active);
        return true;
      } catch {
        // Continue to DOM fallback
      }
    }

    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      setIsFullscreen(true);
      return true;
    }

    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    try {
      await root.requestFullscreen({ navigationUI: 'hide' });
      setIsFullscreen(true);
      return true;
    } catch {
      try {
        await root.requestFullscreen();
        setIsFullscreen(true);
        return true;
      } catch {
        try {
          if (typeof root.webkitRequestFullscreen === 'function') {
            await Promise.resolve(root.webkitRequestFullscreen());
            syncFullscreenState();
            return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
          }
        } catch {
          // Ignore if browser blocks fullscreen
        }
      }
    }
    return false;
  }, [syncFullscreenState]);

  const handleOpenSettings = () => {
    unlockAudioContext();
    if (settings.keepScreenAwake) {
      requestWakeLock();
    }
    setFullscreenMessage(null);
    enterImmersiveFullscreen();
    setSettingsOpen(true);
  };

  const handleUpdateAlarms = (nextAlarms: AlarmItem[]) => {
    setAlarms(nextAlarms);
    saveAlarms(nextAlarms);
  };

  const handleUpdateSettings = (nextSettings: ClockSettings) => {
    setSettings(nextSettings);
    saveSettings(nextSettings);
  };

  const handlePickDirectory = async () => {
    setIsScanning(true);
    setStorageMessage(null);
    try {
      const result = await pickAndScanMicroSDFolder();
      setVideos(result.videos);
      setFolderConfig(result.config);
      saveFolderConfig(result.config);
      setStorageMessage(
        result.videos.length > 0
          ? `Loaded ${result.videos.length} video${result.videos.length === 1 ? '' : 's'} from "${result.config.folderName}".`
          : `Connected "${result.config.folderName}", but no supported video files were found inside.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Folder selection cancelled.';
      if (!msg.toLowerCase().includes('abort')) {
        setStorageMessage(msg);
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleImportFileList = async (files: FileList) => {
    setIsScanning(true);
    setStorageMessage(null);
    try {
      const result = await importFilesFromInput(files);
      setVideos(result.videos);
      setFolderConfig(result.config);
      saveFolderConfig(result.config);
      setStorageMessage(
        result.videos.length > 0
          ? `Imported ${result.videos.length} video${result.videos.length === 1 ? '' : 's'} from "${result.config.folderName}".`
          : 'No video files found in the selected folder.'
      );
    } catch (err) {
      setStorageMessage(
        err instanceof Error ? err.message : 'Failed to import videos.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleRescanDirectory = async () => {
    setIsScanning(true);
    setStorageMessage(null);
    try {
      const handle = await getSavedDirectoryHandle();
      if (!handle) {
        setStorageMessage('Please select the microSD folder again to grant permission.');
        return;
      }
      const result = await scanSavedDirectoryHandle(handle);
      setVideos(result.videos);
      setFolderConfig(result.config);
      saveFolderConfig(result.config);
      setStorageMessage(`Rescanned "${result.config.folderName}" — ${result.videos.length} videos found.`);
    } catch (err) {
      setStorageMessage(
        err instanceof Error ? err.message : 'Could not rescan folder.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    await deleteSingleVideo(videoId);
    const remaining = videos.filter((v) => v.id !== videoId);
    setVideos(remaining);
    const updatedCfg = { ...folderConfig, fileCount: remaining.length };
    setFolderConfig(updatedCfg);
    saveFolderConfig(updatedCfg);
  };

  const handleClearVideos = async () => {
    await clearStoredVideos();
    await clearSavedDirectoryHandle();
    setVideos([]);
    const clearedCfg: FolderConfig = {
      folderName: 'No folder connected',
      sourceType: 'none',
      lastScannedAt: 0,
      fileCount: 0,
    };
    setFolderConfig(clearedCfg);
    saveFolderConfig(clearedCfg);
    setStorageMessage('Cleared loaded video library.');
  };

  const handleSnoozeAlarm = () => {
    if (!ringing) return;
    const snoozeMs = ringing.alarm.snoozeMinutes * 60 * 1000;
    setSnoozedUntil(Date.now() + snoozeMs);
    setSnoozedAlarm(ringing.alarm);
    if (activeVideoUrlRef.current) {
      URL.revokeObjectURL(activeVideoUrlRef.current);
      activeVideoUrlRef.current = null;
    }
    setRinging(null);
  };

  const handleStopAlarm = () => {
    if (activeVideoUrlRef.current) {
      URL.revokeObjectURL(activeVideoUrlRef.current);
      activeVideoUrlRef.current = null;
    }
    setSnoozedUntil(null);
    setSnoozedAlarm(null);
    setRinging(null);
  };

  const handleTestAlarm = (alarm?: AlarmItem) => {
    unlockAudioContext();
    const target: AlarmItem = alarm || {
      id: 'test_alarm',
      time: '07:00',
      label: 'Video Alarm Test',
      enabled: true,
      days: [],
      snoozeMinutes: 9,
      playbackOrder: 'shuffle',
      gradualVolume: false,
      backupTone: true,
    };
    triggerRinging(target, true);
  };

  const handleRequestFullscreen = async () => {
    setFullscreenMessage(null);

    if (window.NightWatchNative?.toggleFullscreen) {
      try {
        const active = Boolean(window.NightWatchNative.toggleFullscreen());
        setIsFullscreen(active);
        setFullscreenMessage(
          active
            ? 'Fullscreen immersive mode enabled (status and navigation bars hidden).'
            : 'System bars visible. Tap again to hide them.'
        );
        return;
      } catch {
        // Fall through to DOM fullscreen API
      }
    }

    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };

    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await Promise.resolve(doc.webkitExitFullscreen());
        }
        setIsFullscreen(false);
        setFullscreenMessage('Exited fullscreen mode.');
      } else {
        const entered = await enterImmersiveFullscreen();
        if (entered) {
          setFullscreenMessage('Fullscreen clock mode active.');
        } else {
          setFullscreenMessage(
            'Browser view blocked fullscreen. Open directly in Chrome or install as the Android Launcher APK.'
          );
        }
      }
    } catch {
      setFullscreenMessage(
        'Browser view blocked fullscreen. Open directly in Chrome or install as the Android Launcher APK.'
      );
    }
  };

  return (
    <>
      <ClockLauncherScreen
        now={now}
        alarms={alarms}
        settings={settings}
        snoozedUntil={snoozedUntil}
        onOpenSettings={handleOpenSettings}
      />

      {settingsOpen && (
        <AlarmSettingsModal
          alarms={alarms}
          videos={videos}
          folderConfig={folderConfig}
          settings={settings}
          wakeLockActive={wakeLockActive}
          wakeLockSupported={wakeLockSupported}
          isScanning={isScanning}
          storageMessage={storageMessage}
          isFullscreen={isFullscreen}
          fullscreenMessage={fullscreenMessage}
          onClose={() => {
            setFullscreenMessage(null);
            enterImmersiveFullscreen();
            setSettingsOpen(false);
          }}
          onUpdateAlarms={handleUpdateAlarms}
          onUpdateSettings={handleUpdateSettings}
          onPickDirectory={handlePickDirectory}
          onImportFileList={handleImportFileList}
          onRescanDirectory={handleRescanDirectory}
          onDeleteVideo={handleDeleteVideo}
          onClearVideos={handleClearVideos}
          onTestAlarm={handleTestAlarm}
          onRequestFullscreen={handleRequestFullscreen}
        />
      )}

      {ringing && (
        <VideoAlarmOverlay
          ringing={ringing}
          now={now}
          use24Hour={settings.use24Hour}
          videoFitMode={settings.videoFitMode}
          onSnooze={handleSnoozeAlarm}
          onStop={handleStopAlarm}
        />
      )}
    </>
  );
}
