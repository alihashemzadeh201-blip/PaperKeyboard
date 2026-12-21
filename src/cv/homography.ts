export interface Point2D {
  x: number;
  y: number;
}

/** Row-major 3x3 homography matrix */
export type Matrix3 = [
  number, number, number,
  number, number, number,
  number, number, number,
];

/**
 * Solve linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-10) return null;

    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Compute 3x3 homography H mapping 4 source points to 4 destination points.
 * Uses Direct Linear Transform normalized with h[8] = 1.
 */
export function computeHomography(src: Point2D[], dst: Point2D[]): Matrix3 | null {
  if (src.length !== 4 || dst.length !== 4) return null;
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const h = solveLinearSystem(A, b);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyHomography(H: Matrix3, p: Point2D): Point2D {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  if (Math.abs(w) < 1e-9) return { x: -1, y: -1 };
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
  };
}

/** Compute homography mapping between unit square [0..1]^2 and camera corner quad [TL, TR, BR, BL] */
export function createPaperTransform(corners: [Point2D, Point2D, Point2D, Point2D]): {
  paperToCamera: Matrix3;
  cameraToPaper: Matrix3;
} | null {
  const unit: Point2D[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const paperToCamera = computeHomography(unit, corners);
  const cameraToPaper = computeHomography(corners, unit);
  if (!paperToCamera || !cameraToPaper) return null;
  return { paperToCamera, cameraToPaper };
}

/** Order 4 arbitrary points into [TL, TR, BR, BL] in screen coordinates */
export function orderQuadCorners(pts: Point2D[]): [Point2D, Point2D, Point2D, Point2D] {
  const sortedBySum = [...pts].sort((a, b) => a.x + a.y - (b.x + b.y));
  const tl = sortedBySum[0];
  const br = sortedBySum[3];
  const remaining = [sortedBySum[1], sortedBySum[2]];
  // Top-right has larger (x - y) than bottom-left
  remaining.sort((a, b) => b.x - b.y - (a.x - a.y));
  const tr = remaining[0];
  const bl = remaining[1];
  return [tl, tr, br, bl];
}

/** Compute polygon area (shoelace formula) to reject degenerate/crossed quads */
export function quadArea(q: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[i];
    const b = q[(i + 1) % q.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

/** Smooth corners with exponential moving average */
export function smoothCorners(
  prev: [Point2D, Point2D, Point2D, Point2D] | null,
  next: [Point2D, Point2D, Point2D, Point2D],
  alpha = 0.25,
): [Point2D, Point2D, Point2D, Point2D] {
  if (!prev) return next;
  return [
    { x: prev[0].x + (next[0].x - prev[0].x) * alpha, y: prev[0].y + (next[0].y - prev[0].y) * alpha },
    { x: prev[1].x + (next[1].x - prev[1].x) * alpha, y: prev[1].y + (next[1].y - prev[1].y) * alpha },
    { x: prev[2].x + (next[2].x - prev[2].x) * alpha, y: prev[2].y + (next[2].y - prev[2].y) * alpha },
    { x: prev[3].x + (next[3].x - prev[3].x) * alpha, y: prev[3].y + (next[3].y - prev[3].y) * alpha },
  ];
}
