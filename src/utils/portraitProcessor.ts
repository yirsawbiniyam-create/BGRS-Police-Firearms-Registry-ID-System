// Portrait background cleaner & blender for ID cards
// Removes rectangular studio/wall backgrounds around the person to transparent
// with smooth white-lifted anti-aliased edge feathering so the portrait sits
// borderlessly on the ID card front surface—no rectangle, no circle, no cropping.

const processedPortraitCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 60;

function cachePortrait(key: string, value: string) {
  if (processedPortraitCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = processedPortraitCache.keys().next().value;
    if (firstKey !== undefined) {
      processedPortraitCache.delete(firstKey);
    }
  }
  processedPortraitCache.set(key, value);
}

function cleanSvgPortraitBackground(svgDataUri: string): string {
  try {
    let svgText = '';
    if (svgDataUri.startsWith('data:image/svg+xml;utf8,')) {
      svgText = decodeURIComponent(svgDataUri.replace('data:image/svg+xml;utf8,', ''));
    } else if (svgDataUri.startsWith('data:image/svg+xml;base64,')) {
      svgText = atob(svgDataUri.replace('data:image/svg+xml;base64,', ''));
    } else if (svgDataUri.startsWith('data:image/svg+xml,')) {
      svgText = decodeURIComponent(svgDataUri.replace('data:image/svg+xml,', ''));
    } else {
      svgText = svgDataUri;
    }

    // Remove full-canvas rectangular background fills so the SVG subject floats transparently
    const cleanedSvg = svgText
      .replace(/<rect[^>]*width="(?:100%|300)"[^>]*height="(?:100%|400)"[^>]*\/?>/gi, '')
      .replace(/<linearGradient[^>]*id="photoBg"[\s\S]*?<\/linearGradient>/gi, '');

    return `data:image/svg+xml;utf8,` + encodeURIComponent(cleanedSvg);
  } catch {
    return svgDataUri;
  }
}

function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Perceptually weighted Euclidean distance
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
}

function isWarmSkinTone(r: number, g: number, b: number): boolean {
  return r >= 90 && g >= 55 && r > g && g >= b - 8 && r - b >= 22 && r - g <= 95;
}

