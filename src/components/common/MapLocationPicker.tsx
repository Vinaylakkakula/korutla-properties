import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, LocateFixed, MapPin, Search, X } from 'lucide-react';
import Button from '../ui/Button';

export interface PickedLocation {
  lat: number;
  lng: number;
  address: string;
  areaName?: string;
}

interface MapLocationPickerProps {
  lat?: number;
  lng?: number;
  address?: string;
  onChange: (location: PickedLocation) => void;
  onClear?: () => void;
  defaultCenter?: { lat: number; lng: number };
  heightClass?: string;
}

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    neighbourhood?: string;
    suburb?: string;
    village?: string;
    town?: string;
    city?: string;
    county?: string;
    state_district?: string;
    state?: string;
  };
}

const KORUTLA_CENTER = { lat: 18.8208, lng: 78.7118 };

function createPinIcon() {
  return L.divIcon({
    className: 'kp-map-pin',
    html: `<div style="width:28px;height:28px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#183D34;border:3px solid #B79A68;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });
}

function formatShortAddress(data: NominatimResult): { address: string; areaName?: string } {
  const addr = data.address ?? {};
  const areaName = addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city;
  const parts = [
    addr.neighbourhood || addr.suburb,
    addr.village || addr.town || addr.city,
    addr.state_district || addr.county,
    addr.state,
  ].filter(Boolean);
  const unique = Array.from(new Set(parts));
  return {
    address: unique.length > 0 ? unique.join(', ') : data.display_name,
    areaName,
  };
}

export const MapLocationPicker: React.FC<MapLocationPickerProps> = ({
  lat,
  lng,
  address,
  onChange,
  onClear,
  defaultCenter = KORUTLA_CENTER,
  heightClass = 'h-60',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [lookupError, setLookupError] = useState('');

  const hasCoords = typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng);

  const reverseGeocode = async (nextLat: number, nextLng: number) => {
    const roundedLat = Number(nextLat.toFixed(6));
    const roundedLng = Number(nextLng.toFixed(6));
    // Emit coordinates immediately so selection always works even if reverse lookup is slow.
    onChangeRef.current({
      lat: roundedLat,
      lng: roundedLng,
      address: `${roundedLat}, ${roundedLng}`,
    });
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${roundedLat}&lon=${roundedLng}&zoom=16&addressdetails=1`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as NominatimResult;
      if (data?.display_name) {
        const formatted = formatShortAddress(data);
        onChangeRef.current({
          lat: roundedLat,
          lng: roundedLng,
          address: formatted.address,
          areaName: formatted.areaName,
        });
      }
    } catch {
      // Keep coordinate fallback if reverse geocoding fails.
    }
  };

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initialLat = hasCoords ? (lat as number) : defaultCenter.lat;
    const initialLng = hasCoords ? (lng as number) : defaultCenter.lng;

    const map = L.map(el, {
      center: [initialLat, initialLng],
      zoom: hasCoords ? 15 : 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const placeMarker = (nextLat: number, nextLng: number, shouldGeocode: boolean) => {
      if (!markerRef.current) {
        const m = L.marker([nextLat, nextLng], { draggable: true, icon: createPinIcon() }).addTo(map);
        m.on('dragend', () => {
          const pos = m.getLatLng();
          setResults([]);
          void reverseGeocode(pos.lat, pos.lng);
        });
        markerRef.current = m;
      } else {
        markerRef.current.setLatLng([nextLat, nextLng]);
      }
      if (shouldGeocode) {
        void reverseGeocode(nextLat, nextLng);
      }
    };

    if (hasCoords) {
      placeMarker(initialLat, initialLng, false);
    }

    map.on('click', (ev: L.LeafletMouseEvent) => {
      setLookupError('');
      setResults([]);
      placeMarker(ev.latlng.lat, ev.latlng.lng, true);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Sync external lat/lng changes (including clear)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (hasCoords) {
      const nextLat = lat as number;
      const nextLng = lng as number;
      if (!markerRef.current) {
        const m = L.marker([nextLat, nextLng], { draggable: true, icon: createPinIcon() }).addTo(map);
        m.on('dragend', () => {
          const pos = m.getLatLng();
          setResults([]);
          void reverseGeocode(pos.lat, pos.lng);
        });
        markerRef.current = m;
      } else {
        markerRef.current.setLatLng([nextLat, nextLng]);
      }
    } else if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
  }, [hasCoords, lat, lng]);

  const selectSearchResult = (item: NominatimResult) => {
    const nextLat = Number(Number(item.lat).toFixed(6));
    const nextLng = Number(Number(item.lon).toFixed(6));
    const formatted = formatShortAddress(item);
    setResults([]);
    setLookupError('');
    mapRef.current?.setView([nextLat, nextLng], 15, { animate: true });
    onChange({
      lat: nextLat,
      lng: nextLng,
      address: formatted.address,
      areaName: formatted.areaName,
    });
  };

  const handleSearch = async () => {
    const q = query.trim();
    if (q.length < 2 || searching) return;
    setLookupError('');
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=in&q=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as NominatimResult[];
      if (!data.length) {
        setResults([]);
        setLookupError('No matching location found. Try clicking directly on the map.');
      } else if (data.length === 1) {
        selectSearchResult(data[0]);
      } else {
        setResults(data);
      }
    } catch {
      setLookupError('Could not search right now. You can click directly on the map to drop a pin.');
    } finally {
      setSearching(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLookupError('Location access is not supported by your browser.');
      return;
    }
    setLookupError('');
    setResults([]);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        mapRef.current?.setView([nextLat, nextLng], 15, { animate: true });
        void reverseGeocode(nextLat, nextLng).finally(() => setLocating(false));
      },
      (err) => {
        setLocating(false);
        setLookupError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Search or click on the map instead.'
            : 'Could not detect your location. Search or click on the map instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-mutedGray absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearch();
              }
            }}
            placeholder="Search area or landmark (e.g. Korutla, Metpally)"
            className="w-full rounded-xl border border-neutral-200 bg-white pl-9 pr-3 py-2 text-sm text-charcoal focus:outline-none focus:border-forest"
          />
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" isLoading={searching} onClick={handleSearch}>
            Find
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            isLoading={locating}
            leftIcon={<LocateFixed className="w-3.5 h-3.5" />}
            onClick={handleUseMyLocation}
            title="Use current GPS location"
          >
            Near me
          </Button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100 max-h-40 overflow-y-auto shadow-sm">
          {results.map((item, idx) => (
            <button
              key={`${item.lat}-${item.lon}-${idx}`}
              type="button"
              onClick={() => selectSearchResult(item)}
              className="w-full text-left px-3 py-2 text-xs hover:bg-forest/5 flex items-start gap-2 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-forest shrink-0 mt-0.5" />
              <span className="text-charcoal">{item.display_name}</span>
            </button>
          ))}
        </div>
      )}

      {lookupError && <p className="text-xs text-amber-700">{lookupError}</p>}

      <div className="relative rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-100">
        <div ref={containerRef} className={`w-full ${heightClass} z-0`} />
      </div>

      <div className="flex items-start justify-between gap-2 text-xs">
        {hasCoords ? (
          <div className="flex items-start gap-1.5 text-forest min-w-0">
            <MapPin className="w-3.5 h-3.5 text-gold shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-medium truncate">{address || `${lat}, ${lng}`}</p>
              <div className="flex items-center gap-2 text-[11px] text-mutedGray">
                <span>
                  {lat?.toFixed(5)}, {lng?.toFixed(5)}
                </span>
                <a
                  href={`https://www.google.com/maps?q=${lat},${lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-forest hover:underline"
                >
                  Open in Maps <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-mutedGray">
            Click anywhere on the map (or search / tap Near me) to drop your pin.
          </p>
        )}

        {hasCoords && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:text-red-700 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        )}
      </div>
    </div>
  );
};

export default MapLocationPicker;
