import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AlarmItem, ClockSettings } from '../types/alarm';
import {
  formatTimeDisplay,
  getNextAlarmSummary,
  resolveClockColorHex,
} from '../utils/alarmEngine';

interface ClockLauncherScreenProps {
  now: Date;
  alarms: AlarmItem[];
  settings: ClockSettings;
  snoozedUntil: number | null;
  onOpenSettings: () => void;
}

export const ClockLauncherScreen: React.FC<ClockLauncherScreenProps> = ({
  now,
  alarms,
  settings,
  snoozedUntil,
  onOpenSettings,
}) => {
  const [hintVisible, setHintVisible] = useState(true);
  const [pixelShift, setPixelShift] = useState({ x: 0, y: 0 });
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [fittedFontPx, setFittedFontPx] = useState(200);

  const measureRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setHintVisible(false), 5500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const updateViewport = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  // OLED burn-in protection: subtle pixel drift every minute
  useEffect(() => {
    if (!settings.burnInProtection) {
      setPixelShift({ x: 0, y: 0 });
      return;
    }
    const minuteIndex = now.getMinutes();
    const x = ((minuteIndex % 5) - 2) * 3;
    const y = (((minuteIndex * 3) % 5) - 2) * 2;
    setPixelShift({ x, y });
  }, [now.getMinutes(), settings.burnInProtection]);

  const hours24 = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  const rawTime24 = `${hours24.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  const { main, meridiem } = formatTimeDisplay(rawTime24, settings.use24Hour);
  const secondsStr = seconds.toString().padStart(2, '0');

  const isPortrait = viewport.h > viewport.w * 1.05;
  const useStackedLayout = settings.portraitStacked && isPortrait;

  const dateText = useMemo(() => {
    return now.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  }, [now.toDateString()]);

  const nextAlarm = useMemo(
    () => getNextAlarmSummary(alarms, now, snoozedUntil),
    [alarms, now.getMinutes(), snoozedUntil]
  );

  // Measure clock at 100px base font-size and scale to occupy ~85% of the screen
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;

    const baseWidth = el.scrollWidth;
    const baseHeight = el.scrollHeight;
    if (baseWidth <= 0 || baseHeight <= 0) return;

    const targetW = viewport.w * 0.85;
    // Reserve small room for optional date/alarm footer line
    const targetH = viewport.h * (settings.showDateAndNextAlarm ? 0.78 : 0.85);

    const scaleW = targetW / baseWidth;
    const scaleH = targetH / baseHeight;
    const optimalScale = Math.min(scaleW, scaleH);

    setFittedFontPx(Math.max(48, Math.floor(100 * optimalScale)));
  }, [
    viewport.w,
    viewport.h,
    useStackedLayout,
    settings.use24Hour,
    settings.showSeconds,
    settings.showDateAndNextAlarm,
    main.length,
  ]);

  // Night hours auto-dimmer (23:00 - 06:00)
  const isNightHour = hours24 >= 23 || hours24 < 6;
  const effectiveBrightness =
    settings.dimInNightHours && isNightHour
      ? Math.min(settings.brightness, 38)
      : settings.brightness;
  const clockOpacity = Math.max(0.15, Math.min(1, effectiveBrightness / 100));

  const primaryHex = resolveClockColorHex(settings);

  const nextAlarmLabel = useMemo(() => {
    if (snoozedUntil && snoozedUntil > now.getTime()) {
      const snoozeDate = new Date(snoozedUntil);
      const s24 = `${snoozeDate.getHours().toString().padStart(2, '0')}:${snoozeDate
        .getMinutes()
        .toString()
        .padStart(2, '0')}`;
      const fmt = formatTimeDisplay(s24, settings.use24Hour);
      return `Snoozed until ${fmt.main}${fmt.meridiem ? ` ${fmt.meridiem}` : ''}`;
    }
    if (!nextAlarm?.alarm) return null;
    const fmt = formatTimeDisplay(nextAlarm.alarm.time, settings.use24Hour);
    return `Alarm ${fmt.main}${fmt.meridiem ? ` ${fmt.meridiem}` : ''} (${nextAlarm.countdownText})`;
  }, [nextAlarm, snoozedUntil, now, settings.use24Hour]);

  const renderClockDigits = (fontSizePx: number, isMeasurePass = false) => {
    const sampleMain = isMeasurePass
      ? settings.use24Hour
        ? '88:88'
        : '12:88'
      : main;
    const [mHour, mMin] = sampleMain.split(':');

    if (useStackedLayout) {
      return (
        <div className="inline-flex flex-col items-center justify-center leading-none">
          <span
            className="font-clock font-bold tracking-[-0.03em] leading-[0.82]"
            style={{ fontSize: `${fontSizePx}px`, color: primaryHex }}
          >
            {mHour.padStart(2, '0')}
          </span>
          <span
            className="font-clock font-bold tracking-[-0.03em] leading-[0.82]"
            style={{ fontSize: `${fontSizePx}px`, color: primaryHex }}
          >
            {mMin}
          </span>
          {(settings.showSeconds || meridiem) && (
            <div
              className="mt-2 flex items-baseline justify-center gap-3 opacity-70"
              style={{ color: primaryHex }}
            >
              {settings.showSeconds && (
                <span
                  className="font-clock font-medium leading-none"
                  style={{ fontSize: `${Math.round(fontSizePx * 0.24)}px` }}
                >
                  {isMeasurePass ? '88' : secondsStr}
                </span>
              )}
              {meridiem && (
                <span
                  className="font-clock font-semibold tracking-wider leading-none"
                  style={{ fontSize: `${Math.round(fontSizePx * 0.2)}px` }}
                >
                  {meridiem}
                </span>
              )}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="inline-flex items-baseline justify-center gap-2 sm:gap-4 whitespace-nowrap">
        <time
          dateTime={rawTime24}
          className="font-clock font-bold tracking-[-0.035em] leading-[0.82]"
          style={{ fontSize: `${fontSizePx}px`, color: primaryHex }}
        >
          {sampleMain}
        </time>

        {(settings.showSeconds || meridiem) && (
          <div
            className="flex flex-col items-start justify-end opacity-70"
            style={{ color: primaryHex, paddingBottom: `${Math.round(fontSizePx * 0.05)}px` }}
          >
            {meridiem && (
              <span
                className="font-clock font-semibold tracking-wide leading-none"
                style={{ fontSize: `${Math.round(fontSizePx * 0.22)}px` }}
              >
                {meridiem}
              </span>
            )}
            {settings.showSeconds && (
              <span
                className="font-clock font-medium tracking-tight leading-none mt-1"
                style={{ fontSize: `${Math.round(fontSizePx * 0.28)}px` }}
              >
                {isMeasurePass ? '88' : secondsStr}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <main
      role="button"
      tabIndex={0}
      aria-label="NightWatch clock home screen. Touch anywhere to open alarm clock settings."
      onClick={onOpenSettings}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenSettings();
        }
      }}
      className="fixed inset-0 flex h-dvh w-screen cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#030304] select-none focus:outline-none"
    >
      {/* Hidden off-screen 100px reference for exact 85% viewport fitting */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] -top-[9999px] opacity-0"
      >
        {renderClockDigits(100, true)}
      </div>

      {/* Visible 85% screen clock */}
      <div
        className="flex max-h-[94dvh] max-w-[94vw] flex-col items-center justify-center text-center transition-transform duration-1000 ease-out"
        style={{
          opacity: clockOpacity,
          transform: `translate3d(${pixelShift.x}px, ${pixelShift.y}px, 0)`,
        }}
      >
        {renderClockDigits(fittedFontPx, false)}

        {settings.showDateAndNextAlarm && (
          <div
            className="mt-3 sm:mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 text-sm sm:text-lg font-medium tracking-wide opacity-65"
            style={{ color: primaryHex }}
          >
            <span>{dateText}</span>
            {nextAlarmLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{nextAlarmLabel}</span>
              </>
            )}
          </div>
        )}
      </div>

      <p
        className={`pointer-events-none fixed bottom-4 left-0 right-0 text-center text-xs tracking-wide text-zinc-500 transition-opacity duration-700 ${
          hintVisible ? 'opacity-80' : 'opacity-0'
        }`}
      >
        Touch anywhere to open alarm settings
      </p>
    </main>
  );
};
