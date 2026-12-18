import React, { useEffect, useState } from 'react';
import { ExternalLink, LayoutGrid, Plus, RotateCcw, Trash2, X } from 'lucide-react';

export interface AppShortcut {
  id: string;
  name: string;
  target: string; // Android package ID (e.g. com.spotify.music) OR full intent/scheme URI
  kind: 'package' | 'intent' | 'uri';
  category: string;
}

const SHORTCUTS_STORAGE_KEY = 'nightwatch_app_shortcuts_v1';

const DEFAULT_SHORTCUTS: AppShortcut[] = [
  {
    id: 'sys_settings',
    name: 'Android Settings',
    target: 'intent:#Intent;action=android.settings.SETTINGS;end',
    kind: 'intent',
    category: 'System',
  },
  {
    id: 'sys_wifi',
    name: 'Wi-Fi & Network',
    target: 'intent:#Intent;action=android.settings.WIFI_SETTINGS;end',
    kind: 'intent',
    category: 'System',
  },
  {
    id: 'sys_display',
    name: 'Display Brightness',
    target: 'intent:#Intent;action=android.settings.DISPLAY_SETTINGS;end',
    kind: 'intent',
    category: 'System',
  },
  {
    id: 'sys_storage',
    name: 'Storage & MicroSD',
    target: 'intent:#Intent;action=android.settings.INTERNAL_STORAGE_SETTINGS;end',
    kind: 'intent',
    category: 'System',
  },
  {
    id: 'app_files',
    name: 'Files Manager',
    target: 'com.google.android.apps.nbu.files',
    kind: 'package',
    category: 'Utility',
  },
  {
    id: 'app_youtube',
    name: 'YouTube',
    target: 'com.google.android.youtube',
    kind: 'package',
    category: 'Media',
  },
  {
    id: 'app_spotify',
    name: 'Spotify',
    target: 'com.spotify.music',
    kind: 'package',
    category: 'Media',
  },
  {
    id: 'app_vlc',
    name: 'VLC Player',
    target: 'org.videolan.vlc',
    kind: 'package',
    category: 'Media',
  },
];

function loadShortcuts(): AppShortcut[] {
  try {
    const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
    if (!raw) return DEFAULT_SHORTCUTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SHORTCUTS;
  } catch {
    return DEFAULT_SHORTCUTS;
  }
}

function buildLaunchHref(shortcut: AppShortcut): string {
  if (shortcut.kind === 'package') {
    const pkg = shortcut.target.trim();
    return `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${encodeURIComponent(pkg)};end`;
  }
  return shortcut.target.trim();
}

interface InstalledAppsModalProps {
  onClose: () => void;
}

export const InstalledAppsModal: React.FC<InstalledAppsModalProps> = ({ onClose }) => {
  const [shortcuts, setShortcuts] = useState<AppShortcut[]>(() => loadShortcuts());
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newKind, setNewKind] = useState<'package' | 'uri'>('package');
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(shortcuts));
  }, [shortcuts]);

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    const trimmedTarget = newTarget.trim();
    if (!trimmedName || !trimmedTarget) return;

    const item: AppShortcut = {
      id: `app_${Date.now()}`,
      name: trimmedName,
      target: trimmedTarget,
      kind: newKind,
      category: 'Pinned',
    };
    setShortcuts((prev) => [item, ...prev]);
    setNewName('');
    setNewTarget('');
    setShowAddForm(false);
  };

  const handleRemove = (id: string) => {
    setShortcuts((prev) => prev.filter((s) => s.id !== id));
  };

  const handleResetDefaults = () => {
    setShortcuts(DEFAULT_SHORTCUTS);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Launch installed apps"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 sm:rounded-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <LayoutGrid className="h-5 w-5 text-amber-400 shrink-0" />
            <h2 className="truncate text-lg font-semibold text-zinc-100">
              Launch Installed Apps
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Add App</span>
            </button>
            <button
              type="button"
              aria-label="Close app launcher"
              onClick={onClose}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {showAddForm && (
            <form
              onSubmit={handleAddShortcut}
              className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-zinc-100">
                  Pin Installed Android App
                </h3>
                <div className="flex items-center gap-1 rounded-lg bg-zinc-950 p-1">
                  <button
                    type="button"
                    onClick={() => setNewKind('package')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      newKind === 'package'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Package ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewKind('uri')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      newKind === 'uri'
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    App URI
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="app-name" className="block text-xs text-zinc-400">
                    App Name
                  </label>
                  <input
                    id="app-name"
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. WhatsApp"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="app-target" className="block text-xs text-zinc-400">
                    {newKind === 'package' ? 'Android Package Name' : 'URI / Intent Scheme'}
                  </label>
                  <input
                    id="app-target"
                    type="text"
                    required
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    placeholder={
                      newKind === 'package' ? 'com.whatsapp' : 'spotify:// or intent:#Intent;...'
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100 font-mono-tabular focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="min-h-[40px] rounded-xl border border-zinc-800 px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-amber-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                >
                  Save Shortcut
                </button>
              </div>
            </form>
          )}

          {launchNotice && (
            <p className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-2.5 text-xs text-amber-300">
              {launchNotice}
            </p>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2">
            {shortcuts.map((app) => {
              const href = buildLaunchHref(app);
              return (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/50 p-2 pl-4 transition-colors hover:border-zinc-700"
                >
                  <a
                    href={href}
                    onClick={() => {
                      setLaunchNotice(
                        `Sending launch intent for ${app.name}. On Android Chrome this opens the installed app directly.`
                      );
                    }}
                    className="flex min-h-[48px] min-w-0 flex-1 items-center justify-between gap-3 py-1"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {app.name}
                      </p>
                      <p className="truncate text-xs text-zinc-400 font-mono-tabular">
                        {app.category} · {app.kind === 'package' ? app.target : 'System Intent'}
                      </p>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-amber-400" />
                  </a>

                  <button
                    type="button"
                    aria-label={`Remove ${app.name}`}
                    onClick={() => handleRemove(app.id)}
                    className="inline-flex min-h-[44px] min-w-[40px] shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 border-t border-zinc-800/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-zinc-400">
              Web browsers restrict reading the full phone app list; use Android Intent shortcuts above in PWA mode, or use the Native Android Launcher code (Launcher tab) for automatic full app discovery.
            </p>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-zinc-800 px-3 text-xs font-medium text-zinc-300 hover:bg-zinc-900 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restore Defaults</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
