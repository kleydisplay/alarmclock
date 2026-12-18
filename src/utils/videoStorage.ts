import type { FolderConfig, VideoAsset } from '../types/alarm';

const DB_NAME = 'nightwatch_alarm_db';
const DB_VERSION = 1;
const STORE_VIDEOS = 'videos';
const STORE_HANDLES = 'handles';
const HANDLE_KEY = 'microsd_folder';

const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.webm',
  '.mov',
  '.mkv',
  '.m4v',
  '.3gp',
  '.avi',
  '.ogv',
]);

interface StoredVideoRecord {
  id: string;
  name: string;
  relativePath: string;
  size: number;
  type: string;
  lastModified: number;
  blob: Blob;
  duration?: number;
}

function isVideoFile(name: string, mimeType: string): boolean {
  if (mimeType && mimeType.startsWith('video/')) return true;
  const lower = name.toLowerCase();
  for (const ext of VIDEO_EXTENSIONS) {
    if (lower.endsWith(ext)) return true;
  }
  return false;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_VIDEOS)) {
        db.createObjectStore(STORE_VIDEOS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function supportsFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readwrite');
    tx.objectStore(STORE_HANDLES).put(handle, HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getSavedDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readonly');
    const req = tx.objectStore(STORE_HANDLES).get(HANDLE_KEY);
    req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function clearSavedDirectoryHandle(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readwrite');
    tx.objectStore(STORE_HANDLES).delete(HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearStoredVideos(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_VIDEOS, 'readwrite');
    tx.objectStore(STORE_VIDEOS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function readVideoDuration(file: Blob): Promise<number | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const timeout = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    }, 2000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      const dur = Number.isFinite(video.duration) ? video.duration : undefined;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    video.onerror = () => {
      window.clearTimeout(timeout);
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    video.src = url;
  });
}

interface HandleFileEntry {
  file: File;
  relativePath: string;
}

type DirectoryHandleWithAsyncIterator = FileSystemDirectoryHandle & {
  values?: () => AsyncIterable<FileSystemHandle>;
  queryPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (opts: { mode: 'read' }) => Promise<PermissionState>;
};

async function collectFilesFromDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  prefix = ''
): Promise<HandleFileEntry[]> {
  const entries: HandleFileEntry[] = [];
  const iterableHandle = dirHandle as DirectoryHandleWithAsyncIterator;
  if (!iterableHandle.values) return entries;

  for await (const entry of iterableHandle.values()) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === 'file') {
      const file = await (entry as FileSystemFileHandle).getFile();
      if (isVideoFile(file.name, file.type)) {
        entries.push({ file, relativePath: rel });
      }
    } else if (entry.kind === 'directory') {
      const nested = await collectFilesFromDirectoryHandle(entry as FileSystemDirectoryHandle, rel);
      entries.push(...nested);
    }
  }
  return entries;
}

export async function pickAndScanMicroSDFolder(): Promise<{
  videos: VideoAsset[];
  config: FolderConfig;
}> {
  if (!supportsFileSystemAccess()) {
    throw new Error('Directory Picker API is unavailable in this browser.');
  }
  const pickerWindow = window as Window & {
    showDirectoryPicker?: (opts: { mode: 'read' }) => Promise<FileSystemDirectoryHandle>;
  };
  if (!pickerWindow.showDirectoryPicker) {
    throw new Error('Directory Picker API is unavailable in this browser.');
  }
  const dirHandle = await pickerWindow.showDirectoryPicker({
    mode: 'read',
  });

  await saveDirectoryHandle(dirHandle);
  return scanSavedDirectoryHandle(dirHandle);
}

