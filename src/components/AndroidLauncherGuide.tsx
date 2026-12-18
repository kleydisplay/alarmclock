import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

const ANDROID_MANIFEST_XML = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.nightwatch.videoalarm">

    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
    <uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission android:name="android.permission.VIBRATE" />

    <queries>
        <intent>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent>
    </queries>

    <application
        android:allowBackup="true"
        android:label="NightWatch"
        android:theme="@android:style/Theme.DeviceDefault.NoActionBar.Fullscreen">

        <!-- Custom Launcher Home Screen (Only Big Clock, tap opens Settings) -->
        <activity
            android:name=".LauncherClockActivity"
            android:exported="true"
            android:launchMode="singleTask"
            android:screenOrientation="sensor"
            android:showWhenLocked="true"
            android:turnScreenOn="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.HOME" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <activity
            android:name=".SettingsActivity"
            android:exported="false" />

        <activity
            android:name=".InstalledAppsActivity"
            android:exported="false" />

        <activity
            android:name=".VideoAlarmActivity"
            android:exported="false"
            android:showWhenLocked="true"
            android:turnScreenOn="true"
            android:keepScreenOn="true" />

        <receiver
            android:name=".AlarmReceiver"
            android:exported="false" />
    </application>
</manifest>`;

const LAUNCHER_ACTIVITY_KT = `package com.nightwatch.videoalarm

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.TextClock

class LauncherClockActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        window.decorView.setBackgroundColor(0xFF030304.toInt())

        val clock = TextClock(this).apply {
            format12Hour = null
            format24Hour = "HH:mm"
            textSize = 140f
            setTextColor(0xFFF59E0B.toInt())
            setBackgroundColor(0xFF030304.toInt())
            gravity = android.view.Gravity.CENTER
            layoutParams = android.view.ViewGroup.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                android.view.ViewGroup.LayoutParams.MATCH_PARENT
            )
            setOnClickListener {
                startActivity(Intent(this@LauncherClockActivity, SettingsActivity::class.java))
            }
        }
        setContentView(clock)
        hideSystemBars()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    private fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let { controller ->
                controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                controller.systemBarsBehavior =
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
            )
        }
    }

    @Deprecated("Launcher home screen ignores back button")
    override fun onBackPressed() {
        // Stay on launcher home clock
    }
}`;

const SETTINGS_AND_ALARM_KT = `package com.nightwatch.videoalarm

import android.app.Activity
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TimePicker
import android.widget.VideoView
import androidx.documentfile.provider.DocumentFile
import java.util.Calendar

class SettingsActivity : Activity() {
    private val PICK_SD_FOLDER = 1001

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = getSharedPreferences("nightwatch", MODE_PRIVATE)
        val timePicker = TimePicker(this).apply { setIs24HourView(true) }

        val pickFolderBtn = Button(this).apply {
            text = "Select microSD Video Folder"
            setOnClickListener {
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                    addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION or
                        Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    )
                }
                startActivityForResult(intent, PICK_SD_FOLDER)
            }
        }

        val openAppsBtn = Button(this).apply {
            text = "Launch Other Installed Apps"
            setOnClickListener {
                startActivity(Intent(this@SettingsActivity, InstalledAppsActivity::class.java))
            }
        }

        val saveAlarmBtn = Button(this).apply {
            text = "Save Alarm & Return to Clock"
            setOnClickListener {
                scheduleExactAlarm(timePicker.hour, timePicker.minute)
                prefs.edit().putInt("hour", timePicker.hour).putInt("minute", timePicker.minute).apply()
                finish()
            }
        }

        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 48, 48, 48)
            addView(timePicker)
            addView(pickFolderBtn)
            addView(openAppsBtn)
            addView(saveAlarmBtn)
        })
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == PICK_SD_FOLDER && resultCode == RESULT_OK) {
            data?.data?.let { treeUri ->
                contentResolver.takePersistableUriPermission(
                    treeUri, Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
                getSharedPreferences("nightwatch", MODE_PRIVATE)
                    .edit().putString("sd_folder_uri", treeUri.toString()).apply()
            }
        }
    }

    private fun scheduleExactAlarm(hour: Int, minute: Int) {
        val am = getSystemService(ALARM_SERVICE) as AlarmManager
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1)
        }
        val pi = PendingIntent.getBroadcast(
            this, 1, Intent(this, AlarmReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        am.setAlarmClock(AlarmManager.AlarmClockInfo(cal.timeInMillis, pi), pi)
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val alarmIntent = Intent(context, VideoAlarmActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        context.startActivity(alarmIntent)
    }
}

class VideoAlarmActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = getSharedPreferences("nightwatch", MODE_PRIVATE)
        val treeUri = prefs.getString("sd_folder_uri", null)?.let { Uri.parse(it) }
        val videoFiles = treeUri?.let {
            DocumentFile.fromTreeUri(this, it)?.listFiles()
                ?.filter { f -> f.isFile && (f.type?.startsWith("video/") == true) }
        }.orEmpty()

        val root = android.widget.FrameLayout(this)
        val videoView = VideoView(this).apply {
            if (videoFiles.isNotEmpty()) {
                setVideoURI(videoFiles.random().uri)
                setOnPreparedListener { mp -> mp.isLooping = true; start() }
            }
        }
        val controls = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = android.view.Gravity.BOTTOM or android.view.Gravity.CENTER_HORIZONTAL
            setPadding(32, 32, 32, 64)
            addView(Button(this@VideoAlarmActivity).apply {
                text = "Snooze 9 min"
                setOnClickListener {
                    val am = getSystemService(ALARM_SERVICE) as AlarmManager
                    val pi = PendingIntent.getBroadcast(
                        this@VideoAlarmActivity, 2,
                        Intent(this@VideoAlarmActivity, AlarmReceiver::class.java),
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    am.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        System.currentTimeMillis() + 9 * 60 * 1000L, pi
                    )
                    finish()
                }
            })
            addView(Button(this@VideoAlarmActivity).apply {
                text = "Stop"
                setOnClickListener { finish() }
            })
        }
        root.addView(videoView)
        root.addView(controls)
        setContentView(root)
    }
}

class InstalledAppsActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pm = packageManager
        val mainIntent = Intent(Intent.ACTION_MAIN, null).apply {
            addCategory(Intent.CATEGORY_LAUNCHER)
        }
        val apps = pm.queryIntentActivities(mainIntent, 0)
            .filter { it.activityInfo.packageName != packageName }
            .sortedBy { it.loadLabel(pm).toString().lowercase() }

        val listView = android.widget.ListView(this)
        val labels = apps.map { it.loadLabel(pm).toString() }
        listView.adapter = android.widget.ArrayAdapter(
            this, android.R.layout.simple_list_item_1, labels
        )
        listView.setOnItemClickListener { _, _, position, _ ->
            val pkg = apps[position].activityInfo.packageName
            pm.getLaunchIntentForPackage(pkg)?.let { startActivity(it) }
        }
        setContentView(listView)
    }
}`;

export const AndroidLauncherGuide: React.FC<{
  isFullscreen: boolean;
  fullscreenMessage: string | null;
  onRequestFullscreen: () => void;
}> = ({ isFullscreen, fullscreenMessage, onRequestFullscreen }) => {
  const [activeFile, setActiveFile] = useState<'manifest' | 'launcher' | 'alarm'>('manifest');
  const [copied, setCopied] = useState(false);

  const codeMap = {
    manifest: { filename: 'AndroidManifest.xml', content: ANDROID_MANIFEST_XML },
    launcher: { filename: 'LauncherClockActivity.kt', content: LAUNCHER_ACTIVITY_KT },
    alarm: { filename: 'SettingsAndAlarmActivity.kt', content: SETTINGS_AND_ALARM_KT },
  };

  const current = codeMap[activeFile];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(current.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadBundle = () => {
    const combined = [
      `/* ===== AndroidManifest.xml ===== */\n${ANDROID_MANIFEST_XML}`,
      `/* ===== LauncherClockActivity.kt ===== */\n${LAUNCHER_ACTIVITY_KT}`,
      `/* ===== SettingsAndAlarmActivity.kt ===== */\n${SETTINGS_AND_ALARM_KT}`,
    ].join('\n\n');
    const blob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nightwatch-android-launcher-source.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-zinc-100">
              Option 1: Use Instantly as Nightstand Kiosk (PWA)
            </h3>
            <p className="max-w-2xl text-sm leading-relaxed text-zinc-400">
              Install NightWatch on your old Android smartphone via Chrome, enable Screen Wake Lock in
              Display settings, and pin the app in Android Settings so pressing Home keeps the big clock on screen.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onRequestFullscreen}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-zinc-800 whitespace-nowrap"
            >
              <Smartphone className="h-4 w-4" />
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
            </button>
          </div>
        </div>

        {fullscreenMessage && (
          <p className="mt-3 text-xs leading-relaxed text-zinc-400">
            {fullscreenMessage}
          </p>
        )}

        <ol className="mt-5 grid gap-3 border-t border-zinc-800/80 pt-5 text-sm text-zinc-300 sm:grid-cols-3">
          <li className="space-y-1">
            <span className="text-xs font-medium text-amber-400">01. Install to Home Screen</span>
            <p className="text-xs leading-relaxed text-zinc-400">
              Open this page in Chrome on your old phone and tap Install App (or Chrome menu &rarr; Add to Home Screen).
            </p>
          </li>
          <li className="space-y-1">
            <span className="text-xs font-medium text-amber-400">02. Connect MicroSD Folder</span>
            <p className="text-xs leading-relaxed text-zinc-400">
              In the MicroSD Folder tab, pick your SD card video folder. Videos are cached locally for offline playback.
            </p>
          </li>
          <li className="space-y-1">
            <span className="text-xs font-medium text-amber-400">03. Pin App on Android</span>
            <p className="text-xs leading-relaxed text-zinc-400">
              Enable App Pinning in Android Security settings and pin NightWatch so the phone stays locked to the clock.
            </p>
          </li>
        </ol>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-zinc-100">
              Option 2: Native Android Custom Launcher (CATEGORY_HOME)
            </h3>
            <p className="text-sm text-zinc-400">
              To replace the Android system launcher completely and read directly from microSD via Storage Access Framework (`ACTION_OPEN_DOCUMENT_TREE`), compile these Kotlin files in Android Studio.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadBundle}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>Download Source</span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => setActiveFile('manifest')}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeFile === 'manifest'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              AndroidManifest.xml
            </button>
            <button
              type="button"
              onClick={() => setActiveFile('launcher')}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeFile === 'launcher'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              LauncherClockActivity.kt
            </button>
            <button
              type="button"
              onClick={() => setActiveFile('alarm')}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeFile === 'alarm'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              SettingsAndAlarmActivity.kt
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-amber-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy File'}</span>
          </button>
        </div>

        <pre className="mt-3 max-h-80 overflow-auto rounded-xl border border-zinc-800/80 bg-[#050506] p-4 text-xs leading-relaxed text-zinc-300 font-mono-tabular">
          <code>{current.content}</code>
        </pre>
      </section>
    </div>
  );
};
