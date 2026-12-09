import { Download, Printer, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Tree, Zone } from '../types/tracker';
import { formatShortDate } from '../utils/dateUtils';

interface TreeQrTagModalProps {
  tree: Tree;
  zone?: Zone;
  onClose: () => void;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function TreeQrTagModal({ tree, zone, onClose }: TreeQrTagModalProps) {
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const targetUrl = `${window.location.origin}${window.location.pathname}#/trees/${encodeURIComponent(tree.tag)}`;

  useEffect(() => {
    let active = true;
    QRCode.toString(targetUrl, {
      type: 'svg',
      width: 180,
      margin: 1,
      color: { dark: '#14281D', light: '#FFFFFF' },
    })
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {});

    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#14281D', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [targetUrl]);

  const handleDownloadBadgeSvg = () => {
    if (!qrSvg) return;
    const safeTag = escapeXml(tree.tag);
    const safeSpecies = escapeXml(tree.species);
    const safeBotanical = escapeXml(tree.botanical_name);
    const safeZone = escapeXml(zone?.name || 'Campus');
    const safePlanted = escapeXml(formatShortDate(tree.planted_on));

    const badgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="470" viewBox="0 0 380 470">
      <rect width="380" height="470" rx="18" fill="#FFFFFF" stroke="#1B4332" stroke-width="4"/>
      <rect x="0" y="0" width="380" height="68" rx="14" fill="#133524"/>
      <text x="24" y="34" font-family="sans-serif" font-size="16" font-weight="700" fill="#FFFFFF">GLA UNIVERSITY · ECO-CLUB</text>
      <text x="24" y="54" font-family="sans-serif" font-size="11" fill="#A7E3BE">Canopy Campus Tree Tag</text>
      <text x="190" y="108" text-anchor="middle" font-family="monospace" font-size="22" font-weight="700" fill="#14281D">${safeTag}</text>
      <text x="190" y="132" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="600" fill="#234230">${safeSpecies} (${safeBotanical})</text>
      <g transform="translate(100, 154)">${qrSvg.replace(/<\?xml.*?\?>/, '')}</g>
      <text x="190" y="372" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#435349">${safeZone} · Planted ${safePlanted}</text>
      <text x="190" y="396" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#5C6B61">Scan to log watering, growth &amp; health updates</text>
      <circle cx="190" cy="436" r="10" fill="none" stroke="#1B4332" stroke-width="2"/>
    </svg>`;
    const blob = new Blob([badgeSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tree.tag}-qr-tag.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[1px] p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xl max-w-md w-full overflow-hidden print:border-0 print:shadow-none print:max-w-sm print:mx-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] print:hidden">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <h2 id="qr-modal-title" className="text-base font-bold text-[var(--text-primary)]">
              Printable Field QR Tag
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border-2 border-[#1B4332] bg-white overflow-hidden text-center shadow-sm">
            <div className="bg-[#133524] text-white px-4 py-2.5 text-left">
              <div className="text-xs font-bold tracking-wide">
                GLA UNIVERSITY · ECO-CLUB
              </div>
              <div className="text-[11px] text-[#A7E3BE]">
                Campus Tree Identification Tag
              </div>
            </div>

            <div className="p-5 space-y-2">
              <div className="font-mono text-xl font-bold text-[#14281D]">
                {tree.tag}
              </div>
              <div className="text-xs font-medium text-[#234230]">
                {tree.species} ·{' '}
                <span className="italic text-[#5C6B61]">
                  {tree.botanical_name}
                </span>
              </div>

              <div className="py-2 flex justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR code linking to ${tree.tag}`}
                    className="h-44 w-44 rounded-lg border border-[#ECEEE9]"
                  />
                ) : (
                  <div className="h-44 w-44 rounded-lg bg-[#F5F4F0] animate-pulse" />
                )}
              </div>

              <div className="text-xs text-[#435349]">
                {zone?.name || 'Campus'} · Planted {formatShortDate(tree.planted_on)}
              </div>
              <div className="text-[11px] text-[#5C6B61]">
                Scan during field rounds to record care visits &amp; growth
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadBadgeSvg}
              disabled={!qrSvg}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download SVG Tag</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
