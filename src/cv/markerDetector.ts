import { orderQuadCorners, Point2D, quadArea } from './homography';

export interface MarkerCandidate {
  x: number;
  y: number;
  size: number;
  score: number;
}

export interface DetectionResult {
  markers: MarkerCandidate[];
  corners: [Point2D, Point2D, Point2D, Point2D] | null;
}

/**
 * Fast QR-style concentric square finder detector (1:1:3:1:1 dark-light-dark-light-dark ratio)
 * designed to lock onto the 4 printed fiducial corner targets on our A4 paper keyboard.
 * Works directly on a downscaled canvas (e.g., 320x240) for smooth real-time tracking.
 */
export function detectFiducialMarkers(
  imageData: ImageData,
  outputWidth: number,
  outputHeight: number,
): DetectionResult {
  const { width: w, height: h, data } = imageData;

  // 1. Convert to grayscale and compute integral image for fast adaptive thresholding
  const gray = new Uint8Array(w * h);
  const integral = new Uint32Array((w + 1) * (h + 1));

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const rowOff = y * w;
    const intOff = (y + 1) * (w + 1);
    const prevIntOff = y * (w + 1);
    for (let x = 0; x < w; x++) {
      const idx = (rowOff + x) * 4;
      const lum = (data[idx] * 77 + data[idx + 1] * 150 + data[idx + 2] * 29) >> 8;
      gray[rowOff + x] = lum;
      rowSum += lum;
      integral[intOff + x + 1] = integral[prevIntOff + x + 1] + rowSum;
    }
  }

  // 2. Adaptive binary image (1 = dark, 0 = light)
  const radius = Math.max(6, Math.round(Math.min(w, h) / 22));
  const binary = new Uint8Array(w * h);
  const bias = 16;

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * (w + 1) + (x1 + 1)] -
        integral[y0 * (w + 1) + (x1 + 1)] -
        integral[(y1 + 1) * (w + 1) + x0] +
        integral[y0 * (w + 1) + x0];
      const mean = sum / area;
      binary[rowOff + x] = gray[rowOff + x] < mean - bias ? 1 : 0;
    }
  }

  // 3. Scan horizontal lines for 1:1:3:1:1 dark-light-dark-light-dark finder patterns
  const rawCenters: MarkerCandidate[] = [];
  const rowStep = 2;

  for (let y = 4; y < h - 4; y += rowStep) {
    const rowOff = y * w;
    // Clean sliding run-length scanner
    const runs: Array<{ val: number; len: number; end: number }> = [];
    let cur = binary[rowOff];
    let len = 1;
    for (let i = 1; i < w; i++) {
      const v = binary[rowOff + i];
      if (v === cur) {
        len++;
      } else {
        runs.push({ val: cur, len, end: i });
        cur = v;
        len = 1;
      }
    }
    runs.push({ val: cur, len, end: w });

    for (let i = 0; i <= runs.length - 5; i++) {
      const r0 = runs[i];
      const r1 = runs[i + 1];
      const r2 = runs[i + 2];
      const r3 = runs[i + 3];
      const r4 = runs[i + 4];

      if (r0.val !== 1 || r1.val !== 0 || r2.val !== 1 || r3.val !== 0 || r4.val !== 1) continue;

      const total = r0.len + r1.len + r2.len + r3.len + r4.len;
      if (total < 12 || total > w * 0.25) continue;

      const unit = total / 7;
      const err = checkRatio([r0.len, r1.len, r2.len, r3.len, r4.len], unit);
      if (err === null) continue;

      const cx = Math.round(r4.end - r4.len - r3.len - r2.len * 0.5);
      // Verify vertical cross-section at cx
      const vCheck = checkVerticalRatio(binary, w, h, cx, y, unit);
      if (!vCheck) continue;

      rawCenters.push({
        x: cx,
        y: vCheck.cy,
        size: (total + vCheck.total) * 0.5,
        score: err + vCheck.err,
      });
    }
  }

  // 4. Cluster nearby hits into stable marker centroids
  const clusters: Array<{ xSum: number; ySum: number; sSum: number; errSum: number; count: number }> = [];
  for (const cand of rawCenters) {
    let matched = false;
    for (const cl of clusters) {
      const cx = cl.xSum / cl.count;
      const cy = cl.ySum / cl.count;
      const dist = Math.hypot(cand.x - cx, cand.y - cy);
      if (dist < Math.max(10, cl.sSum / cl.count * 0.6)) {
        cl.xSum += cand.x;
        cl.ySum += cand.y;
        cl.sSum += cand.size;
        cl.errSum += cand.score;
        cl.count++;
        matched = true;
        break;
      }
    }
    if (!matched) {
      clusters.push({ xSum: cand.x, ySum: cand.y, sSum: cand.size, errSum: cand.score, count: 1 });
    }
  }

  const sx = outputWidth / w;
  const sy = outputHeight / h;

  const markers: MarkerCandidate[] = clusters
    .filter((cl) => cl.count >= 2)
    .map((cl) => ({
      x: (cl.xSum / cl.count) * sx,
      y: (cl.ySum / cl.count) * sy,
      size: (cl.sSum / cl.count) * ((sx + sy) * 0.5),
      score: cl.count / (1 + cl.errSum / cl.count),
    }))
    .sort((a, b) => b.score - a.score);

  if (markers.length < 4) {
    return { markers, corners: null };
  }

  // 5. Pick the best 4-marker convex quad forming a valid paper keyboard shape
  const top = markers.slice(0, 8);
  let bestQuad: [Point2D, Point2D, Point2D, Point2D] | null = null;
  let bestQuadScore = -1;
  const minArea = outputWidth * outputHeight * 0.08;

  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < top.length; j++) {
      for (let k = j + 1; k < top.length; k++) {
        for (let l = k + 1; l < top.length; l++) {
          const ordered = orderQuadCorners([top[i], top[j], top[k], top[l]]);
          const area = quadArea(ordered);
          if (area < minArea) continue;

          // Check opposite sides aren't wildly mismatched (valid perspective rectangle)
          const topLen = Math.hypot(ordered[1].x - ordered[0].x, ordered[1].y - ordered[0].y);
          const botLen = Math.hypot(ordered[2].x - ordered[3].x, ordered[2].y - ordered[3].y);
          const leftLen = Math.hypot(ordered[3].x - ordered[0].x, ordered[3].y - ordered[0].y);
          const rightLen = Math.hypot(ordered[2].x - ordered[1].x, ordered[2].y - ordered[1].y);

          if (Math.min(topLen, botLen) < 30 || Math.min(leftLen, rightLen) < 30) continue;

          const widthRatio = Math.max(topLen, botLen) / Math.min(topLen, botLen);
          const heightRatio = Math.max(leftLen, rightLen) / Math.min(leftLen, rightLen);
          if (widthRatio > 2.2 || heightRatio > 2.2) continue;

          // Prefer horizontal paper shape where marker-rect ratio is roughly 1.5 (261/174)
          const avgW = (topLen + botLen) * 0.5;
          const avgH = (leftLen + rightLen) * 0.5;
          const aspect = avgW / avgH;
          if (aspect < 0.7 || aspect > 2.8) continue;

          const markerScore = top[i].score + top[j].score + top[k].score + top[l].score;
          const combined = markerScore * Math.sqrt(area / (outputWidth * outputHeight));
          if (combined > bestQuadScore) {
            bestQuadScore = combined;
            bestQuad = ordered;
          }
        }
      }
    }
  }

  return { markers, corners: bestQuad };
}

