// Signature clarity, boldness & auto-crop processor
// Strips white/paper backgrounds, crops blank margins around ink strokes,
// thickens thin pen strokes, and deepens ink contrast so signatures print bold and crisp on ATM ID cards & certificates.

const processedSigCache = new Map<string, string>();
const MAX_SIG_CACHE = 80;

function cacheSignature(key: string, value: string) {
  if (processedSigCache.size >= MAX_SIG_CACHE) {
    const first = processedSigCache.keys().next().value;
    if (first !== undefined) processedSigCache.delete(first);
  }
  processedSigCache.set(key, value);
}

function enhanceSvgSignature(svgDataUri: string): string {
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

    const enhanced = svgText
      .replace(/stroke-width="([0-9.]+)"/gi, (_m, w) => {
        const num = parseFloat(w);
        const boosted = Number.isFinite(num) ? Math.max(5.5, num * 2) : 6;
        return `stroke-width="${boosted.toFixed(1)}"`;
      })
      .replace(/stroke="#[0-9a-fA-F]{3,6}"/gi, 'stroke="#041230"')
      .replace(/fill="#0[Ff]2864"/gi, 'fill="#041230"')
      .replace(/fill="#1[Ee]293[Bb]"/gi, 'fill="#041230"');

    return `data:image/svg+xml;utf8,` + encodeURIComponent(enhanced);
  } catch {
    return svgDataUri;
  }
}

