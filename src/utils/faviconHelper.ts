// Helper to render the Admin's uploaded Police Logo into a crisp square PNG
// and dynamically update the browser tab favicon, apple-touch-icon, and page title.

export function renderSquareIconPng(imageSrc: string, size = 192): Promise<string | null> {
  if (typeof window === 'undefined' || !imageSrc) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }

        ctx.clearRect(0, 0, size, size);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        const iw = img.naturalWidth || img.width || size;
        const ih = img.naturalHeight || img.height || size;
        const scale = Math.min(size / iw, size / ih);
        const drawW = iw * scale;
        const drawH = ih * scale;
        const offsetX = (size - drawW) / 2;
        const offsetY = (size - drawH) / 2;

        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = imageSrc;
  });
}

function upsertHeadLink(id: string, rel: string, href: string, type?: string) {
  if (typeof document === 'undefined' || !document.head) return;
  let link = document.getElementById(id) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = id;
    link.rel = rel;
    document.head.appendChild(link);
  }
  link.rel = rel;
  if (type) {
    link.type = type;
  } else {
    link.removeAttribute('type');
  }
  link.href = href;
}

export async function applyBrowserTabBranding(
  policeLogo: string,
  commissionNameAm?: string
): Promise<string | null> {
  if (typeof document === 'undefined') return null;

  if (commissionNameAm?.trim()) {
    document.title = `${commissionNameAm.trim()} — የጦር መሳሪያ ምዝገባ እና ማረጋገጫ ሲስተም`;
  }

  if (!policeLogo) return null;

  const pngDataUrl = await renderSquareIconPng(policeLogo, 192);
  const iconHref = pngDataUrl || policeLogo;
  const iconType = pngDataUrl
    ? 'image/png'
    : policeLogo.startsWith('data:image/svg+xml')
    ? 'image/svg+xml'
    : undefined;

  // Remove any stale unnamed favicon links so browsers switch immediately
  document
    .querySelectorAll('link[rel="icon"]:not(#app-favicon), link[rel="shortcut icon"]:not(#app-shortcut-favicon)')
    .forEach((el) => el.remove());

  upsertHeadLink('app-favicon', 'icon', iconHref, iconType);
  upsertHeadLink('app-shortcut-favicon', 'shortcut icon', iconHref, iconType);
  upsertHeadLink('app-apple-touch-icon', 'apple-touch-icon', iconHref);

  return pngDataUrl;
}
