import React, { useEffect, useRef, useState } from 'react';
import { AlarmClockOff, Clock, Volume2 } from 'lucide-react';
import type { RingingState, VideoFitMode } from '../types/alarm';
import { formatTimeDisplay } from '../utils/alarmEngine';
import { startBackupAlarmTone, stopBackupAlarmTone } from '../utils/alarmAudio';

interface VideoAlarmOverlayProps {
  ringing: RingingState;
  now: Date;
  use24Hour: boolean;
  videoFitMode: VideoFitMode;
  onSnooze: () => void;
  onStop: () => void;
}

export const VideoAlarmOverlay: React.FC<VideoAlarmOverlayProps> = ({
  ringing,
  now,
  use24Hour,
  videoFitMode,
  onSnooze,
  onStop,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);

  const rawTime24 = `${now.getHours().toString().padStart(2, '0')}:${now
    .getMinutes()
    .toString()
    .padStart(2, '0')}`;
  const { main, meridiem } = formatTimeDisplay(rawTime24, use24Hour);

  // Vibration pattern on Android devices
  useEffect(() => {
    if (!('vibrate' in navigator)) return;
    const pulse = () => {
      try {
        navigator.vibrate([450, 250, 450, 800]);
      } catch {
        // Ignore if blocked
      }
    };
    pulse();
    const id = window.setInterval(pulse, 2400);
    return () => {
      window.clearInterval(id);
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    };
  }, []);

  // Video playback + gradual volume + backup chime fallback
  useEffect(() => {
    const video = videoRef.current;
    let fadeTimer: number | null = null;

    if (!ringing.videoUrl || !video) {
      startBackupAlarmTone(ringing.alarm.gradualVolume);
      return () => {
        stopBackupAlarmTone();
      };
    }

    video.muted = false;
    video.volume = ringing.alarm.gradualVolume ? 0.08 : 1.0;

    const tryPlay = async () => {
      try {
        await video.play();
        setNeedsAudioTap(false);
        if (ringing.alarm.gradualVolume) {
          let vol = 0.08;
          fadeTimer = window.setInterval(() => {
            vol = Math.min(1, vol + 0.08);
            if (video) video.volume = vol;
            if (vol >= 1 && fadeTimer !== null) {
              window.clearInterval(fadeTimer);
              fadeTimer = null;
            }
          }, 900);
        }
        if (ringing.alarm.backupTone) {
          // Wait briefly to see if video actually has audio; keep chime subtle if desired only when no video url, or play soft tone
        }
      } catch {
        // Autoplay with sound was blocked; play muted visually and trigger backup tone / unmute tap
        video.muted = true;
        setNeedsAudioTap(true);
        video.play().catch(() => {});
        startBackupAlarmTone(ringing.alarm.gradualVolume);
      }
    };

    tryPlay();

    return () => {
      if (fadeTimer !== null) window.clearInterval(fadeTimer);
      stopBackupAlarmTone();
    };
  }, [ringing.videoUrl, ringing.alarm.gradualVolume, ringing.alarm.backupTone]);

  // Fallback animated sunrise canvas when no microSD video is loaded
  useEffect(() => {
    if (ringing.videoUrl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (t: number) => {
      const elapsed = (t - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * (0.62 - Math.sin(elapsed * 0.35) * 0.08);
      const radius = Math.max(w, h) * 0.72;

      const grad = ctx.createRadialGradient(cx, cy, radius * 0.04, cx, cy, radius);
      grad.addColorStop(0, 'rgba(251, 191, 36, 0.92)');
      grad.addColorStop(0.28, 'rgba(217, 119, 6, 0.65)');
      grad.addColorStop(0.65, 'rgba(120, 53, 15, 0.38)');
      grad.addColorStop(1, 'rgba(5, 5, 6, 1)');

      ctx.fillStyle = '#050506';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [ringing.videoUrl]);

  const handleUnmuteTap = () => {
    const video = videoRef.current;
    if (video) {
      video.muted = false;
      video.volume = 1;
      video.play().catch(() => {});
    }
    stopBackupAlarmTone();
    setNeedsAudioTap(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Alarm ringing"
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-black"
    >
      {/* Full-Screen Video or Fallback Sunrise Canvas */}
      {ringing.videoUrl ? (
        <video
          ref={videoRef}
          src={ringing.videoUrl}
          loop
          playsInline
          autoPlay
          className={`absolute inset-0 h-full w-full bg-black ${
            videoFitMode === 'cover' ? 'object-cover' : 'object-contain'
          }`}
        />
      ) : (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
        />
      )}

      {/* Subtle contrast scrim so video stays vivid while keeping text legible */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-black/20"
      />

      {/* Top Time & Alarm Info (translucent over video) */}
      <div className="relative z-10 flex flex-col items-center px-6 pt-[max(2.5rem,env(safe-area-inset-top))] text-center opacity-85 sm:pt-[max(3.5rem,env(safe-area-inset-top))]">
        <div className="flex items-baseline gap-2">
          <span className="font-clock text-[clamp(4rem,14vw,7.5rem)] font-bold leading-none tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
            {main}
          </span>
          {meridiem && (
            <span className="font-clock text-2xl font-semibold text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] sm:text-3xl">
              {meridiem}
            </span>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-sm font-medium text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)] sm:text-base">
          <span>{ringing.alarm.label || 'Alarm'}</span>
          {ringing.video && (
            <>
              <span aria-hidden="true">·</span>
              <span className="max-w-[240px] truncate text-white/80">{ringing.video.name}</span>
            </>
          )}
          {ringing.isTest && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">Test Preview</span>
            </>
          )}
        </div>

        {needsAudioTap && (
          <button
            type="button"
            onClick={handleUnmuteTap}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400/55 bg-black/15 px-4 py-2 text-sm font-medium text-amber-200 backdrop-blur-[2px] hover:bg-black/30"
          >
            <Volume2 className="h-4 w-4" />
            <span>Tap to Unmute Video Audio</span>
          </button>
        )}
      </div>

      {/* Bottom Natural Thumb-Zone Controls (85% transparent fill over video) */}
      <div className="relative z-10 mx-auto w-full max-w-2xl px-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:pb-[max(3rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
          <button
            type="button"
            onClick={onSnooze}
            className="inline-flex min-h-[64px] items-center justify-center gap-2.5 rounded-2xl border border-white/35 bg-black/15 px-6 py-4 text-lg font-semibold text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] backdrop-blur-[2px] transition-transform hover:bg-black/30 active:scale-[0.98]"
          >
            <Clock className="h-5 w-5 text-amber-300" />
            <span>Snooze · {ringing.alarm.snoozeMinutes} min</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            className="inline-flex min-h-[64px] items-center justify-center gap-2.5 rounded-2xl border border-amber-400/60 bg-amber-500/15 px-6 py-4 text-lg font-bold text-amber-200 drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] backdrop-blur-[2px] transition-transform hover:bg-amber-500/30 active:scale-[0.98]"
          >
            <AlarmClockOff className="h-5 w-5" />
            <span>Stop Alarm</span>
          </button>
        </div>
      </div>
    </div>
  );
};