export async function prepareBoldSignature(sigSrc: string): Promise<string> {
  if (!sigSrc) return '';

  const cached = processedSigCache.get(sigSrc);
  if (cached) return cached;

  if (sigSrc.startsWith('data:image/svg+xml') || sigSrc.includes('<svg')) {
    const enhancedSvg = enhanceSvgSignature(sigSrc);
    cacheSignature(sigSrc, enhancedSvg);
    return enhancedSvg;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        if (!srcW || !srcH) {
          resolve(sigSrc);
          return;
        }

        const maxDim = 560;
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        const width = Math.max(16, Math.round(srcW * scale));
        const height = Math.max(16, Math.round(srcH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(sigSrc);
          return;
        }

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const imgData = ctx.getImageData(0, 0, width, height);
        const data = imgData.data;
        const total = width * height;

        // Estimate paper/background brightness from corners (handles white, cream, or slightly shaded scans)
        const cornerCoords: Array<[number, number]> = [
          [2, 2],
          [width - 3, 2],
          [2, height - 3],
          [width - 3, height - 3],
        ];
        let paperLumSum = 0;
        let opaqueCornerCount = 0;
        for (const [cx, cy] of cornerCoords) {
          const i = (cy * width + cx) * 4;
          if (data[i + 3] > 180) {
            paperLumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            opaqueCornerCount++;
          }
        }
        const paperLum = opaqueCornerCount > 0 ? paperLumSum / opaqueCornerCount : 245;
        const isPaperBackground = opaqueCornerCount >= 2 && paperLum >= 165;

        // Build ink strength mask [0..255]
        const inkAlpha = new Uint8Array(total);
        const inkR = new Uint8Array(total);
        const inkG = new Uint8Array(total);
        const inkB = new Uint8Array(total);

        let inkPixelCount = 0;
        for (let i = 0; i < total; i++) {
          const idx = i * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];

          if (a < 25) {
            inkAlpha[i] = 0;
            continue;
          }

          if (isPaperBackground) {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC - minC;

            // Remove neutral paper / light gray pixels; keep darker or vivid blue/black ink strokes
            const cutoff = Math.min(228, paperLum - 22);
            if (lum >= cutoff && sat < 38) {
              inkAlpha[i] = 0;
              continue;
            }

            // Contrast boost & deep navy-black ink enrichment
            const darkness = Math.max(0, Math.min(1, (cutoff + 12 - lum) / 95));
            const colorInkBoost = sat >= 38 && lum < 215 ? 0.85 : 0;
            const strength = Math.max(darkness, colorInkBoost);
            const finalA = Math.min(255, Math.round(strength * 255 * 1.25));
            if (finalA < 28) {
              inkAlpha[i] = 0;
              continue;
            }

            inkAlpha[i] = finalA;
            inkR[i] = Math.round(r * 0.28);
            inkG[i] = Math.round(g * 0.32);
            inkB[i] = Math.min(68, Math.round(b * 0.45));
            inkPixelCount++;
          } else {
            // Already transparent background PNG: deepen & solidify ink
            inkAlpha[i] = Math.min(255, Math.round(a * 1.25));
            inkR[i] = Math.round(r * 0.35);
            inkG[i] = Math.round(g * 0.38);
            inkB[i] = Math.min(72, Math.round(b * 0.5));
            inkPixelCount++;
          }
        }

        if (inkPixelCount === 0) {
          resolve(sigSrc);
          return;
        }

        // Bolden thin pen strokes via subtle 1px dilation when stroke density is low-to-moderate
        const inkRatio = inkPixelCount / total;
        const dilatedAlpha = new Uint8Array(inkAlpha);
        const dilatedR = new Uint8Array(inkR);
        const dilatedG = new Uint8Array(inkG);
        const dilatedB = new Uint8Array(inkB);

        if (inkRatio < 0.22) {
          for (let y = 1; y < height - 1; y++) {
            const row = y * width;
            for (let x = 1; x < width - 1; x++) {
              const p = row + x;
              if (inkAlpha[p] >= 215) continue;

              // Check 4-neighbors first (full bolding), then diagonals (soft bolding)
              let bestA = inkAlpha[p];
              let srcIdx = p;
              const cardinals = [p - 1, p + 1, p - width, p + width];
              for (const n of cardinals) {
                const candidate = Math.round(inkAlpha[n] * 0.88);
                if (candidate > bestA) {
                  bestA = candidate;
                  srcIdx = n;
                }
              }
              const diags = [p - width - 1, p - width + 1, p + width - 1, p + width + 1];
              for (const n of diags) {
                const candidate = Math.round(inkAlpha[n] * 0.55);
                if (candidate > bestA) {
                  bestA = candidate;
                  srcIdx = n;
                }
              }

              if (bestA > inkAlpha[p]) {
                dilatedAlpha[p] = bestA;
                dilatedR[p] = inkR[srcIdx];
                dilatedG[p] = inkG[srcIdx];
                dilatedB[p] = inkB[srcIdx];
              }
            }
          }
        }

        // Find tight bounding box of ink so blank padding is auto-trimmed
        let minX = width;
        let minY = height;
        let maxX = -1;
        let maxY = -1;

        for (let y = 0; y < height; y++) {
          const row = y * width;
          for (let x = 0; x < width; x++) {
            const p = row + x;
            const idx = p * 4;
            const a = dilatedAlpha[p];
            data[idx] = dilatedR[p];
            data[idx + 1] = dilatedG[p];
            data[idx + 2] = dilatedB[p];
            data[idx + 3] = a;
            if (a > 35) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        if (maxX <= minX || maxY <= minY) {
          resolve(sigSrc);
          return;
        }

        // Crop to bounding box with 4px breathing padding
        const pad = 4;
        const cropX = Math.max(0, minX - pad);
        const cropY = Math.max(0, minY - pad);
        const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
        const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

        const outCanvas = document.createElement('canvas');
        outCanvas.width = cropW;
        outCanvas.height = cropH;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          resolve(canvas.toDataURL('image/png'));
          return;
        }
        outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

        const finalUrl = outCanvas.toDataURL('image/png');
        cacheSignature(sigSrc, finalUrl);
        resolve(finalUrl);
      } catch (err) {
        console.warn('Signature enhancement failed, using original:', err);
        resolve(sigSrc);
      }
    };

    img.onerror = () => resolve(sigSrc);
    img.src = sigSrc;
  });
}
