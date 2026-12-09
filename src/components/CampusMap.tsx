import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Compass,
  Layers,
  Map as MapIcon,
  Maximize2,
  Satellite,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GLA_CAMPUS_BOUNDS, GLA_CAMPUS_CENTER } from '../data/seedData';
import { SurvivalStatus, Tree, Zone } from '../types/tracker';

interface CampusMapProps {
  zones: Zone[];
  trees: Tree[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  highlightedTreeId: string | null;
  onHighlightTree: (treeId: string | null) => void;
  onOpenTree: (treeId: string) => void;
}

type MapLayerMode = 'satellite' | 'street' | 'schematic';

const PIN_STYLES: Record<
  SurvivalStatus,
  {
    fill: string;
    stroke: string;
    ring: string;
    label: string;
    glyph: string;
  }
> = {
  Healthy: {
    fill: '#16A34A',
    stroke: '#FFFFFF',
    ring: '#DCFCE7',
    label: 'Healthy',
    glyph: '✓',
  },
  'Needs Attention': {
    fill: '#D97706',
    stroke: '#FFFFFF',
    ring: '#FEF3C7',
    label: 'Needs Attention',
    glyph: '!',
  },
  Critical: {
    fill: '#DC2626',
    stroke: '#FFFFFF',
    ring: '#FEE2E2',
    label: 'Critical',
    glyph: '✕',
  },
  'Deceased / Removed': {
    fill: '#64748B',
    stroke: '#FFFFFF',
    ring: '#E2E8F0',
    label: 'Deceased / Removed',
    glyph: '—',
  },
};

function createTreeMarkerIcon(
  tree: Tree,
  isHighlighted: boolean
): L.DivIcon {
  const style = PIN_STYLES[tree.status];
  const isDeceased = tree.status === 'Deceased / Removed';
  const shortTag = tree.tag.replace(/^GLA-/, '');
  const size = isHighlighted ? 30 : 24;

  const html = `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);cursor:pointer;opacity:${
      isDeceased ? '0.78' : '1'
    };">
      <div style="
        width:${size}px;
        height:${size}px;
        border-radius:9999px;
        background:${style.fill};
        border:${isHighlighted ? '3px solid #13251b' : '2.5px solid #ffffff'};
        box-shadow:0 2px 8px rgba(0,0,0,0.42);
        display:flex;
        align-items:center;
        justify-content:center;
        color:#ffffff;
        font-weight:800;
        font-size:${isHighlighted ? '13px' : '11px'};
        font-family:'Plus Jakarta Sans',sans-serif;
        transition:transform 150ms ease;
      ">${style.glyph}</div>
      <div style="
        margin-top:3px;
        padding:1px 6px;
        border-radius:5px;
        background:rgba(15,28,21,0.9);
        color:#ffffff;
        border:1px solid ${isHighlighted ? '#34d399' : 'rgba(255,255,255,0.28)'};
        font-family:'JetBrains Mono',monospace;
        font-size:10px;
        font-weight:600;
        white-space:nowrap;
        box-shadow:0 1px 4px rgba(0,0,0,0.35);
      ">${shortTag}</div>
    </div>
  `;

  return L.divIcon({
    className: 'gla-tree-divicon',
    html,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export function CampusMap({
  zones,
  trees,
  selectedZoneId,
  onSelectZone,
  highlightedTreeId,
  onHighlightTree,
  onOpenTree,
}: CampusMapProps) {
  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [zoom, setZoom] = useState(1);
  const [tileNotice, setTileNotice] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const baseTileLayerRef = useRef<L.TileLayer | null>(null);
  const zoneLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const markerLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, { marker: L.Marker; tree: Tree }>>(new Map());
  const highlightedIdRef = useRef<string | null>(highlightedTreeId);
  highlightedIdRef.current = highlightedTreeId;

  const onOpenTreeRef = useRef(onOpenTree);
  const onHighlightTreeRef = useRef(onHighlightTree);
  const onSelectZoneRef = useRef(onSelectZone);
  onOpenTreeRef.current = onOpenTree;
  onHighlightTreeRef.current = onHighlightTree;
  onSelectZoneRef.current = onSelectZone;

  // Initialize Leaflet map when in satellite or street mode
  useEffect(() => {
    if (layerMode === 'schematic') {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        baseTileLayerRef.current = null;
        zoneLayerGroupRef.current = null;
        markerLayerGroupRef.current = null;
        markersByIdRef.current.clear();
      }
      return;
    }

    if (!mapContainerRef.current || leafletMapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [GLA_CAMPUS_CENTER.lat, GLA_CAMPUS_CENTER.lng],
      zoom: 17,
      minZoom: 15,
      maxZoom: 20,
      zoomControl: false,
      attributionControl: true,
    });

    const zoneGroup = L.layerGroup().addTo(map);
    const markerGroup = L.layerGroup().addTo(map);

    leafletMapRef.current = map;
    zoneLayerGroupRef.current = zoneGroup;
    markerLayerGroupRef.current = markerGroup;

    // Ensure proper layout after mount
    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      map.remove();
      leafletMapRef.current = null;
      baseTileLayerRef.current = null;
      zoneLayerGroupRef.current = null;
      markerLayerGroupRef.current = null;
      markersByIdRef.current.clear();
    };
  }, [layerMode]);

  // Swap Satellite vs Street tile layers
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || layerMode === 'schematic') return;

