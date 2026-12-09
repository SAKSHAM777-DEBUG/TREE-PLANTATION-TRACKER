import { Check, Copy, Download, ImageDown, Printer, QrCode, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Tree, Zone } from '../types/tracker';
import { formatShortDate } from '../utils/dateUtils';
import {
  buildTreeScanUrl,
  buildWeatherproofTagSvg,
  downloadSvgAsPng,
  generateWeatherproofQrAssets,
} from '../utils/qrTagBuilder';

interface TreeQrTagModalProps {
  tree: Tree;
  zone?: Zone;
  onClose: () => void;
}

export function TreeQrTagModal({ tree, zone, onClose }: TreeQrTagModalProps) {
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const targetUrl = buildTreeScanUrl(tree.tag);

  useEffect(() => {
    let active = true;
    generateWeatherproofQrAssets(targetUrl)
      .then(({ svg, dataUrl }) => {
        if (active) {
          setQrSvg(svg);
          setQrDataUrl(dataUrl);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [targetUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDownloadBadgeSvg = () => {
    if (!qrSvg) return;
    const badgeSvg = buildWeatherproofTagSvg({ tree, zone, qrSvg });
    const blob = new Blob([badgeSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tree.tag}-weatherproof-qr-tag.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadBadgePng = async () => {
    if (!qrSvg || downloadingPng) return;
    setDownloadingPng(true);
    try {
      const badgeSvg = buildWeatherproofTagSvg({ tree, zone, qrSvg });
      await downloadSvgAsPng(badgeSvg, `${tree.tag}-weatherproof-qr-tag.png`);
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleCopyScanUrl = async () => {
    let copiedOk = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(targetUrl);
        copiedOk = true;
      }
    } catch {
      copiedOk = false;
    }

    if (!copiedOk && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = targetUrl;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copiedOk = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copiedOk = false;
      }
    }

    if (copiedOk) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[1px] p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xl max-w-md w-full overflow-hidden print:border-0 print:shadow-none print:max-w-sm print:mx-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] print:hidden">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <h2 id="qr-modal-title" className="text-base font-bold text-[var(--text-primary)]">
              Weatherproof Field QR Tag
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

        <div className="p-5 space-y-4 print:p-0">
          {/* Lamination Trim Guide Wrapper */}
          <div className="qr-tag-card rounded-2xl border border-dashed border-[#6E8275] p-2.5 bg-white">
            <div className="rounded-xl border-2 border-[#143825] bg-white overflow-hidden text-center">
              <div className="bg-[#133524] text-white px-4 pt-2 pb-2.5 text-left relative">
                {/* Lanyard / Zip-tie Grommet Punch Guide */}
                <div
                  className="mx-auto mb-1.5 h-3.5 w-3.5 rounded-full bg-white border-2 border-[#0B2217]"
                  title="5mm zip-tie / lanyard punch guide"
                  aria-hidden="true"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold tracking-wide">
                    GLA UNIVERSITY · ECO-CLUB
                  </div>
                  <div className="text-[10px] font-mono text-[#B5E8CB]">
                    ECC-H
                  </div>
                </div>
                <div className="text-[11px] text-[#B5E8CB]">
                  Weatherproof Tree Tag · 90 × 125 mm Pouch Spec
                </div>
              </div>

              <div className="px-5 py-4 space-y-2">
                <div className="font-mono text-xl font-bold text-[#11251A]">
                  {tree.tag}
                </div>
                <div className="text-xs font-semibold text-[#1E4330]">
                  {tree.species} ·{' '}
                  <span className="italic font-normal text-[#4E6156]">
                    {tree.botanical_name}
                  </span>
                </div>

                <div className="py-2 flex justify-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`High-recovery QR code linking to ${tree.tag}`}
                      className="h-44 w-44 rounded-lg border border-[#DCE5DE]"
                    />
                  ) : (
                    <div className="h-44 w-44 rounded-lg bg-[#F5F4F0]" />
                  )}
                </div>

                <div className="text-xs font-semibold text-[#233B2E]">
                  {zone?.name || 'GLA Campus'}
                </div>
                <div className="text-[11px] text-[#4E6156]">
                  {tree.location}
                </div>
                <div className="font-mono text-[11px] tabular-nums text-[#4E6156]">
                  Planted {formatShortDate(tree.planted_on)} · {tree.lat.toFixed(4)}°N,{' '}
                  {tree.lng.toFixed(4)}°E
                </div>

                <div className="pt-2 mt-2 border-t border-[#E2EAE4] space-y-0.5">
                  <div className="text-[11px] font-semibold text-[#133524]">
                    Scan to view live care history &amp; log watering
                  </div>
                  <div className="text-[11px] text-[#516559]">
                    देखभाल और सिंचाई रिकॉर्ड देखने के लिए स्कैन करें
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)] print:hidden">
            Generated with 30% outdoor error recovery (ECC-H), dashed lamination trim line, and top punch guide for zip-ties or aluminum plaques.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <button
              type="button"
              onClick={() => void handleCopyScanUrl()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Link Copied' : 'Copy Scan Link'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadBadgePng()}
                disabled={!qrSvg || downloadingPng}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <ImageDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{downloadingPng ? 'Exporting...' : 'PNG'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadBadgeSvg}
                disabled={!qrSvg}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>SVG Tag</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