export async function prepareBlendedIdPortrait(photoSrc: string): Promise<string> {
  if (!photoSrc) return '';

  const cached = processedPortraitCache.get(photoSrc);
  if (cached) return cached;

  // Handle SVG sample/vector portraits cleanly
  if (photoSrc.startsWith('data:image/svg+xml') || photoSrc.includes('<svg')) {
    const cleanedSvg = cleanSvgPortraitBackground(photoSrc);
    cachePortrait(photoSrc, cleanedSvg);
    return cleanedSvg;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        if (!srcW || !srcH) {
          resolve(photoSrc);
          return;
        }

        // Preserve exact aspect ratio (never crop) at crisp print/card resolution
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const width = Math.max(24, Math.round(srcW * scale));
        const height = Math.max(24, Math.round(srcH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(photoSrc);
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;
        const total = width * height;

        // 1. If PNG already has transparent outer top/side borders, just clean edge fringe & return
        let opaqueCornerSamples = 0;
        const inset = Math.max(2, Math.min(5, Math.floor(Math.min(width, height) * 0.04)));
        const probes: Array<[number, number]> = [
          [inset, inset],
          [width - 1 - inset, inset],
          [Math.floor(width / 2), inset],
          [inset, Math.floor(height * 0.35)],
          [width - 1 - inset, Math.floor(height * 0.35)],
        ];
        for (const [px, py] of probes) {
          if (data[(py * width + px) * 4 + 3] >= 40) {
            opaqueCornerSamples++;
          }
        }

        if (opaqueCornerSamples <= 1) {
          // Already transparent cutout — lightly lift semi-transparent dark halo edges toward clean white
          for (let i = 0; i < total; i++) {
            const idx = i * 4;
            const a = data[idx + 3];
            if (a > 0 && a < 210) {
              const lift = (210 - a) / 210;
              data[idx] = Math.round(data[idx] + (255 - data[idx]) * lift * 0.55);
              data[idx + 1] = Math.round(data[idx + 1] + (255 - data[idx + 1]) * lift * 0.55);
              data[idx + 2] = Math.round(data[idx + 2] + (255 - data[idx + 2]) * lift * 0.55);
            }
          }
          ctx.putImageData(imgData, 0, 0);
          const out = canvas.toDataURL('image/png', 0.94);
          cachePortrait(photoSrc, out);
          resolve(out);
          return;
        }

        // 2. Sample outer perimeter pixels (top, upper-left, upper-right) to determine backdrop color
        const bgSamples: Array<[number, number, number]> = [];
        const stepX = Math.max(1, Math.floor(width / 32));
        const stepY = Math.max(1, Math.floor(height / 32));
        const margin = Math.max(2, Math.min(6, Math.floor(Math.min(width, height) * 0.03)));

        // Top rim samples
        for (let x = margin; x < width - margin; x += stepX) {
          const idx = (margin * width + x) * 4;
          if (data[idx + 3] > 200) bgSamples.push([data[idx], data[idx + 1], data[idx + 2]]);
        }
        // Left & right upper rims (top 65% to avoid shirt/shoulders)
        const maxSideY = Math.floor(height * 0.65);
        for (let y = margin; y < maxSideY; y += stepY) {
          const lIdx = (y * width + margin) * 4;
          const rIdx = (y * width + (width - 1 - margin)) * 4;
          if (data[lIdx + 3] > 200) bgSamples.push([data[lIdx], data[lIdx + 1], data[lIdx + 2]]);
          if (data[rIdx + 3] > 200) bgSamples.push([data[rIdx], data[rIdx + 1], data[rIdx + 2]]);
        }

        if (bgSamples.length === 0) {
          resolve(photoSrc);
          return;
        }

        // Median per channel for robust studio backdrop estimate
        const rs = bgSamples.map((s) => s[0]).sort((a, b) => a - b);
        const gs = bgSamples.map((s) => s[1]).sort((a, b) => a - b);
        const bs = bgSamples.map((s) => s[2]).sort((a, b) => a - b);
        const mid = Math.floor(bgSamples.length / 2);
        const medR = rs[mid];
        const medG = gs[mid];
        const medB = bs[mid];

        // Refine using inliers close to median
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let inlierCount = 0;
        let distAccum = 0;
        for (const [r, g, b] of bgSamples) {
          const d = colorDistance(r, g, b, medR, medG, medB);
          if (d < 42) {
            sumR += r;
            sumG += g;
            sumB += b;
            distAccum += d;
            inlierCount++;
          }
        }

        const bgR = inlierCount > 0 ? sumR / inlierCount : medR;
        const bgG = inlierCount > 0 ? sumG / inlierCount : medG;
        const bgB = inlierCount > 0 ? sumB / inlierCount : medB;
        const avgSpread = inlierCount > 0 ? distAccum / inlierCount : 12;

        const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
        const backdropIsWarm = isWarmSkinTone(bgR, bgG, bgB);
        const globalTolerance = Math.max(24, Math.min(54, 28 + avgSpread * 1.45));
        const localTolerance = Math.max(11, Math.min(24, 13 + avgSpread * 0.5));

        // 3. Edge-connected BFS flood-fill from top, upper-left, and upper-right borders
        const bgMask = new Uint8Array(total);
        const visited = new Uint8Array(total);
        const queue = new Int32Array(total);
        let qHead = 0;
        let qTail = 0;

        const trySeed = (x: number, y: number) => {
          const pos = y * width + x;
          if (visited[pos]) return;
          const idx = pos * 4;
          const a = data[idx + 3];
          if (a < 30) {
            visited[pos] = 1;
            bgMask[pos] = 1;
            queue[qTail++] = pos;
            return;
          }
          const d = colorDistance(data[idx], data[idx + 1], data[idx + 2], bgR, bgG, bgB);
          if (d <= globalTolerance * 1.08) {
            visited[pos] = 1;
            bgMask[pos] = 1;
            queue[qTail++] = pos;
          }
        };

        // Top border
        for (let x = 0; x < width; x++) {
          trySeed(x, 0);
          if (height > 1) trySeed(x, 1);
        }
        // Upper 86% of left & right borders (keep bottom torso/shoulders safe)
        const sideSeedLimit = Math.floor(height * 0.86);
        for (let y = 0; y < sideSeedLimit; y++) {
          trySeed(0, y);
          trySeed(width - 1, y);
        }

        const torsoMinX = Math.floor(width * 0.22);
        const torsoMaxX = Math.floor(width * 0.78);
        const torsoProtectY = Math.floor(height * 0.64);
        const hardBottomY = Math.floor(height * 0.87);

        const dx = [1, -1, 0, 0];
        const dy = [0, 0, 1, -1];

        while (qHead < qTail) {
          const pos = queue[qHead++];
          const px = pos % width;
          const py = (pos - px) / width;
          const pIdx = pos * 4;
          const pr = data[pIdx];
          const pg = data[pIdx + 1];
          const pb = data[pIdx + 2];

          for (let dir = 0; dir < 4; dir++) {
            const nx = px + dx[dir];
            const ny = py + dy[dir];
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;

            const nPos = ny * width + nx;
            if (visited[nPos]) continue;

            // Protect central lower torso / shirt collar even if wearing a white shirt against a white wall
            if (ny >= hardBottomY && nx >= torsoMinX && nx <= torsoMaxX) {
              continue;
            }

            const nIdx = nPos * 4;
            const na = data[nIdx + 3];
            if (na < 30) {
              visited[nPos] = 1;
              bgMask[nPos] = 1;
              queue[qTail++] = nPos;
              continue;
            }

            const nr = data[nIdx];
            const ng = data[nIdx + 1];
            const nb = data[nIdx + 2];

            // Protect skin tones when backdrop is cool/neutral/white
            if (!backdropIsWarm && isWarmSkinTone(nr, ng, nb)) {
              const skinDist = colorDistance(nr, ng, nb, bgR, bgG, bgB);
              if (skinDist > 20) continue;
            }

            // Protect darker foreground hair/clothing against bright studio walls
            const nLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
            if (bgLum >= 130 && nLum < bgLum - 52 && nLum < 125) {
              continue;
            }

            const dGlobal = colorDistance(nr, ng, nb, bgR, bgG, bgB);
            const dLocal = colorDistance(nr, ng, nb, pr, pg, pb);

            const inTorsoGuard = ny >= torsoProtectY && nx >= torsoMinX && nx <= torsoMaxX;
            const effectiveGlobalTol = inTorsoGuard ? globalTolerance * 0.52 : globalTolerance;
            const effectiveLocalTol = inTorsoGuard ? localTolerance * 0.65 : localTolerance;

            if (dGlobal <= effectiveGlobalTol && dLocal <= effectiveLocalTol) {
              visited[nPos] = 1;
              bgMask[nPos] = 1;
              queue[qTail++] = nPos;
            }
          }
        }

        // 4. Compute soft 2px silhouette feather distance so foreground edges blend naturally
        //    distToFg[pos]: 0 = foreground, 1 = immediate adjacent bg, 2 = 2px away, 3 = deep bg
        const distToFg = new Uint8Array(total);
        distToFg.fill(4);
        for (let i = 0; i < total; i++) {
          if (bgMask[i] === 0) distToFg[i] = 0;
        }
        for (let pass = 1; pass <= 3; pass++) {
          for (let y = 1; y < height - 1; y++) {
            const row = y * width;
            for (let x = 1; x < width - 1; x++) {
              const p = row + x;
              if (distToFg[p] > pass) {
                if (
                  distToFg[p - 1] === pass - 1 ||
                  distToFg[p + 1] === pass - 1 ||
                  distToFg[p - width] === pass - 1 ||
                  distToFg[p + width] === pass - 1
                ) {
                  distToFg[p] = pass;
                }
              }
            }
          }
        }

        // Edge feather distance in pixels ONLY on the very outermost 4px of top/left/right
        // so even an irregular non-uniform room photo never exhibits a sharp rectangular edge
        const outerFadeBand = Math.max(4, Math.round(Math.min(width, height) * 0.028));

        for (let y = 0; y < height; y++) {
          const row = y * width;
          for (let x = 0; x < width; x++) {
            const p = row + x;
            const idx = p * 4;

            if (bgMask[p] === 1) {
              const d = distToFg[p];
              if (d >= 3) {
                data[idx + 3] = 0;
              } else if (d === 2) {
                // Soft white-tinted outer whisper
                data[idx] = Math.round(data[idx] * 0.4 + 255 * 0.6);
                data[idx + 1] = Math.round(data[idx + 1] * 0.4 + 255 * 0.6);
                data[idx + 2] = Math.round(data[idx + 2] * 0.4 + 255 * 0.6);
                data[idx + 3] = Math.round(data[idx + 3] * 0.16);
              } else {
                // Immediate 1px anti-aliased boundary: preserve contour smoothly, lift backdrop halo to white
                data[idx] = Math.round(data[idx] * 0.65 + 255 * 0.35);
                data[idx + 1] = Math.round(data[idx + 1] * 0.65 + 255 * 0.35);
                data[idx + 2] = Math.round(data[idx + 2] * 0.65 + 255 * 0.35);
                data[idx + 3] = Math.round(data[idx + 3] * 0.55);
              }
            } else {
              // Foreground pixel: only soften outermost 4px left/top/right hairline if opaque wall touched edge
              const edgeDist = Math.min(x, width - 1 - x, y);
              if (edgeDist < outerFadeBand && data[idx + 3] > 0) {
                const factor = (edgeDist + 1) / (outerFadeBand + 1);
                data[idx + 3] = Math.round(data[idx + 3] * factor);
              }
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);
        const resultDataUrl = canvas.toDataURL('image/png', 0.94);
        cachePortrait(photoSrc, resultDataUrl);
        resolve(resultDataUrl);
      } catch (err) {
        console.warn('Portrait blending failed, keeping original portrait:', err);
        resolve(photoSrc);
      }
    };

    img.onerror = () => resolve(photoSrc);
    img.src = photoSrc;
  });
}
