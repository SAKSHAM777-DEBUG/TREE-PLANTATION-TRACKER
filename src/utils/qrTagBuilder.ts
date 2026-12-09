import QRCode from 'qrcode';
import type { Tree, Zone } from '../types/tracker';
import { formatShortDate } from './dateUtils';

export function buildTreeScanUrl(tagOrId: string): string {
  if (typeof window === 'undefined') {
    return `#/trees/${encodeURIComponent(tagOrId)}`;
  }
  return `${window.location.origin}${window.location.pathname}#/trees/${encodeURIComponent(tagOrId)}`;
}

export async function generateWeatherproofQrAssets(targetUrl: string): Promise<{
  svg: string;
  dataUrl: string;
}> {
  const [svg, dataUrl] = await Promise.all([
    QRCode.toString(targetUrl, {
      type: 'svg',
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#11251A', light: '#FFFFFF' },
    }),
    QRCode.toDataURL(targetUrl, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#11251A', light: '#FFFFFF' },
    }),
  ]);
  return { svg, dataUrl };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildWeatherproofTagSvg(params: {
  tree: Tree;
  zone?: Zone;
  qrSvg: string;
}): string {
  const { tree, zone, qrSvg } = params;
  const safeTag = escapeXml(tree.tag);
  const safeSpecies = escapeXml(tree.species);
  const safeBotanical = escapeXml(tree.botanical_name);
  const safeZone = escapeXml(zone?.name || 'GLA Campus');
  const safeSpot = escapeXml(tree.location.slice(0, 42));
  const safeCoords = escapeXml(
    `${tree.lat.toFixed(4)}°N, ${tree.lng.toFixed(4)}°E`
  );
  const safePlanted = escapeXml(formatShortDate(tree.planted_on));
  const cleanQr = qrSvg
    .replace(/<\?xml.*?\?>/g, '')
    .replace(/width="[^"]*"/, 'width="220"')
    .replace(/height="[^"]*"/, 'height="220"');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="580" viewBox="0 0 440 580">
  <rect x="6" y="6" width="428" height="568" rx="18" fill="#FFFFFF" stroke="#6E8275" stroke-width="1.5" stroke-dasharray="6 4"/>
  <rect x="18" y="18" width="404" height="544" rx="14" fill="#FFFFFF" stroke="#143825" stroke-width="4"/>
  <rect x="18" y="18" width="404" height="82" rx="12" fill="#133524"/>
  <circle cx="220" cy="40" r="9" fill="#FFFFFF" stroke="#0B2217" stroke-width="2.5"/>
  <text x="36" y="54" font-family="sans-serif" font-size="15" font-weight="700" fill="#FFFFFF">GLA UNIVERSITY · ECO-CLUB</text>
  <text x="36" y="76" font-family="sans-serif" font-size="11" fill="#B5E8CB">Weatherproof Tree Tag · Error Recovery H</text>
  <text x="220" y="138" text-anchor="middle" font-family="monospace" font-size="25" font-weight="700" fill="#11251A">${safeTag}</text>
  <text x="220" y="164" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="600" fill="#1E4330">${safeSpecies} · ${safeBotanical}</text>
  <rect x="100" y="182" width="240" height="240" rx="10" fill="#FFFFFF" stroke="#DCE5DE" stroke-width="2"/>
  <g transform="translate(110, 192)">${cleanQr}</g>
  <text x="220" y="450" text-anchor="middle" font-family="sans-serif" font-size="12.5" font-weight="600" fill="#233B2E">${safeZone}</text>
  <text x="220" y="470" text-anchor="middle" font-family="sans-serif" font-size="11.5" fill="#4E6156">${safeSpot}</text>
  <text x="220" y="490" text-anchor="middle" font-family="monospace" font-size="11" fill="#4E6156">Planted ${safePlanted} · ${safeCoords}</text>
  <line x1="42" y1="508" x2="398" y2="508" stroke="#E2EAE4" stroke-width="1.5"/>
  <text x="220" y="530" text-anchor="middle" font-family="sans-serif" font-size="11.5" font-weight="600" fill="#133524">Scan to view live care history &amp; log watering</text>
  <text x="220" y="547" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#516559">देखभाल और सिंचाई रिकॉर्ड देखने के लिए स्कैन करें</text>
</svg>`;
}

export async function downloadSvgAsPng(
  svgMarkup: string,
  filename: string
): Promise<void> {
  const svgBlob = new Blob([svgMarkup], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not render SVG for PNG export.'));
      img.src = url;
    });
    const scale = 2; // 880x1160 crisp print resolution
    const canvas = document.createElement('canvas');
    canvas.width = 440 * scale;
    canvas.height = 580 * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = filename;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
