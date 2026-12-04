import React, { useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Clock, ExternalLink, MapPin, Navigation, Phone, RotateCcw, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAutocompleteSuggestions } from '../../hooks/useAutocompleteSuggestions';
import { Button, Card } from '../../components/ui';

interface StoreBranch {
  id: string;
  name: string;
  city: string;
  address: string;
  hours: string;
  specialty: string;
  position: { lat: number; lng: number };
}

const BAZAR_BRANCHES: StoreBranch[] = [
  {
    id: 'cairo-khan',
    name: 'استوديو ومعرض AKHIR KALAM — الزمالك',
    city: 'القاهرة',
    address: 'شارع البرازيل، الزمالك، القاهرة',
    hours: 'يوميًا 10 ص – 10 م',
    specialty: 'خزف يدوي، نسيج كتان، وإكسسوارات نحاس وجلود',
    position: { lat: 30.0609, lng: 31.2197 },
  },
  {
    id: 'maadi-pickup',
    name: 'نقطة استلام ورش المعادي',
    city: 'القاهرة',
    address: 'شارع 9، المعادي، القاهرة',
    hours: 'السبت – الخميس 11 ص – 9 م',
    specialty: 'مكرمية حائط، سلال خوص طبيعي، وهدايا حرفية',
    position: { lat: 29.9602, lng: 31.2569 },
  },
  {
    id: 'giza-sheikh-zayed',
    name: 'معرض الحرفيين — الشيخ زايد',
    city: 'الجيزة',
    address: 'المحور المركزي، الشيخ زايد، الجيزة',
    hours: 'يوميًا 12 م – 10 م',
    specialty: 'منسوجات يدوية، سجاد كليم، ومفروشات قطن مصري',
    position: { lat: 30.0226, lng: 30.9854 },
  },
  {
    id: 'alex-stanley',
    name: 'نقطة عرض واستلام الإسكندرية — ستانلي',
    city: 'الإسكندرية',
    address: 'طريق الكورنيش، ستانلي، الإسكندرية',
    hours: 'يوميًا 11 ص – 9 م',
    specialty: 'حقائب جلد طبيعي، خزف مزجج، وتذكارات بحرية يدوية',
    position: { lat: 31.2356, lng: 29.9499 },
  },
];

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ?? '';

const AUTOCOMPLETE_OPTIONS: Partial<google.maps.places.AutocompleteRequest> = {
  includedRegionCodes: ['eg'],
  language: 'ar',
  region: 'EG',
};

const BranchMarker: React.FC<{
  branch: StoreBranch;
  isSelected: boolean;
  onSelect: (branch: StoreBranch) => void;
}> = ({ branch, isSelected, onSelect }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={branch.position}
        title={branch.name}
        onClick={() => onSelect(branch)}
      >
        <Pin
          background={isSelected ? '#2C241E' : '#C45A32'}
          borderColor="#2C241E"
          glyphColor="#FFFDF9"
          scale={isSelected ? 1.25 : 1}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={() => onSelect(branch)}>
          <div dir="rtl" className="flex flex-col gap-1.5 text-right p-1">
            <div className="font-bold text-sm text-text">{branch.name}</div>
            <div className="text-xs text-text-muted">{branch.address}</div>
            <div className="text-xs text-text-muted">{branch.hours}</div>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${branch.position.lat},${branch.position.lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline mt-1"
            >
              <span>افتح في خرائط جوجل</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const LocatorCameraSync: React.FC<{ center: { lat: number; lng: number }; zoom: number }> = ({
  center,
  zoom,
}) => {
  const map = useMap('store-locator-map');
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    map.setZoom(zoom);
  }, [map, center, zoom]);
  return null;
};

