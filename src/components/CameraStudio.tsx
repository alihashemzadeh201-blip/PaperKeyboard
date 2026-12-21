import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Crosshair,
  FlipHorizontal2,
  Lock,
  RotateCw,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyHomography,
  createPaperTransform,
  Point2D,
  smoothCorners,
} from '../cv/homography';
import { detectFiducialMarkers } from '../cv/markerDetector';
import {
  FINGERTIP_INDICES,
  getHandLandmarker,
  HAND_CONNECTIONS,
} from '../cv/handTracker';
import { DetectionMode, FingerMode, PressDetector } from '../cv/pressDetector';
import {
  getKeyDisplayLabel,
  hitTestKey,
  KEYBOARD_KEYS,
  KeyboardLang,
  KeyDef,
} from '../keyboard/layout';

export interface CameraSettings {
  detectionMode: DetectionMode;
  fingerMode: FingerMode;
  dwellMs: number;
  cooldownMs: number;
  tapSensitivity: number;
  mirrored: boolean;
  flipped180: boolean;
  showGridOverlay: boolean;
  soundEnabled: boolean;
}

interface CameraStudioProps {
  lang: KeyboardLang;
  shifted: boolean;
  caps: boolean;
  settings: CameraSettings;
  onSettingsChange: (patch: Partial<CameraSettings>) => void;
  onKeyPress: (key: KeyDef) => void;
  onHoverKeysChange: (ids: Set<string>) => void;
  onOpenPrintTab: () => void;
  cameraActiveRequest: number;
  onCameraActiveChange: (active: boolean) => void;
}

interface Ripple {
  x: number;
  y: number;
  born: number;
}

const DEFAULT_CORNERS: [Point2D, Point2D, Point2D, Point2D] = [
  { x: 0.16, y: 0.24 },
  { x: 0.84, y: 0.24 },
  { x: 0.90, y: 0.86 },
  { x: 0.10, y: 0.86 },
];

const CORNER_LABELS = ['بالا چپ', 'بالا راست', 'پایین راست', 'پایین چپ'];

