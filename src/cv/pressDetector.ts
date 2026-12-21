import { KeyDef } from '../keyboard/layout';

export type DetectionMode = 'hybrid' | 'dwell' | 'tap';
export type FingerMode = 'index' | 'all';

export interface FingerSample {
  /** Stable ID e.g. "h0-8" (hand index + landmark index) */
  id: string;
  /** Fingertip position in camera canvas pixels */
  px: number;
  py: number;
  /** Mapped position in normalized paper quad space [0..1] */
  nx: number;
  ny: number;
  /** Relative depth proxy from MediaPipe (tip.z - pip.z) */
  relZ: number;
  /** Current hovered key (if inside keyboard area) */
  key: KeyDef | null;
}

export interface FingerVisualState {
  id: string;
  px: number;
  py: number;
  keyId: string | null;
  progress: number; // 0..1 dwell progress
  justPressed: boolean;
}

export interface PressEvent {
  key: KeyDef;
  fingerId: string;
  reason: 'dwell' | 'tap';
  px: number;
  py: number;
}

interface TrackedFinger {
  keyId: string | null;
  enterTime: number;
  lastKeyPressTime: number;
  lastPx: number;
  lastPy: number;
  lastZ: number;
  lastTime: number;
  /** Peak downward velocity seen recently (for tap-and-stop detection) */
  peakDipSpeed: number;
  peakDipTime: number;
  dwellFired: boolean;
  /** Smoothed position */
  sx: number;
  sy: number;
}

export class PressDetector {
  private tracks = new Map<string, TrackedFinger>();
  private keyCooldowns = new Map<string, number>();

  reset(): void {
    this.tracks.clear();
    this.keyCooldowns.clear();
  }

  update(
    samples: FingerSample[],
    now: number,
    options: {
      mode: DetectionMode;
      dwellMs: number;
      cooldownMs: number;
      tapSensitivity: number; // 0.3 (strict) .. 1.0 (sensitive)
    },
  ): { events: PressEvent[]; visuals: FingerVisualState[] } {
    const events: PressEvent[] = [];
    const visuals: FingerVisualState[] = [];
    const activeIds = new Set<string>();

    for (const s of samples) {
      activeIds.add(s.id);
      const prev = this.tracks.get(s.id);
      const keyId = s.key?.id ?? null;

      if (!prev) {
        this.tracks.set(s.id, {
          keyId,
          enterTime: now,
          lastKeyPressTime: 0,
          lastPx: s.px,
          lastPy: s.py,
          lastZ: s.relZ,
          lastTime: now,
          peakDipSpeed: 0,
          peakDipTime: 0,
          dwellFired: false,
          sx: s.nx,
          sy: s.ny,
        });
        visuals.push({ id: s.id, px: s.px, py: s.py, keyId, progress: 0, justPressed: false });
        continue;
      }

      const dt = Math.max(8, now - prev.lastTime);
      const dtSec = dt / 1000;

      // Velocity in camera pixels/sec and relative Z-dip speed
      const vy = (s.py - prev.lastPy) / dtSec;
      const vx = (s.px - prev.lastPx) / dtSec;
      const planarSpeed = Math.hypot(vx, vy);
      const dzSpeed = (prev.lastZ - s.relZ) / dtSec; // positive when finger moves closer/down onto paper toward camera perspective or dips

      // Smooth normalized position slightly to prevent micro-jitter between adjacent keys
      prev.sx = prev.sx + (s.nx - prev.sx) * 0.45;
      prev.sy = prev.sy + (s.ny - prev.sy) * 0.45;

      // Reset dwell timer whenever finger changes keys
      if (keyId !== prev.keyId) {
        prev.keyId = keyId;
        prev.enterTime = now;
        prev.dwellFired = false;
        prev.peakDipSpeed = 0;
      }

      let progress = 0;
      let justPressed = false;
      const globalKeyCooldown = this.keyCooldowns.get(keyId ?? '') ?? 0;
      const canFire =
        s.key !== null &&
        now - prev.lastKeyPressTime >= options.cooldownMs &&
        now - globalKeyCooldown >= options.cooldownMs * 0.7;

      // --- 1. TAP DETECTION (downward dip / quick decelerating poke) ---
      const tapScore = Math.max(dzSpeed * 6.5, vy * 0.0085);
      const dipThreshold = 1.65 - options.tapSensitivity * 0.9; // 0.75 (sensitive) .. 1.38 (strict)
      if (tapScore > prev.peakDipSpeed) {
        prev.peakDipSpeed = tapScore;
        prev.peakDipTime = now;
      } else if (now - prev.peakDipTime > 260) {
        prev.peakDipSpeed *= 0.85;
      }

      const inKeyTime = now - prev.enterTime;
      const isTapMode = options.mode === 'tap' || options.mode === 'hybrid';
      const tapSettled =
        isTapMode &&
        prev.peakDipSpeed > dipThreshold &&
        now - prev.peakDipTime >= 25 &&
        now - prev.peakDipTime <= 240 &&
        planarSpeed < 190 &&
        inKeyTime >= 75 &&
        !prev.dwellFired;

      if (canFire && tapSettled && s.key) {
        events.push({ key: s.key, fingerId: s.id, reason: 'tap', px: s.px, py: s.py });
        prev.lastKeyPressTime = now;
        prev.dwellFired = true;
        prev.peakDipSpeed = 0;
        this.keyCooldowns.set(s.key.id, now);
        justPressed = true;
        progress = 1;
      } else if (s.key && (options.mode === 'dwell' || options.mode === 'hybrid')) {
        // --- 2. DWELL / HOLD DETECTION ---
        if (!prev.dwellFired && planarSpeed < 240) {
          progress = Math.min(1, inKeyTime / options.dwellMs);
          if (canFire && inKeyTime >= options.dwellMs) {
            events.push({ key: s.key, fingerId: s.id, reason: 'dwell', px: s.px, py: s.py });
            prev.lastKeyPressTime = now;
            prev.dwellFired = true;
            this.keyCooldowns.set(s.key.id, now);
            justPressed = true;
            progress = 1;
          }
        } else if (prev.dwellFired && now - prev.lastKeyPressTime > options.cooldownMs * 1.65) {
          // Allow intentional hold-repeat after lifting pause
          prev.dwellFired = false;
          prev.enterTime = now;
        }
      }

      prev.lastPx = s.px;
      prev.lastPy = s.py;
      prev.lastZ = s.relZ;
      prev.lastTime = now;

      visuals.push({
        id: s.id,
        px: s.px,
        py: s.py,
        keyId,
        progress,
        justPressed,
      });
    }

    // Prune stale fingers that left the frame
    for (const id of this.tracks.keys()) {
      if (!activeIds.has(id)) {
        this.tracks.delete(id);
      }
    }

    return { events, visuals };
  }
}