const TARGET_RATIOS = [1, 1, 3, 1, 1];

function checkRatio(counts: number[], unit: number): number | null {
  if (unit < 1.3) return null;
  let totalErr = 0;
  for (let i = 0; i < 5; i++) {
    const tol = i === 2 ? unit * 0.9 : unit * 0.55;
    const diff = Math.abs(counts[i] - TARGET_RATIOS[i] * unit);
    if (diff > tol) return null;
    totalErr += diff / unit;
  }
  return totalErr;
}

function checkVerticalRatio(
  binary: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  expectedUnit: number,
): { cy: number; total: number; err: number } | null {
  if (cx < 0 || cx >= w || binary[cy * w + cx] !== 1) return null;

  // Walk up from center dark square
  let y = cy;
  let centerUp = 0;
  while (y >= 0 && binary[y * w + cx] === 1) {
    centerUp++;
    y--;
  }
  let lightUp = 0;
  while (y >= 0 && binary[y * w + cx] === 0) {
    lightUp++;
    y--;
  }
  let darkUp = 0;
  while (y >= 0 && binary[y * w + cx] === 1) {
    darkUp++;
    y--;
  }

  // Walk down from center dark square
  y = cy + 1;
  let centerDown = 0;
  while (y < h && binary[y * w + cx] === 1) {
    centerDown++;
    y++;
  }
  let lightDown = 0;
  while (y < h && binary[y * w + cx] === 0) {
    lightDown++;
    y++;
  }
  let darkDown = 0;
  while (y < h && binary[y * w + cx] === 1) {
    darkDown++;
    y++;
  }

  const c2 = centerUp + centerDown;
  const total = darkUp + lightUp + c2 + lightDown + darkDown;
  if (total < 10) return null;

  const unit = total / 7;
  // Compare with horizontal scale so non-square blobs are rejected
  if (Math.abs(unit - expectedUnit) > expectedUnit * 0.55) return null;

  const err = checkRatio([darkUp, lightUp, c2, lightDown, darkDown], unit);
  if (err === null) return null;

  const newCy = cy - centerUp + c2 * 0.5;
  return { cy: newCy, total, err };
}