export function CameraStudio({
  lang,
  shifted,
  caps,
  settings,
  onSettingsChange,
  onKeyPress,
  onHoverKeysChange,
  onOpenPrintTab,
  cameraActiveRequest,
  onCameraActiveChange,
}: CameraStudioProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoLocked, setAutoLocked] = useState(false);
  const [markerCount, setMarkerCount] = useState(0);
  const [handCount, setHandCount] = useState(0);
  const [cornersLocked, setCornersLocked] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [lastTriggerLabel, setLastTriggerLabel] = useState<string | null>(null);

  // Live mutable refs for the 60fps loop (avoid re-renders & stale closures)
  const cornersNormRef = useRef<[Point2D, Point2D, Point2D, Point2D]>(DEFAULT_CORNERS);
  const smoothedAutoRef = useRef<[Point2D, Point2D, Point2D, Point2D] | null>(null);
  const draggingCornerRef = useRef<number | null>(null);
  const detectorRef = useRef(new PressDetector());
  const ripplesRef = useRef<Ripple[]>([]);
  const lastDetectTimeRef = useRef(0);
  const lastHoverSigRef = useRef('');
  const lastVideoTimeRef = useRef(-1);
  const lastMarkerCountRef = useRef(0);
  const lastHandCountRef = useRef(0);
  const lastAutoLockedRef = useRef(false);
  const lastKeyHitFlashRef = useRef<{ keyId: string; time: number } | null>(null);

  const settingsRef = useRef(settings);
  const langRef = useRef(lang);
  const shiftedRef = useRef(shifted);
  const capsRef = useRef(caps);
  const cornersLockedRef = useRef(cornersLocked);
  const manualModeRef = useRef(manualMode);
  const onKeyPressRef = useRef(onKeyPress);
  const onHoverKeysChangeRef = useRef(onHoverKeysChange);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  useEffect(() => {
    shiftedRef.current = shifted;
  }, [shifted]);
  useEffect(() => {
    capsRef.current = caps;
  }, [caps]);
  useEffect(() => {
    cornersLockedRef.current = cornersLocked;
  }, [cornersLocked]);
  useEffect(() => {
    manualModeRef.current = manualMode;
  }, [manualMode]);
  useEffect(() => {
    onKeyPressRef.current = onKeyPress;
  }, [onKeyPress]);
  useEffect(() => {
    onHoverKeysChangeRef.current = onHoverKeysChange;
  }, [onHoverKeysChange]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    detectorRef.current.reset();
    onHoverKeysChangeRef.current(new Set());
    setCameraActive(false);
    setHandCount(0);
    setMarkerCount(0);
    setAutoLocked(false);
    onCameraActiveChange(false);
  }, [onCameraActiveChange]);

  const startCamera = useCallback(async () => {
    setErrorMessage(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMessage('مرورگر شما از دسترسی به دوربین پشتیبانی نمی‌کند.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      video.srcObject = stream;
      await video.play();
      setCameraActive(true);
      onCameraActiveChange(true);

      // Start loading MediaPipe HandLandmarker model right after camera starts
      setModelStatus('loading');
      try {
        await getHandLandmarker();
        setModelStatus('ready');
      } catch {
        setModelStatus('error');
        setErrorMessage(
          'مدل تشخیص دست بارگذاری نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.',
        );
      }
    } catch (err) {
      const e = err as DOMException;
      if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {
        setErrorMessage(
          'دسترسی به دوربین رد شد. لطفاً در تنظیمات مرورگر اجازه استفاده از دوربین را بدهید.',
        );
      } else if (e.name === 'NotFoundError') {
        setErrorMessage('دوربینی روی این دستگاه پیدا نشد.');
      } else {
        setErrorMessage('امکان راه‌اندازی دوربین وجود نداشت. اگر برنامه دیگری از دوربین استفاده می‌کند آن را ببندید.');
      }
      setCameraActive(false);
      onCameraActiveChange(false);
    }
  }, [onCameraActiveChange]);

  // Trigger start/stop from top-bar primary button
  const prevReqRef = useRef(cameraActiveRequest);
  useEffect(() => {
    if (cameraActiveRequest !== prevReqRef.current) {
      prevReqRef.current = cameraActiveRequest;
      if (cameraActive) {
        stopCamera();
      } else {
        void startCamera();
      }
    }
  }, [cameraActiveRequest, cameraActive, startCamera, stopCamera]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Main real-time computer vision loop
  useEffect(() => {
    if (!cameraActive) return;

    let handLandmarkerInstance: Awaited<ReturnType<typeof getHandLandmarker>> | null = null;
    let cancelled = false;

    void getHandLandmarker()
      .then((hl) => {
        if (!cancelled) handLandmarkerInstance = hl;
      })
      .catch(() => {});

    const detectCanvas = detectCanvasRef.current ?? document.createElement('canvas');
    detectCanvasRef.current = detectCanvas;
    detectCanvas.width = 320;
    detectCanvas.height = 180;
    const detectCtx = detectCanvas.getContext('2d', { willReadFrequently: true });

    const loop = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      const st = settingsRef.current;
      const now = performance.now();

      // 1. Draw transformed camera frame directly onto canvas
      ctx.save();
      if (st.flipped180) {
        ctx.translate(vw, vh);
        ctx.rotate(Math.PI);
      }
      if (st.mirrored) {
        ctx.translate(vw, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, vw, vh);
      ctx.restore();

      // 2. Auto-detect 4 fiducial markers every ~95ms unless locked or manually dragged
      if (!cornersLockedRef.current && !manualModeRef.current && detectCtx && now - lastDetectTimeRef.current > 95) {
        lastDetectTimeRef.current = now;
        const dh = Math.max(120, Math.round((vh / vw) * 320));
        if (detectCanvas.height !== dh) {
          detectCanvas.height = dh;
        }
        detectCtx.drawImage(canvas, 0, 0, 320, dh);
        const img = detectCtx.getImageData(0, 0, 320, dh);
        const result = detectFiducialMarkers(img, vw, vh);

        const nextMarkerCount = Math.min(4, result.markers.length);
        if (nextMarkerCount !== lastMarkerCountRef.current) {
          lastMarkerCountRef.current = nextMarkerCount;
          setMarkerCount(nextMarkerCount);
        }

        if (result.corners) {
          const smoothed = smoothCorners(smoothedAutoRef.current, result.corners, 0.28);
          smoothedAutoRef.current = smoothed;
          cornersNormRef.current = [
            { x: smoothed[0].x / vw, y: smoothed[0].y / vh },
            { x: smoothed[1].x / vw, y: smoothed[1].y / vh },
            { x: smoothed[2].x / vw, y: smoothed[2].y / vh },
            { x: smoothed[3].x / vw, y: smoothed[3].y / vh },
          ];
          if (!lastAutoLockedRef.current) {
            lastAutoLockedRef.current = true;
            setAutoLocked(true);
          }
        } else if (lastAutoLockedRef.current) {
          lastAutoLockedRef.current = false;
          setAutoLocked(false);
        }
      }

      // 3. Compute exact 3x3 perspective homography from current corners
      const cornerPx: [Point2D, Point2D, Point2D, Point2D] = [
        { x: cornersNormRef.current[0].x * vw, y: cornersNormRef.current[0].y * vh },
        { x: cornersNormRef.current[1].x * vw, y: cornersNormRef.current[1].y * vh },
        { x: cornersNormRef.current[2].x * vw, y: cornersNormRef.current[2].y * vh },
        { x: cornersNormRef.current[3].x * vw, y: cornersNormRef.current[3].y * vh },
      ];
      const transform = createPaperTransform(cornerPx);

      // 4. Detect hands via MediaPipe on the ALREADY-transformed canvas
      const fingerSamples: Array<{
        id: string;
        px: number;
        py: number;
        nx: number;
        ny: number;
        relZ: number;
        key: KeyDef | null;
      }> = [];
      const detectedHands: Array<Array<{ x: number; y: number; z: number }>> = [];

      if (handLandmarkerInstance && video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
        try {
          const handRes = handLandmarkerInstance.detectForVideo(canvas, now);
          const nextHandCount = handRes.landmarks.length;
          if (nextHandCount !== lastHandCountRef.current) {
            lastHandCountRef.current = nextHandCount;
            setHandCount(nextHandCount);
          }

          handRes.landmarks.forEach((lmList, hIdx) => {
            detectedHands.push(lmList);
            const activeTips = st.fingerMode === 'index' ? [8] : [...FINGERTIP_INDICES];

            for (const tipIdx of activeTips) {
              const tip = lmList[tipIdx];
              const pip = lmList[Math.max(0, tipIdx - 2)];
              const px = tip.x * vw;
              const py = tip.y * vh;
              const paperPt = transform ? applyHomography(transform.cameraToPaper, { x: px, y: py }) : { x: -1, y: -1 };
              const key = hitTestKey(paperPt.x, paperPt.y);

              fingerSamples.push({
                id: `h${hIdx}-${tipIdx}`,
                px,
                py,
                nx: paperPt.x,
                ny: paperPt.y,
                relZ: tip.z - pip.z,
                key,
              });
            }
          });
        } catch {
          // Ignore transient frame decode errors
        }
      }

      // 5. Update smart dwell + tap press detector
      const { events, visuals } = detectorRef.current.update(fingerSamples, now, {
        mode: st.detectionMode,
        dwellMs: st.dwellMs,
        cooldownMs: st.cooldownMs,
        tapSensitivity: st.tapSensitivity,
      });

      const hoveredIds = new Set<string>();
      for (const s of fingerSamples) {
        if (s.key) hoveredIds.add(s.key.id);
      }
      const hoverSig = [...hoveredIds].sort().join(',');
      if (hoverSig !== lastHoverSigRef.current) {
        lastHoverSigRef.current = hoverSig;
        onHoverKeysChangeRef.current(hoveredIds);
      }

      for (const ev of events) {
        onKeyPressRef.current(ev.key);
        lastKeyHitFlashRef.current = { keyId: ev.key.id, time: now };
        ripplesRef.current.push({ x: ev.px, y: ev.py, born: now });
        const lbl = getKeyDisplayLabel(ev.key, langRef.current, shiftedRef.current, capsRef.current);
        setLastTriggerLabel(lbl);
      }

      // 6. Draw projected paper boundary & translucent key grid
      if (transform) {
        // Outer marker quad
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cornerPx[0].x, cornerPx[0].y);
        ctx.lineTo(cornerPx[1].x, cornerPx[1].y);
        ctx.lineTo(cornerPx[2].x, cornerPx[2].y);
        ctx.lineTo(cornerPx[3].x, cornerPx[3].y);
        ctx.closePath();
        ctx.strokeStyle = cornersLockedRef.current
          ? '#047857'
          : lastAutoLockedRef.current
            ? '#1D4ED8'
            : '#D97706';
        ctx.lineWidth = Math.max(2, vw * 0.0024);
        ctx.setLineDash(cornersLockedRef.current || lastAutoLockedRef.current ? [] : [8, 6]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Projected key grid
        if (st.showGridOverlay) {
          for (const key of KEYBOARD_KEYS) {
            const p0 = applyHomography(transform.paperToCamera, { x: key.x, y: key.y });
            const p1 = applyHomography(transform.paperToCamera, { x: key.x + key.w, y: key.y });
            const p2 = applyHomography(transform.paperToCamera, { x: key.x + key.w, y: key.y + key.h });
            const p3 = applyHomography(transform.paperToCamera, { x: key.x, y: key.y + key.h });

            const isHovered = hoveredIds.has(key.id);
            const isFlash =
              lastKeyHitFlashRef.current &&
              lastKeyHitFlashRef.current.keyId === key.id &&
              now - lastKeyHitFlashRef.current.time < 220;

            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.closePath();

            if (isFlash) {
              ctx.fillStyle = 'rgba(29, 78, 216, 0.55)';
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 2.5;
            } else if (isHovered) {
              ctx.fillStyle = 'rgba(29, 78, 216, 0.28)';
              ctx.strokeStyle = '#1D4ED8';
              ctx.lineWidth = 2;
            } else {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
              ctx.lineWidth = 1;
            }
            ctx.fill();
            ctx.stroke();

            // Key glyph label on hovered or large keys
            if (isHovered || isFlash || key.kind === 'char' || key.kind === 'space') {
              const center = applyHomography(transform.paperToCamera, {
                x: key.x + key.w * 0.5,
                y: key.y + key.h * 0.5,
              });
              ctx.font = `600 ${Math.max(10, Math.round(vw * 0.011))}px Vazirmatn, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = isFlash || isHovered ? '#FFFFFF' : 'rgba(15, 23, 42, 0.72)';
              const txt =
                key.kind === 'space'
                  ? 'Space'
                  : getKeyDisplayLabel(key, langRef.current, shiftedRef.current, capsRef.current);
              ctx.fillText(txt, center.x, center.y);
            }
          }
        }
        ctx.restore();
      }

      // 7. Draw corner drag handles
      if (!cornersLockedRef.current) {
        cornerPx.forEach((pt, idx) => {
          const r = Math.max(9, vw * 0.011);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fillStyle = draggingCornerRef.current === idx ? '#1D4ED8' : 'rgba(255,255,255,0.92)';
          ctx.strokeStyle = '#1D4ED8';
          ctx.lineWidth = 3;
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = draggingCornerRef.current === idx ? '#FFFFFF' : '#1D4ED8';
          ctx.font = `700 ${Math.max(10, Math.round(r * 0.9))}px JetBrains Mono, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), pt.x, pt.y);
          ctx.restore();
        });
      }

      // 8. Draw minimal hand skeleton overlay
      if (detectedHands.length > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = Math.max(1.5, vw * 0.0016);
        for (const lm of detectedHands) {
          for (const [a, b] of HAND_CONNECTIONS) {
            ctx.beginPath();
            ctx.moveTo(lm[a].x * vw, lm[a].y * vh);
            ctx.lineTo(lm[b].x * vw, lm[b].y * vh);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 9. Draw fingertip cursors & circular dwell progress rings
      for (const v of visuals) {
        const radius = Math.max(12, vw * 0.014);
        ctx.save();
        // Background track ring
        ctx.beginPath();
        ctx.arc(v.px, v.py, radius, 0, Math.PI * 2);
        ctx.strokeStyle = v.keyId ? 'rgba(255,255,255,0.85)' : 'rgba(148,163,184,0.75)';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Progress arc
        if (v.progress > 0.02) {
          ctx.beginPath();
          ctx.arc(
            v.px,
            v.py,
            radius,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * Math.min(1, v.progress),
          );
          ctx.strokeStyle = '#1D4ED8';
          ctx.lineWidth = 4.5;
          ctx.stroke();
        }

        // Core dot
        ctx.beginPath();
        ctx.arc(v.px, v.py, v.keyId ? 5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = v.justPressed ? '#047857' : v.keyId ? '#1D4ED8' : '#FFFFFF';
        ctx.fill();
        ctx.restore();
      }

      // 10. Draw key press ripple feedback
      ripplesRef.current = ripplesRef.current.filter((rp) => now - rp.born < 420);
      for (const rp of ripplesRef.current) {
        const t = (now - rp.born) / 420;
        const r = 10 + t * vw * 0.036;
        ctx.save();
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(29, 78, 216, ${(1 - t) * 0.9})`;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraActive]);

  // Pointer drag handlers for manual 4-corner alignment
  const getCanvasNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point2D | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (cornersLocked || !cameraActive) return;
    const pt = getCanvasNormPoint(e);
    if (!pt) return;

    let closestIdx = -1;
    let closestDist = 0.065; // generous touch target
    cornersNormRef.current.forEach((c, idx) => {
      const d = Math.hypot(c.x - pt.x, c.y - pt.y);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = idx;
      }
    });

    if (closestIdx >= 0) {
      draggingCornerRef.current = closestIdx;
      setManualMode(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const idx = draggingCornerRef.current;
    if (idx === null) return;
    const pt = getCanvasNormPoint(e);
    if (!pt) return;
    const next: [Point2D, Point2D, Point2D, Point2D] = [...cornersNormRef.current] as [
      Point2D,
      Point2D,
      Point2D,
      Point2D,
    ];
    next[idx] = pt;
    cornersNormRef.current = next;
  };

  const handlePointerUp = () => {
    draggingCornerRef.current = null;
  };

  const handleResetAuto = () => {
    setManualMode(false);
    setCornersLocked(false);
    smoothedAutoRef.current = null;
    cornersNormRef.current = DEFAULT_CORNERS;
  };

  const paperStatusText = !cameraActive
    ? 'دوربین خاموش است'
    : cornersLocked
      ? 'چهارگوش کاغذ قفل شد'
      : manualMode
        ? 'تنظیم دستی فعال (برای تثبیت قفل کنید)'
        : autoLocked
          ? 'برگه کاغذ شناسایی شد (۴/۴ نشانگر)'
          : markerCount > 0
            ? `در حال یافتن برگه (${markerCount}/۴ نشانگر)`
            : 'نشانگرهای گوشه دیده نمی‌شوند — گوشه‌ها را با دست تنظیم کنید';

  return (
    <div className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
      {/* Compact Camera Status & Action Bar */}
      <div className="px-4 py-3 border-b border-[#E2E6EC] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span
            className={`font-medium ${
              cornersLocked || autoLocked
                ? 'text-[#047857]'
                : cameraActive
                  ? 'text-[#B45309]'
                  : 'text-[#4E5A6B]'
            }`}
          >
            {paperStatusText}
          </span>
          {cameraActive && (
            <>
              <span aria-hidden="true" className="text-[#CBD5E1]">
                ·
              </span>
              <span className="text-[#4E5A6B] tabular-nums">
                {modelStatus === 'loading'
                  ? 'در حال بارگذاری تشخیص دست…'
                  : handCount > 0
                    ? `${handCount} دست فعال`
                    : 'دستی در تصویر نیست'}
              </span>
            </>
          )}
          {lastTriggerLabel && (
            <>
              <span aria-hidden="true" className="text-[#CBD5E1]">
                ·
              </span>
              <span className="text-[#1D4ED8] font-medium">
                آخرین کلید: {lastTriggerLabel}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCornersLocked((v) => !v)}
            disabled={!cameraActive}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors disabled:opacity-45 whitespace-nowrap shrink-0 ${
              cornersLocked
                ? 'bg-[#ECFDF5] border-[#047857]/30 text-[#047857]'
                : 'bg-white border-[#E2E6EC] text-[#111827] hover:bg-[#F5F6F8]'
            }`}
          >
            {cornersLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            {cornersLocked ? 'گوشه‌ها قفل است' : 'قفل گوشه‌ها'}
          </button>

          <button
            type="button"
            onClick={handleResetAuto}
            disabled={!cameraActive}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white text-[#111827] hover:bg-[#F5F6F8] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            <Crosshair className="w-3.5 h-3.5" />
            تشخیص خودکار
          </button>

          <button
            type="button"
            onClick={() => onSettingsChange({ mirrored: !settings.mirrored })}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              settings.mirrored
                ? 'bg-[#EFF6FF] border-[#1D4ED8]/30 text-[#1D4ED8]'
                : 'bg-white border-[#E2E6EC] text-[#4E5A6B] hover:text-[#111827]'
            }`}
            title="قرینه افقی تصویر وبکم"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            آینه
          </button>

          <button
            type="button"
            onClick={() => onSettingsChange({ flipped180: !settings.flipped180 })}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              settings.flipped180
                ? 'bg-[#EFF6FF] border-[#1D4ED8]/30 text-[#1D4ED8]'
                : 'bg-white border-[#E2E6EC] text-[#4E5A6B] hover:text-[#111827]'
            }`}
            title="چرخش ۱۸۰ درجه تصویر"
          >
            <RotateCw className="w-3.5 h-3.5" />
            ۱۸۰°
          </button>

          <button
            type="button"
            onClick={() => onSettingsChange({ soundEnabled: !settings.soundEnabled })}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E2E6EC] bg-white text-[#4E5A6B] hover:text-[#111827] hover:bg-[#F5F6F8] transition-colors shrink-0"
            title={settings.soundEnabled ? 'قطع صدای کلیک' : 'روشن کردن صدای کلیک'}
            aria-label={settings.soundEnabled ? 'قطع صدای کلیک' : 'روشن کردن صدای کلیک'}
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Camera Canvas Viewport */}
      <div className="relative w-full aspect-[16/9] bg-[#0F172A] overflow-hidden">
        <video ref={videoRef} playsInline muted className="hidden" />
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-full object-contain touch-none ${
            cameraActive ? 'block cursor-crosshair' : 'hidden'
          }`}
        />

        {!cameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-[#F8FAFC]">
            <div className="w-12 h-12 rounded-xl border border-[#E2E6EC] bg-white flex items-center justify-center mb-4">
              <Camera className="w-5 h-5 text-[#1D4ED8]" />
            </div>
            <h2 className="text-base font-semibold text-[#111827] mb-1.5">
              دوربین هنوز روشن نیست
            </h2>
            <p className="text-sm text-[#4E5A6B] max-w-md mb-5 leading-relaxed">
              برگه A4 کیبورد را چاپ کنید، جلوی وبکم قرار دهید و دوربین را روشن کنید. اگر نشانگرها دیده نشوند می‌توانید چهار گوشه (۱ تا ۴) را با ماوس روی کاغذ بکشید.
            </p>
            {errorMessage && (
              <div className="mb-4 max-w-md rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
                {errorMessage}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4" />
                روشن کردن دوربین
              </button>
              <button
                type="button"
                onClick={onOpenPrintTab}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-[#E2E6EC] bg-white text-[#111827] hover:bg-[#F5F6F8] transition-colors whitespace-nowrap shrink-0"
              >
                مشاهده و چاپ برگه A4
              </button>
            </div>
          </div>
        )}

        {cameraActive && errorMessage && (
          <div className="absolute bottom-3 inset-x-3 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2]/95 px-3.5 py-2 text-xs text-[#991B1B] text-center">
            {errorMessage}
          </div>
        )}

        {cameraActive && !cornersLocked && (
          <div className="absolute bottom-3 right-3 bg-[#0F172A]/75 text-white text-[11px] px-3 py-1.5 rounded-md pointer-events-none">
            نقاط شماره ۱ تا ۴: {CORNER_LABELS.join('، ')} — در صورت نیاز با کشیدن تنظیم و سپس قفل کنید
          </div>
        )}

        {cameraActive && (
          <button
            type="button"
            onClick={stopCamera}
            className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F172A]/80 text-white hover:bg-[#0F172A] transition-colors whitespace-nowrap shrink-0"
          >
            <CameraOff className="w-3.5 h-3.5" />
            توقف
          </button>
        )}
      </div>

      {/* Inline Calibration Strip */}
      <div className="px-4 py-3.5 border-t border-[#E2E6EC] bg-[#FAFBFC] flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[#4E5A6B] font-medium whitespace-nowrap">روش تشخیص فشار:</span>
          <div className="flex items-center gap-0.5 p-0.5 bg-[#E9EDF2] rounded-md">
            {(
              [
                { id: 'hybrid', label: 'ترکیبی' },
                { id: 'dwell', label: 'مکث روی کلید' },
                { id: 'tap', label: 'ضربه سریع' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSettingsChange({ detectionMode: m.id })}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  settings.detectionMode === m.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4E5A6B] hover:text-[#111827]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[#4E5A6B] font-medium whitespace-nowrap">انگشت فعال:</span>
          <div className="flex items-center gap-0.5 p-0.5 bg-[#E9EDF2] rounded-md">
            {(
              [
                { id: 'index', label: 'اشاره (دقیق‌تر)' },
                { id: 'all', label: 'همه انگشتان' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onSettingsChange({ fingerMode: f.id })}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  settings.fingerMode === f.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4E5A6B] hover:text-[#111827]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 whitespace-nowrap">
          <span className="text-[#4E5A6B] font-medium">زمان مکث:</span>
          <input
            type="range"
            min={180}
            max={750}
            step={10}
            value={settings.dwellMs}
            onChange={(e) => onSettingsChange({ dwellMs: Number(e.target.value) })}
            className="w-24 accent-[#1D4ED8]"
          />
          <span className="font-mono tabular-nums text-[#111827] w-12">
            {settings.dwellMs}ms
          </span>
        </label>

        <label className="flex items-center gap-2 whitespace-nowrap">
          <span className="text-[#4E5A6B] font-medium">حساسیت ضربه:</span>
          <input
            type="range"
            min={30}
            max={100}
            step={5}
            value={Math.round(settings.tapSensitivity * 100)}
            onChange={(e) =>
              onSettingsChange({ tapSensitivity: Number(e.target.value) / 100 })
            }
            className="w-20 accent-[#1D4ED8]"
          />
          <span className="font-mono tabular-nums text-[#111827] w-9">
            {Math.round(settings.tapSensitivity * 100)}%
          </span>
        </label>

        <label className="inline-flex items-center gap-1.5 text-[#4E5A6B] cursor-pointer whitespace-nowrap mr-auto">
          <input
            type="checkbox"
            checked={settings.showGridOverlay}
            onChange={(e) => onSettingsChange({ showGridOverlay: e.target.checked })}
            className="accent-[#1D4ED8]"
          />
          نمایش شبکه کلیدها روی تصویر
        </label>
      </div>
    </div>
  );
}
