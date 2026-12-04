import React, { useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Map,
  MapMouseEvent,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, RotateCcw, Search } from 'lucide-react';
import { useAutocompleteSuggestions } from '../../hooks/useAutocompleteSuggestions';

export interface PickedLocationResult {
  street: string;
  landmark?: string;
  lat: number;
  lng: number;
}

interface DeliveryLocationPickerProps {
  onPickLocation: (location: PickedLocationResult) => void;
}

const DEFAULT_CENTER = { lat: 30.0444, lng: 31.2357 }; // Cairo, Egypt
const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ?? '';

const AUTOCOMPLETE_OPTIONS: Partial<google.maps.places.AutocompleteRequest> = {
  includedRegionCodes: ['eg'],
  language: 'ar',
  region: 'EG',
};

const MapCameraController: React.FC<{
  target: { lat: number; lng: number } | null;
  bounds: google.maps.LatLngBounds | null;
}> = ({ target, bounds }) => {
  const map = useMap('checkout-delivery-map');

  useEffect(() => {
    if (!map) return;
    if (bounds) {
      map.fitBounds(bounds);
      return;
    }
    if (target) {
      map.panTo(target);
      if ((map.getZoom() ?? 10) < 15) {
        map.setZoom(15);
      }
    }
  }, [map, target, bounds]);

  return null;
};