    if (baseTileLayerRef.current) {
      map.removeLayer(baseTileLayerRef.current);
      baseTileLayerRef.current = null;
    }

    setTileNotice(false);
    let errorCount = 0;

    const tileUrl =
      layerMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const attribution =
      layerMode === 'satellite'
        ? 'Tiles © Esri — GLA University, Mathura'
        : '© OpenStreetMap contributors';

    const tileLayer = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 20,
      maxNativeZoom: layerMode === 'satellite' ? 19 : 19,
    });

    tileLayer.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 4) {
        setTileNotice(true);
      }
    });

    tileLayer.addTo(map);
    baseTileLayerRef.current = tileLayer;
  }, [layerMode]);

  // Render campus zone outlines on Leaflet map
  useEffect(() => {
    const zoneGroup = zoneLayerGroupRef.current;
    if (!zoneGroup || layerMode === 'schematic') return;

    zoneGroup.clearLayers();
    zones.forEach((zone) => {
      const isSelected = selectedZoneId === zone.id;
      const rect = L.rectangle(zone.bounds, {
        color: isSelected ? '#34d399' : '#e2e8f0',
        weight: isSelected ? 2.5 : 1.5,
        dashArray: isSelected ? undefined : '5 5',
        fillColor: isSelected ? '#10b981' : '#14532d',
        fillOpacity: isSelected ? 0.16 : 0.08,
      });

      rect.bindTooltip(`${zone.name} (${zone.code})`, {
        direction: 'center',
        className: 'gla-zone-tooltip',
        sticky: false,
      });

      rect.on('click', () => {
        onSelectZoneRef.current(
          selectedZoneId === zone.id ? 'all' : zone.id
        );
      });

      rect.addTo(zoneGroup);
    });
  }, [zones, selectedZoneId, layerMode]);

  // Render status-coded tree markers on Leaflet map (only rebuild when tree list or layer changes)
  useEffect(() => {
    const markerGroup = markerLayerGroupRef.current;
    if (!markerGroup || layerMode === 'schematic') return;

    markerGroup.clearLayers();
    markersByIdRef.current.clear();

    trees.forEach((tree) => {
      const isHighlighted = highlightedIdRef.current === tree.id;
      const marker = L.marker([tree.lat, tree.lng], {
        icon: createTreeMarkerIcon(tree, isHighlighted),
        zIndexOffset: isHighlighted ? 500 : 100,
      });

      marker.on('mouseover', () => onHighlightTreeRef.current(tree.id));
      marker.on('mouseout', () => onHighlightTreeRef.current(null));
      marker.on('click', () => onOpenTreeRef.current(tree.id));
      marker.addTo(markerGroup);
      markersByIdRef.current.set(tree.id, { marker, tree });
    });
  }, [trees, layerMode]);

  // Update highlighted marker icon & z-index in place without destroying markers
  useEffect(() => {
    if (layerMode === 'schematic') return;
    markersByIdRef.current.forEach(({ marker, tree }, id) => {
      const isHighlighted = highlightedTreeId === id;
      marker.setIcon(createTreeMarkerIcon(tree, isHighlighted));
      marker.setZIndexOffset(isHighlighted ? 500 : 100);
    });
  }, [highlightedTreeId, layerMode]);

  // Pan/zoom map smoothly when selectedZoneId changes
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || layerMode === 'schematic') return;

    if (selectedZoneId === 'all') {
      map.fitBounds(GLA_CAMPUS_BOUNDS, { padding: [28, 28], maxZoom: 17 });
    } else {
      const zone = zones.find((z) => z.id === selectedZoneId);
      if (zone) {
        map.fitBounds(zone.bounds, { padding: [36, 36], maxZoom: 18 });
      }
    }
  }, [selectedZoneId, zones, layerMode]);

  const handleZoomIn = () => {
    if (layerMode === 'schematic') {
      setZoom((z) => Math.min(1.6, Number((z + 0.2).toFixed(2))));
    } else {
      leafletMapRef.current?.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (layerMode === 'schematic') {
      setZoom((z) => Math.max(0.8, Number((z - 0.2).toFixed(2))));
    } else {
      leafletMapRef.current?.zoomOut();
    }
  };

  const handleResetView = () => {
    if (layerMode === 'schematic') {
      setZoom(1);
    } else if (leafletMapRef.current) {
      if (selectedZoneId === 'all') {
        leafletMapRef.current.fitBounds(GLA_CAMPUS_BOUNDS, {
          padding: [28, 28],
          maxZoom: 17,
        });
      } else {
        const z = zones.find((item) => item.id === selectedZoneId);
        if (z) {
          leafletMapRef.current.fitBounds(z.bounds, {
            padding: [36, 36],
            maxZoom: 18,
          });
        }
      }
    }
  };

  const hoveredTree = trees.find((t) => t.id === highlightedTreeId) || null;
  const hoveredZone = hoveredTree
    ? zones.find((z) => z.id === hoveredTree.zone_id)
    : null;

  return (
    <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs overflow-hidden">
      {/* Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)]">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            GLA University Campus Map · Mathura
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            17th KM Stone, NH-19 Chaumuhan · Click a block or tree pin to inspect ({trees.length} shown)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Layer Mode Switcher */}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]"
            role="group"
            aria-label="Campus map view mode"
          >
            <button
              type="button"
              onClick={() => setLayerMode('satellite')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                layerMode === 'satellite'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Satellite className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Satellite</span>
            </button>
            <button
              type="button"
              onClick={() => setLayerMode('street')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                layerMode === 'street'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Street</span>
            </button>
            <button
              type="button"
              onClick={() => setLayerMode('schematic')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                layerMode === 'schematic'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Masterplan</span>
            </button>
          </div>

          {/* Zoom & Fit Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="Zoom out campus map"
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            {layerMode === 'schematic' && (
              <span className="px-2 text-xs sm:text-sm font-mono tabular-nums text-[var(--text-secondary)]">
                {Math.round(zoom * 100)}%
              </span>
            )}
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="Zoom in campus map"
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset map view to full GLA campus"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Full Campus</span>
            </button>
          </div>
        </div>
      </div>

      {/* Campus Zone Quick-Jump Filter Strip */}
      <div className="flex items-center gap-2 px-5 py-2.5 bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] overflow-x-auto">
        <button
          type="button"
          onClick={() => onSelectZone('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            selectedZoneId === 'all'
              ? 'bg-[var(--accent-primary)] text-white'
              : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
          }`}
        >
          All Campus ({trees.length})
        </button>
        {zones.map((z) => {
          const isSelected = selectedZoneId === z.id;
          return (
            <button
              key={z.id}
              type="button"
              onClick={() => onSelectZone(isSelected ? 'all' : z.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                isSelected
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              {z.code} · {z.name}
            </button>
          );
        })}
      </div>

      {/* Map Viewport */}
      <div className="relative">
        {layerMode !== 'schematic' ? (
          <div className="relative">
            <div
              ref={mapContainerRef}
              className="w-full h-[380px] sm:h-[460px] z-0"
              aria-label="Interactive satellite and street map of GLA University Mathura tree locations"
            />
            {tileNotice && (
              <div className="absolute top-3 right-3 z-20 flex items-center gap-2 rounded-xl bg-[var(--bg-surface)]/95 border border-amber-400 px-3 py-2 text-xs text-[var(--text-primary)] shadow-md">
                <span>Map imagery slow or offline?</span>
                <button
                  type="button"
                  onClick={() => setLayerMode('schematic')}
                  className="font-semibold text-[var(--accent-text)] underline whitespace-nowrap"
                >
                  Open Masterplan
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            className="relative overflow-auto max-h-[460px]"
            style={{ backgroundColor: 'var(--map-bg)' }}
          >
            <div
              className="transition-transform duration-200 origin-top-left"
              style={{
                width: `${zoom * 100}%`,
                minWidth: '680px',
              }}
            >
              <svg
                viewBox="0 0 1000 540"
                className="w-full h-auto block select-none"
                role="img"
                aria-label="GLA University campus masterplan map"
              >
                <defs>
                  <pattern
                    id="campusGrid"
                    width="40"
                    height="40"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 40 0 L 0 0 0 40"
                      fill="none"
                      stroke="var(--map-grid)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>

                <rect width="1000" height="540" fill="var(--map-bg)" />
                <rect width="1000" height="540" fill="url(#campusGrid)" />

                {/* NH-19 Highway Strip along West Edge */}
                <rect x="0" y="0" width="22" height="540" fill="var(--map-road)" />
                <text
                  x="13"
                  y="270"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--text-muted)"
                  transform="rotate(-90 13 270)"
                >
                  NH-19 MATHURA–DELHI HIGHWAY (CHAUMUHAN)
                </text>

                {/* Main Campus Spine Road & Cross Avenues */}
                <path
                  d="M 22 250 L 965 250"
                  stroke="var(--map-road)"
                  strokeWidth="22"
                  strokeLinecap="round"
                />
                <path
                  d="M 265 36 L 265 504"
                  stroke="var(--map-road)"
                  strokeWidth="16"
                  strokeLinecap="round"
                />
                <path
                  d="M 575 36 L 575 504"
                  stroke="var(--map-road)"
                  strokeWidth="16"
                  strokeLinecap="round"
                />
                <path
                  d="M 22 250 L 965 250"
                  stroke="var(--border-strong)"
                  strokeWidth="2"
                  strokeDasharray="8 8"
                />

                {/* Campus Zone Sectors */}
                {zones.map((zone) => {
                  const x = (zone.map_layout.x / 100) * 1000;
                  const y = (zone.map_layout.y / 100) * 540;
                  const w = (zone.map_layout.w / 100) * 1000;
                  const h = (zone.map_layout.h / 100) * 540;
                  const isSelected = selectedZoneId === zone.id;
                  const zoneTreeCount = trees.filter(
                    (t) => t.zone_id === zone.id
                  ).length;

                  return (
                    <g
                      key={zone.id}
                      onClick={() =>
                        onSelectZone(selectedZoneId === zone.id ? 'all' : zone.id)
                      }
                      className="cursor-pointer"
                    >
                      <rect
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        rx={14}
                        fill={
                          isSelected ? 'var(--map-zone-active)' : 'var(--map-zone)'
                        }
                        stroke={
                          isSelected
                            ? 'var(--accent-primary)'
                            : 'var(--map-zone-stroke)'
                        }
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <text
                        x={x + 14}
                        y={y + 24}
                        fontSize="13.5"
                        fontWeight="700"
                        fill="var(--map-zone-label)"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {zone.name}
                      </text>
                      <text
                        x={x + 14}
                        y={y + 42}
                        fontSize="11"
                        fill="var(--text-muted)"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {zone.code} · {zoneTreeCount}{' '}
                        {zoneTreeCount === 1 ? 'tree' : 'trees'}
                      </text>
                    </g>
                  );
                })}

                {/* Compass Indicator */}
                <g transform="translate(952, 36)">
                  <circle
                    cx="0"
                    cy="0"
                    r="17"
                    fill="var(--bg-surface)"
                    stroke="var(--border-strong)"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill="var(--accent-text)"
                  >
                    N
                  </text>
                </g>

                {/* Tree Pins */}
                {trees.map((tree) => {
                  const cx = (tree.map_x / 100) * 1000;
                  const cy = (tree.map_y / 100) * 540;
                  const style = PIN_STYLES[tree.status];
                  const isHighlighted = highlightedTreeId === tree.id;
                  const isDeceased = tree.status === 'Deceased / Removed';

                  return (
                    <g
                      key={tree.id}
                      transform={`translate(${cx}, ${cy})`}
                      onMouseEnter={() => onHighlightTree(tree.id)}
                      onMouseLeave={() => onHighlightTree(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTree(tree.id);
                      }}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-label={`${tree.tag} (${tree.species}) — ${tree.status}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenTree(tree.id);
                        }
                      }}
                    >
                      <circle
                        cx="0"
                        cy="0"
                        r={isHighlighted ? 19 : 14}
                        fill={style.ring}
                        opacity={isDeceased ? 0.55 : 0.85}
                      />
                      <circle
                        cx="0"
                        cy="0"
                        r={isHighlighted ? 11 : 9}
                        fill={style.fill}
                        stroke={isHighlighted ? '#14281D' : style.stroke}
                        strokeWidth={isHighlighted ? 2.5 : 2}
                        opacity={isDeceased ? 0.75 : 1}
                      />
                      {tree.status === 'Healthy' && (
                        <path
                          d="M -3.5 0.5 L -1 3 L 4 -2.5"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {tree.status === 'Needs Attention' && (
                        <path
                          d="M 0 -3.5 L 0 1 M 0 3.2 L 0 3.6"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      )}
                      {tree.status === 'Critical' && (
                        <path
                          d="M -2.8 -2.8 L 2.8 2.8 M 2.8 -2.8 L -2.8 2.8"
                          stroke="#FFFFFF"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      )}
                      {tree.status === 'Deceased / Removed' && (
                        <line
                          x1="-3.5"
                          y1="0"
                          x2="3.5"
                          y2="0"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      )}

                      <rect
                        x="-44"
                        y="13"
                        width="88"
                        height="18"
                        rx="4"
                        fill="var(--bg-surface)"
                        fillOpacity="0.95"
                        stroke={
                          isHighlighted
                            ? 'var(--accent-primary)'
                            : 'var(--border-strong)'
                        }
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="25.5"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                        fill={
                          isDeceased
                            ? 'var(--text-muted)'
                            : 'var(--text-primary)'
                        }
                      >
                        {tree.tag.replace('GLA-', '')}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}

        {/* Floating Quick Inspection Card on Pin Hover */}
        {hoveredTree && (
          <div className="absolute bottom-3 left-3 z-20 max-w-xs bg-[var(--bg-surface)]/95 backdrop-blur-xs border border-[var(--border-strong)] rounded-xl shadow-lg px-3.5 py-2.5 pointer-events-none">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                {hoveredTree.tag}
              </span>
              <span className="text-xs font-semibold text-[var(--accent-text)]">
                {hoveredTree.status}
              </span>
            </div>
            <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] mt-0.5">
              {hoveredTree.species} · {hoveredZone?.name}
            </p>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {hoveredTree.location}
            </p>
            <p className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5 tabular-nums">
              {hoveredTree.lat.toFixed(5)}° N, {hoveredTree.lng.toFixed(5)}° E
            </p>
          </div>
        )}
      </div>

      {/* Legend Bar (Color + Icon + Text) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-[var(--bg-surface-subtle)] border-t border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            Healthy
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle
              className="h-4 w-4 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            Needs Attention
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-red-800 dark:text-red-300">
            <AlertOctagon
              className="h-4 w-4 text-red-600 dark:text-red-400"
              aria-hidden="true"
            />
            Critical
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
            <Ban
              className="h-4 w-4 text-slate-500 dark:text-slate-400"
              aria-hidden="true"
            />
            Deceased / Removed
          </span>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] font-mono tabular-nums">
          <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          <span>27.6061° N, 77.5944° E · GLA Mathura (110 Acres)</span>
        </div>
      </div>
    </div>
  );
}