export async function scanSavedDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle
): Promise<{ videos: VideoAsset[]; config: FolderConfig }> {
  const permHandle = dirHandle as DirectoryHandleWithAsyncIterator;
  const permOpts = { mode: 'read' as const };
  if (permHandle.queryPermission && (await permHandle.queryPermission(permOpts)) !== 'granted') {
    const req = permHandle.requestPermission
      ? await permHandle.requestPermission(permOpts)
      : 'denied';
    if (req !== 'granted') {
      throw new Error('Storage permission was not granted for the selected folder.');
    }
  }

  const collected = await collectFilesFromDirectoryHandle(dirHandle);
  collected.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  // Also cache blobs into IndexedDB so alarm playback is instantaneous even if SD card sleeps
  await clearStoredVideos();
  const db = await openDatabase();
  const assets: VideoAsset[] = [];

  for (const item of collected) {
    const id = `fs_${item.relativePath}`;
    const duration = await readVideoDuration(item.file);
    const record: StoredVideoRecord = {
      id,
      name: item.file.name,
      relativePath: item.relativePath,
      size: item.file.size,
      type: item.file.type || 'video/mp4',
      lastModified: item.file.lastModified,
      blob: item.file,
      duration,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_VIDEOS, 'readwrite');
      tx.objectStore(STORE_VIDEOS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    assets.push({
      id,
      name: record.name,
      relativePath: record.relativePath,
      size: record.size,
      type: record.type,
      lastModified: record.lastModified,
      source: 'directory-handle',
      duration,
    });
  }

  const config: FolderConfig = {
    folderName: dirHandle.name,
    sourceType: 'fs-access',
    lastScannedAt: Date.now(),
    fileCount: assets.length,
  };

  return { videos: assets, config };
}

export async function importFilesFromInput(fileList: FileList): Promise<{
  videos: VideoAsset[];
  config: FolderConfig;
}> {
  const allFiles = Array.from(fileList).filter((f) => isVideoFile(f.name, f.type));
  allFiles.sort((a, b) => {
    const pathA = (a as File & { webkitRelativePath?: string }).webkitRelativePath || a.name;
    const pathB = (b as File & { webkitRelativePath?: string }).webkitRelativePath || b.name;
    return pathA.localeCompare(pathB);
  });

  await clearStoredVideos();
  await clearSavedDirectoryHandle();
  const db = await openDatabase();
  const assets: VideoAsset[] = [];

  let detectedFolder = 'Selected Videos';

  for (const file of allFiles) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (rel.includes('/')) {
      detectedFolder = rel.split('/')[0] || detectedFolder;
    }
    const id = `idb_${rel}_${file.size}`;
    const duration = await readVideoDuration(file);
    const record: StoredVideoRecord = {
      id,
      name: file.name,
      relativePath: rel,
      size: file.size,
      type: file.type || 'video/mp4',
      lastModified: file.lastModified,
      blob: file,
      duration,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_VIDEOS, 'readwrite');
      tx.objectStore(STORE_VIDEOS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    assets.push({
      id,
      name: record.name,
      relativePath: record.relativePath,
      size: record.size,
      type: record.type,
      lastModified: record.lastModified,
      source: 'indexeddb',
      duration,
    });
  }

  const config: FolderConfig = {
    folderName: detectedFolder,
    sourceType: 'webkitdirectory',
    lastScannedAt: Date.now(),
    fileCount: assets.length,
  };

  return { videos: assets, config };
}

export async function loadCachedVideos(): Promise<VideoAsset[]> {
  const db = await openDatabase();
  const records = await new Promise<StoredVideoRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_VIDEOS, 'readonly');
    const req = tx.objectStore(STORE_VIDEOS).getAll();
    req.onsuccess = () => resolve((req.result as StoredVideoRecord[]) || []);
    req.onerror = () => reject(req.error);
  });

  return records
    .map((r) => ({
      id: r.id,
      name: r.name,
      relativePath: r.relativePath,
      size: r.size,
      type: r.type,
      lastModified: r.lastModified,
      source: r.id.startsWith('fs_') ? ('directory-handle' as const) : ('indexeddb' as const),
      duration: r.duration,
    }))
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

export async function getVideoBlobUrl(videoId: string): Promise<string | null> {
  const db = await openDatabase();
  const record = await new Promise<StoredVideoRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_VIDEOS, 'readonly');
    const req = tx.objectStore(STORE_VIDEOS).get(videoId);
    req.onsuccess = () => resolve(req.result as StoredVideoRecord | undefined);
    req.onerror = () => reject(req.error);
  });

  if (record?.blob) {
    return URL.createObjectURL(record.blob);
  }
  return null;
}

export async function deleteSingleVideo(videoId: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_VIDEOS, 'readwrite');
    tx.objectStore(STORE_VIDEOS).delete(videoId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '--:--';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