export const StoreLocatorPage: React.FC = () => {
  const apiStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');

  const [selectedBranch, setSelectedBranch] = useState<StoreBranch>(BAZAR_BRANCHES[0]);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>(
    BAZAR_BRANCHES[0].position
  );
  const [mapZoom, setMapZoom] = useState<number>(11);
  const [searchText, setSearchText] = useState('');
  const [searchedPlace, setSearchedPlace] = useState<{
    name: string;
    address: string;
    position: { lat: number; lng: number };
  } | null>(null);

  const { suggestions, error, retry, resetSession } = useAutocompleteSuggestions(
    searchText,
    AUTOCOMPLETE_OPTIONS
  );

  const handlePickBranch = (branch: StoreBranch) => {
    setSelectedBranch(branch);
    setMapCenter(branch.position);
    setMapZoom(14);
  };

  const handleSelectPlace = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        if (place.location) {
          const lat =
            typeof place.location.lat === 'function'
              ? place.location.lat()
              : Number(place.location.lat);
          const lng =
            typeof place.location.lng === 'function'
              ? place.location.lng()
              : Number(place.location.lng);
          setSearchedPlace({
            name: place.displayName || suggestion.placePrediction.text.text,
            address: place.formattedAddress || '',
            position: { lat, lng },
          });
          setMapCenter({ lat, lng });
          setMapZoom(13);
        }
        setSearchText('');
        resetSession();
      } catch (err) {
        console.error('StoreLocator place fetch failed:', err);
      }
    },
    [placesLib, resetSession]
  );

  const mapsFailed =
    !MAPS_API_KEY ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-headline-lg text-text">نقاط العرض والاستلام</h1>
          <p className="text-body-md text-text-muted mt-1">
            تعرّف على معارض واستوديوهات الحرفيين التابعة لـ «AKHIR KALAM» في القاهرة والجيزة والإسكندرية.
          </p>
        </div>
        <Link to="/shop">
          <Button variant="secondary" size="sm">
            تصفح المنتجات
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Branch List & Search */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {!mapsFailed && (
            <div className="relative">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-text-muted absolute right-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="ابحث عن منطقة لمعرفة أقرب نقطة عرض..."
                  aria-label="ابحث عن منطقة"
                  className="w-full h-11 pr-9 pl-3 bg-surface text-text text-body-md border border-border rounded-md focus:outline-none focus:border-primary"
                />
              </div>

              {error && (
                <div className="mt-1.5 text-body-sm text-status-cancelled-text flex items-center justify-between">
                  <span>تعذر البحث في الأماكن.</span>
                  <button
                    type="button"
                    onClick={retry}
                    className="inline-flex items-center gap-1 underline font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إعادة المحاولة</span>
                  </button>
                </div>
              )}

              {suggestions.length > 0 && (
                <ul className="mt-1.5 bg-surface border border-border rounded-md divide-y divide-border max-h-52 overflow-y-auto">
                  {suggestions.map((s) => {
                    const pred = s.placePrediction;
                    if (!pred) return null;
                    return (
                      <li key={pred.placeId || pred.text.text}>
                        <button
                          type="button"
                          onClick={() => void handleSelectPlace(s)}
                          className="w-full text-right px-3 py-2.5 text-body-sm text-text hover:bg-page flex items-center gap-2 cursor-pointer"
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
          )}

          <div className="flex flex-col gap-3">
            {BAZAR_BRANCHES.map((branch) => {
              const active = selectedBranch.id === branch.id;
              return (
                <Card
                  key={branch.id}
                  onClick={() => handlePickBranch(branch)}
                  className={`cursor-pointer transition-colors duration-150 ${
                    active ? 'border-primary bg-surface' : 'hover:border-text-muted/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-label-sm text-primary">{branch.city}</span>
                      <h2 className="text-title-md text-text">{branch.name}</h2>
                      <p className="text-body-sm text-text-muted">{branch.address}</p>
                    </div>
                    <MapPin
                      className={`w-5 h-5 shrink-0 ${active ? 'text-primary' : 'text-text-muted'}`}
                    />
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-border/70 flex flex-col gap-1.5 text-body-sm text-text-muted">
                    <div className="inline-flex items-center gap-1.5">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>{branch.hours}</span>
                    </div>
                    <div>{branch.specialty}</div>
                    <div className="pt-1 flex items-center gap-3">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${branch.position.lat},${branch.position.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-label-sm text-primary hover:underline"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>الاتجاهات عبر خرائط جوجل</span>
                      </a>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Interactive Map */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {mapsFailed ? (
            <Card className="p-8 text-center text-body-md text-text-muted flex flex-col items-center gap-3">
              <Phone className="w-6 h-6 text-primary" />
              <p>
                الخريطة غير متاحة حاليًا. يمكنك فتح أي فرع مباشرة عبر روابط «الاتجاهات عبر خرائط جوجل» في القائمة الجانبية.
              </p>
            </Card>
          ) : (
            <div className="w-full h-[380px] sm:h-[480px] rounded-md overflow-hidden border border-border bg-surface">
              <Map
                id="store-locator-map"
                mapId="DEMO_MAP_ID"
                defaultCenter={BAZAR_BRANCHES[0].position}
                defaultZoom={11}
                gestureHandling="cooperative"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                <LocatorCameraSync center={mapCenter} zoom={mapZoom} />
                {BAZAR_BRANCHES.map((branch) => (
                  <BranchMarker
                    key={branch.id}
                    branch={branch}
                    isSelected={selectedBranch.id === branch.id}
                    onSelect={handlePickBranch}
                  />
                ))}
                {searchedPlace && (
                  <AdvancedMarker position={searchedPlace.position} title={searchedPlace.name}>
                    <Pin background="#4A5D3A" borderColor="#2C241E" glyphColor="#FFFDF9" />
                  </AdvancedMarker>
                )}
              </Map>
            </div>
          )}

          {searchedPlace && (
            <Card className="flex items-center justify-between gap-3">
              <div className="text-body-sm">
                <span className="font-bold text-text">{searchedPlace.name}</span>
                {searchedPlace.address && (
                  <span className="text-text-muted"> — {searchedPlace.address}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSearchedPlace(null)}
                className="text-label-sm text-text-muted hover:text-text cursor-pointer"
              >
                مسح
              </button>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
