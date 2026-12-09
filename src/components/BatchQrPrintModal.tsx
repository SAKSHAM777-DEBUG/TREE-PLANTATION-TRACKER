import { CheckSquare, Printer, QrCode, Square, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { Tree, Zone } from '../types/tracker';
import { formatShortDate } from '../utils/dateUtils';
import { buildTreeScanUrl } from '../utils/qrTagBuilder';

interface BatchQrPrintModalProps {
  trees: Tree[];
  zones: Zone[];
  initialSelectedIds?: string[];
  onClose: () => void;
}

type SheetLayout = '4-up' | '2-up';

export function BatchQrPrintModal({
  trees,
  zones,
  initialSelectedIds,
  onClose,
}: BatchQrPrintModalProps) {
  const activeTrees = useMemo(
    () => trees.filter((t) => t.status !== 'Deceased / Removed'),
    [trees]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (initialSelectedIds && initialSelectedIds.length > 0) {
      return initialSelectedIds;
    }
    return activeTrees.map((t) => t.id);
  });

  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [layout, setLayout] = useState<SheetLayout>('4-up');
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState(false);

  const visiblePool = useMemo(() => {
    if (zoneFilter === 'all') return activeTrees;
    return activeTrees.filter((t) => t.zone_id === zoneFilter);
  }, [activeTrees, zoneFilter]);

  const selectedTrees = useMemo(
    () => activeTrees.filter((t) => selectedIds.includes(t.id)),
    [activeTrees, selectedIds]
  );

  useEffect(() => {
    let cancelled = false;
    const missing = selectedTrees.filter((t) => !qrMap[t.id]);
    if (missing.length === 0) {
      setGenerating(false);
      return;
    }

    setGenerating(true);
    Promise.all(
      missing.map(async (tree) => {
        const url = buildTreeScanUrl(tree.tag);
        const dataUrl = await QRCode.toDataURL(url, {
          width: 320,
          margin: 1,
          errorCorrectionLevel: 'H',
          color: { dark: '#11251A', light: '#FFFFFF' },
        });
        return [tree.id, dataUrl] as const;
      })
    )
      .then((pairs) => {
        if (cancelled) return;
        setQrMap((prev) => {
          const next = { ...prev };
          for (const [id, dataUrl] of pairs) {
            next[id] = dataUrl;
          }
          return next;
        });
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedTrees, qrMap]);

  const toggleTree = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllVisible = () => {
    const visibleIds = visiblePool.map((t) => t.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const clearVisible = () => {
    const visibleSet = new Set(visiblePool.map((t) => t.id));
    setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const getZoneName = (zoneId: string) =>
    zones.find((z) => z.id === zoneId)?.name || 'GLA Campus';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[1px] p-4 print:static print:inset-auto print:block print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-qr-title"
      onClick={onClose}
    >
      {/* Interactive Screen Configuration Modal */}
      <div
        className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden print:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="h-5 w-5 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="batch-qr-title" className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                Print Weatherproof Campus QR Tag Sheet
              </h2>
              <p className="text-xs text-[var(--text-muted)] truncate">
                High-recovery (ECC-H) outdoor QR plaques linking directly to each tree’s live care history.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close batch QR print modal"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter trees by campus zone"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs sm:text-sm font-medium text-[var(--text-primary)]"
            >
              <option value="all">All Campus Zones ({activeTrees.length})</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} ({z.code})
                </option>
              ))}
            </select>

            <div
              className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
              role="group"
              aria-label="Print sheet layout"
            >
              <button
                type="button"
                onClick={() => setLayout('4-up')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  layout === '4-up'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                4-up Lanyard Tags
              </button>
              <button
                type="button"
                onClick={() => setLayout('2-up')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  layout === '2-up'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                2-up Field Plaques
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showCutGuides}
                onChange={(e) => setShowCutGuides(e.target.checked)}
                className="rounded border-[var(--border-strong)] text-[var(--accent-primary)]"
              />
              <span>Lamination trim &amp; punch guides</span>
            </label>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={selectAllVisible}
              className="font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap"
            >
              Select all shown
            </button>
            <span className="text-[var(--text-muted)]">·</span>
            <button
              type="button"
              onClick={clearVisible}
              className="font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              Clear shown
            </button>
          </div>
        </div>

        {/* Two-pane body: Tree checklist + Live Preview */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] overflow-y-auto p-4 space-y-1.5 max-h-56 lg:max-h-none">
            <div className="text-xs font-semibold text-[var(--text-muted)] pb-1.5">
              Selected {selectedTrees.length} of {activeTrees.length} active trees
            </div>
            {visiblePool.map((tree) => {
              const checked = selectedIds.includes(tree.id);
              return (
                <button
                  key={tree.id}
                  type="button"
                  onClick={() => toggleTree(tree.id)}
                  className={`w-full flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                    checked
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]/50'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="h-4 w-4 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
                  ) : (
                    <Square className="h-4 w-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-[var(--text-primary)] truncate">
                      {tree.tag}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {tree.species} · {getZoneName(tree.zone_id)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 overflow-y-auto p-4 sm:p-5 bg-[var(--bg-canvas)]">
            {selectedTrees.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2">
                <QrCode className="h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Select at least one tree to preview QR tags
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Each weatherproof tag links directly to that tree’s care &amp; growth history.
                </p>
              </div>
            ) : (
              <div
                className={`grid gap-4 ${
                  layout === '4-up'
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1'
                }`}
              >
                {selectedTrees.map((tree) => (
                  <div
                    key={tree.id}
                    className={`rounded-2xl bg-white ${
                      showCutGuides
                        ? 'border border-dashed border-[#6E8275] p-2'
                        : 'p-0'
                    }`}
                  >
                    <div className="rounded-xl border-2 border-[#143825] bg-white overflow-hidden text-center">
                      <div className="bg-[#133524] text-white px-3.5 py-2 text-left">
                        {showCutGuides && (
                          <div
                            className="mx-auto mb-1 h-3 w-3 rounded-full bg-white border-2 border-[#0B2217]"
                            aria-hidden="true"
                          />
                        )}
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold tracking-wide">
                          <span>GLA UNIVERSITY · ECO-CLUB</span>
                          <span className="font-mono text-[#B5E8CB]">ECC-H</span>
                        </div>
                      </div>

                      <div
                        className={`${
                          layout === '4-up' ? 'p-3.5 space-y-1.5' : 'p-5 space-y-2'
                        }`}
                      >
                        <div
                          className={`font-mono font-bold text-[#11251A] ${
                            layout === '4-up' ? 'text-base' : 'text-xl'
                          }`}
                        >
                          {tree.tag}
                        </div>
                        <div className="text-xs font-semibold text-[#1E4330]">
                          {tree.species} ·{' '}
                          <span className="italic font-normal text-[#4E6156]">
                            {tree.botanical_name}
                          </span>
                        </div>

                        <div className="py-1.5 flex justify-center">
                          {qrMap[tree.id] ? (
                            <img
                              src={qrMap[tree.id]}
                              alt={`QR code for ${tree.tag}`}
                              className={`${
                                layout === '4-up' ? 'h-32 w-32' : 'h-44 w-44'
                              } rounded-md border border-[#DCE5DE]`}
                            />
                          ) : (
                            <div
                              className={`${
                                layout === '4-up' ? 'h-32 w-32' : 'h-44 w-44'
                              } rounded-md bg-[#F1F3EF]`}
                            />
                          )}
                        </div>

                        <div className="text-[11px] font-semibold text-[#233B2E] truncate">
                          {getZoneName(tree.zone_id)}
                        </div>
                        <div className="text-[11px] text-[#4E6156] truncate">
                          {tree.location}
                        </div>
                        <div className="font-mono text-[10px] tabular-nums text-[#4E6156]">
                          {formatShortDate(tree.planted_on)} · {tree.lat.toFixed(4)}°N,{' '}
                          {tree.lng.toFixed(4)}°E
                        </div>
                        <div className="pt-1.5 mt-1 border-t border-[#E2EAE4] text-[10px] font-semibold text-[#133524]">
                          Scan for live care history · देखभाल इतिहास देखें
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-muted)]">
            Recommended: Print on 180–250 GSM paper, punch at top circle, and heat-laminate in 125-micron waterproof pouches.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={selectedTrees.length === 0 || generating}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>
                {generating
                  ? 'Preparing QR Sheet...'
                  : `Print ${selectedTrees.length} Weatherproof Tag${selectedTrees.length === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated A4 Print-Only Sheet */}
      <div
        className={`hidden print:grid bg-white text-[#11251A] w-full ${
          layout === '4-up' ? 'grid-cols-2 gap-4' : 'grid-cols-1 gap-6'
        }`}
      >
        {selectedTrees.map((tree) => (
          <div
            key={`print-${tree.id}`}
            className={`qr-tag-card rounded-2xl bg-white ${
              showCutGuides
                ? 'border border-dashed border-[#6E8275] p-2'
                : 'p-0'
            }`}
          >
            <div className="rounded-xl border-2 border-[#143825] bg-white overflow-hidden text-center">
              <div className="bg-[#133524] text-white px-4 py-2 text-left">
                {showCutGuides && (
                  <div className="mx-auto mb-1 h-3.5 w-3.5 rounded-full bg-white border-2 border-[#0B2217]" />
                )}
                <div className="flex items-center justify-between text-xs font-bold tracking-wide">
                  <span>GLA UNIVERSITY · ECO-CLUB</span>
                  <span className="font-mono text-[#B5E8CB]">ECC-H</span>
                </div>
              </div>
              <div className={layout === '4-up' ? 'p-3.5 space-y-1.5' : 'p-6 space-y-2.5'}>
                <div
                  className={`font-mono font-bold text-[#11251A] ${
                    layout === '4-up' ? 'text-lg' : 'text-2xl'
                  }`}
                >
                  {tree.tag}
                </div>
                <div className="text-xs font-semibold text-[#1E4330]">
                  {tree.species} ·{' '}
                  <span className="italic font-normal text-[#4E6156]">
                    {tree.botanical_name}
                  </span>
                </div>
                <div className="py-1.5 flex justify-center">
                  {qrMap[tree.id] && (
                    <img
                      src={qrMap[tree.id]}
                      alt={`QR code for ${tree.tag}`}
                      className={layout === '4-up' ? 'h-36 w-36' : 'h-52 w-52'}
                    />
                  )}
                </div>
                <div className="text-xs font-semibold text-[#233B2E]">
                  {getZoneName(tree.zone_id)}
                </div>
                <div className="text-[11px] text-[#4E6156]">{tree.location}</div>
                <div className="font-mono text-[11px] tabular-nums text-[#4E6156]">
                  Planted {formatShortDate(tree.planted_on)} · {tree.lat.toFixed(4)}°N,{' '}
                  {tree.lng.toFixed(4)}°E
                </div>
                <div className="pt-1.5 mt-1 border-t border-[#E2EAE4] text-[11px] font-semibold text-[#133524]">
                  Scan for live care history · देखभाल और सिंचाई रिकॉर्ड देखें
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