export const DeliveryLocationPicker: React.FC<DeliveryLocationPickerProps> = ({
  onPickLocation,
}) => {
  const apiStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');

  const [searchInput, setSearchInput] = useState('');
  const [selectedLabel, setSelectedLabel] = useState('');
  const [pinPosition, setPinPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [viewportBounds, setViewportBounds] = useState<google.maps.LatLngBounds | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(searchInput, AUTOCOMPLETE_OPTIONS);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setDetailError(null);
      const place = suggestion.placePrediction.toPlace();

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });

        const loc = place.location;
        if (loc) {
          const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
          const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
          const nextPos = { lat, lng };
          setPinPosition(nextPos);
          setViewportBounds(place.viewport ?? null);

          const streetValue =
            place.formattedAddress ||
            place.displayName ||
            suggestion.placePrediction.text.text;
          const landmarkValue =
            place.displayName && place.displayName !== streetValue ? place.displayName : undefined;

          setSelectedLabel(streetValue);
          onPickLocation({
            street: streetValue,
            landmark: landmarkValue,
            lat,
            lng,
          });
        }

        setSearchInput('');
        resetSession();
      } catch (err) {
        console.error('Place detail fetch halted:', err);
        setDetailError('تعذر جلب تفاصيل العنوان المختار. يمكنك إدخال العنوان يدويًا.');
      }
    },
    [placesLib, onPickLocation, resetSession]
  );

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      const latLng = ev.detail.latLng;
      if (!latLng) return;
      const nextPos = { lat: latLng.lat, lng: latLng.lng };
      setViewportBounds(null);
      setPinPosition(nextPos);
      setGeoError(null);
      const coordsHint = `موقع محدد على الخريطة (${latLng.lat.toFixed(5)}, ${latLng.lng.toFixed(5)})`;
      setSelectedLabel(coordsHint);
      onPickLocation({
        street: selectedLabel && !selectedLabel.startsWith('موقع محدد') ? selectedLabel : coordsHint,
        landmark: coordsHint,
        lat: latLng.lat,
        lng: latLng.lng,
      });
    },
    [onPickLocation, selectedLabel]
  );

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('المتصفح لا يدعم تحديد الموقع الجغرافي.');
      return;
    }

    setLocating(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextPos = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setViewportBounds(null);
        setPinPosition(nextPos);
        const label = `موقعي الحالي (${nextPos.lat.toFixed(5)}, ${nextPos.lng.toFixed(5)})`;
        setSelectedLabel(label);
        onPickLocation({
          street: label,
          landmark: label,
          lat: nextPos.lat,
          lng: nextPos.lng,
        });
        setLocating(false);
      },
      () => {
        setGeoError('تعذر الوصول لموقعك الحالي. تأكد من السماح للمتصفح بالوصول للموقع.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  if (!MAPS_API_KEY) {
    return null;
  }

  const mapsFailed =
    apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="flex flex-col gap-3 p-3.5 rounded-md border border-border bg-page">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-label-md text-text">
          <MapPin className="w-4 h-4 text-primary shrink-0" />
          <span>حدد عنوان التوصيل على الخريطة (اختياري)</span>
        </div>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating || mapsFailed}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-border bg-surface text-body-sm font-bold text-text hover:bg-page transition-colors duration-150 disabled:opacity-50 cursor-pointer"
        >
          <LocateFixed className="w-4 h-4 text-primary" />
          <span>{locating ? 'جاري التحديد...' : 'موقعي الحالي'}</span>
        </button>
      </div>

      {/* Places Autocomplete Search */}
      <div className="relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-text-muted absolute right-3 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="ابحث عن الشارع أو المعلم القريب (مثال: المعادي، الزمالك، سموحة)..."
            disabled={mapsFailed}
            aria-label="البحث عن عنوان التوصيل"
            className="w-full h-11 pr-9 pl-3 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary disabled:opacity-60"
          />
        </div>

        {isLoading && (
          <div className="text-[12px] text-text-muted mt-1 px-1">جاري البحث عن العناوين...</div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-1.5 p-2 rounded-sm bg-status-cancelled-bg text-status-cancelled-text text-body-sm flex items-center justify-between gap-2"
          >
            <span>تعذر تحميل اقتراحات العناوين.</span>
            <button
              type="button"
              onClick={retry}
              className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        )}

        {suggestions.length > 0 && (
          <ul
            role="listbox"
            className="mt-1.5 bg-surface border border-border rounded-md divide-y divide-border max-h-56 overflow-y-auto shadow-sm"
          >
            {suggestions.map((suggestion) => {
              const pred = suggestion.placePrediction;
              if (!pred) return null;
              return (
                <li key={pred.placeId || pred.text.text}>
                  <button
                    type="button"
                    onClick={() => void handleSelectSuggestion(suggestion)}
                    className="w-full text-right px-3 py-2.5 text-body-sm text-text hover:bg-page transition-colors duration-150 flex items-center gap-2 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-primary shrink-0" />
                    <span className="truncate">{pred.text.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {detailError && (
        <div className="text-body-sm text-status-cancelled-text">{detailError}</div>
      )}
      {geoError && <div className="text-body-sm text-status-cancelled-text">{geoError}</div>}

      {mapsFailed ? (
        <div className="p-4 rounded-md border border-border bg-surface text-body-sm text-text-muted text-center">
          تعذر تحميل خريطة جوجل حاليًا. يمكنك كتابة العنوان بالتفصيل في الحقول أدناه لإتمام الطلب.
        </div>
      ) : (
        <div className="w-full h-64 sm:h-72 rounded-md overflow-hidden border border-border bg-surface">
          <Map
            id="checkout-delivery-map"
            mapId="DEMO_MAP_ID"
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={11}
            gestureHandling="cooperative"
            disableDefaultUI={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={handleMapClick}
            className="w-full h-full"
          >
            <MapCameraController target={pinPosition} bounds={viewportBounds} />
            {pinPosition && (
              <AdvancedMarker position={pinPosition} title="موقع التوصيل المختار">
                <Pin background="#C45A32" borderColor="#8E3B1E" glyphColor="#FFFDF9" />
              </AdvancedMarker>
            )}
          </Map>
        </div>
      )}

      {selectedLabel && (
        <p className="text-body-sm text-text-muted">
          الموقع المختار: <span className="font-bold text-text">{selectedLabel}</span>
        </p>
      )}
    </div>
  );
};
