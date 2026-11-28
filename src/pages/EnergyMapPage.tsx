import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  BookmarkCheck,
  BookmarkPlus,
  Building2,
  ExternalLink,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  Star,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useLanguage } from '../contexts/LanguageContext.tsx';
import { configApi } from '../services/api.ts';
import { saveEnergyNoteToCloud } from '../lib/firebase.ts';
import { translateCity } from '../utils/i18nHelpers.ts';

interface LocationTarget {
  name: string;
  label?: string;
  lat: number;
  lng: number;
  searchRadiusMeters?: number;
  isCurrentLocation?: boolean;
  isCustomArea?: boolean;
  isSearchedLocation?: boolean;
}

const INDIAN_CITIES: LocationTarget[] = [
  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { name: 'Mumbai', lat: 19.076, lng: 72.8777 },
  { name: 'Delhi', lat: 28.6139, lng: 77.209 },
  { name: 'Pune', lat: 18.5204, lng: 73.8567 },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { name: 'Kota', lat: 25.2138, lng: 75.8648 },
  { name: 'Hyderabad', lat: 17.385, lng: 78.4867 },
  { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
  { name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { name: 'Lucknow', lat: 26.8467, lng: 80.9462 },
  { name: 'Indore', lat: 22.7196, lng: 75.8577 },
];

type PlaceCategory = 'discom' | 'solar' | 'ev';
type CategoryFilter = 'all' | PlaceCategory;

interface EnergyPlaceItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating: number | null;
  ratingCount: number | null;
  mapsUri: string;
  phone: string | null;
  category: PlaceCategory;
}

interface RawNewPlace {
  id?: string;
  displayName?: string | null;
  formattedAddress?: string | null;
  location?: { lat: () => number; lng: () => number } | null;
  rating?: number | null;
  userRatingCount?: number | null;
  googleMapsURI?: string | null;
  nationalPhoneNumber?: string | null;
  types?: string[];
}

const CATEGORY_CONFIG: Record<
  PlaceCategory,
  {
    en: string;
    hi: string;
    shortEn: string;
    shortHi: string;
    querySuffix: string;
    pinColor: string;
    borderColor: string;
    dotClass: string;
    labelClass: string;
  }
> = {
  solar: {
    en: 'Solar Installers',
    hi: 'सोलर इंस्टॉलर',
    shortEn: 'Solar Installer',
    shortHi: 'सोलर इंस्टॉलर',
    querySuffix: 'rooftop solar panel installer company',
    pinColor: '#d97706',
    borderColor: '#fef3c7',
    dotClass: 'bg-amber-500',
    labelClass: 'text-amber-700 dark:text-amber-400',
  },
  discom: {
    en: 'DISCOM Offices',
    hi: 'बिजली विभाग दफ्तर',
    shortEn: 'DISCOM Office',
    shortHi: 'बिजली दफ्तर',
    querySuffix: 'electricity board DISCOM office bill payment center',
    pinColor: '#1e3a8a',
    borderColor: '#93c5fd',
    dotClass: 'bg-blue-700',
    labelClass: 'text-blue-700 dark:text-blue-400',
  },
  ev: {
    en: 'EV Charging',
    hi: 'ईवी चार्जिंग स्टेशन',
    shortEn: 'EV Charging',
    shortHi: 'ईवी चार्जिंग',
    querySuffix: 'electric vehicle charging station',
    pinColor: '#0d9488',
    borderColor: '#ccfbf1',
    dotClass: 'bg-teal-600',
    labelClass: 'text-teal-700 dark:text-teal-400',
  },
};

const ENERGY_SERVICE_REGEX =
  /(?:\b(?:solar|panel|rooftop|pv|inverter|discom|bijli|electricity|electric|power|meter|substation|vidyut|bescom|msedcl|mahavitaran|uppcl|jvvnl|avvnl|jdvvnl|bses|ndpl|tpddl|tata power|adani|cesc|tangedco|pspcl|wbsedcl|ugvcl|dgvcl|mgvcl|pgvcl|mpcz|mpmkvvcl|kseb|tsnpdcl|tsspdcl|apspdcl|ev|charger|charging|statiq|ather|bijlify|zeon|chargezone|fortum|kazam|tata ez)\b|सोलर|बिजली|विद्युत|चार्जिंग|ईवी|मीटर)/i;

function inferCategoryFromText(text: string, fallback: CategoryFilter): PlaceCategory {
  const lower = text.toLowerCase();
  if (/(?:\b(?:ev|charging|charger|statiq|ather|bijlify|zeon|chargezone|kazam)\b|चार्जिंग|ईवी)/.test(lower)) {
    return 'ev';
  }
  if (
    /(?:\b(?:discom|electricity board|vidyut|bijli|substation|bescom|msedcl|mahavitaran|uppcl|jvvnl|avvnl|jdvvnl|bses|tpddl|cesc|tangedco|pspcl|wbsedcl|ugvcl|dgvcl|mgvcl|pgvcl|kseb|bill payment|power house)\b|बिजली|विद्युत)/.test(
      lower
    )
  ) {
    return 'discom';
  }
  if (/(?:\b(?:solar|rooftop|photovoltaic|panel)\b|सोलर)/.test(lower)) {
    return 'solar';
  }
  return fallback === 'all' ? 'solar' : fallback;
}

function mapRawPlaces(rawPlaces: RawNewPlace[], category: PlaceCategory): EnergyPlaceItem[] {
  return rawPlaces
    .filter((p) => Boolean(p.location))
    .map((p, idx) => ({
      id: p.id || `${category}-${p.displayName || 'place'}-${idx}`,
      name: p.displayName || 'Energy Service Location',
      address: p.formattedAddress || '',
      lat: p.location!.lat(),
      lng: p.location!.lng(),
      rating: typeof p.rating === 'number' ? p.rating : null,
      ratingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
      mapsUri:
        p.googleMapsURI ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${p.displayName || ''} ${p.formattedAddress || ''}`.trim()
        )}`,
      phone: p.nationalPhoneNumber || null,
      category,
    }));
}

function PlaceMarker({
  place,
  selected,
  onSelect,
  onClose,
  onBookmark,
  bookmarked,
}: {
  place: EnergyPlaceItem;
  selected: boolean;
  onSelect: () => void;
  onClose: () => void;
  onBookmark: () => void;
  bookmarked: boolean;
}) {
  const { t } = useLanguage();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const style = CATEGORY_CONFIG[place.category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: place.lat, lng: place.lng }}
        title={place.name}
        zIndex={selected ? 100 : 1}
        onClick={onSelect}
      >
        <Pin
          background={selected ? '#0f766e' : style.pinColor}
          borderColor={selected ? '#ffffff' : style.borderColor}
          glyphColor="#ffffff"
          scale={selected ? 1.25 : 1}
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose} maxWidth={295}>
          <div className="p-1.5 space-y-2 text-slate-900">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <span className={`h-2 w-2 rounded-full ${style.dotClass}`} />
              <span>{t(style.shortEn, style.shortHi)}</span>
            </div>
            <h4 className="font-semibold text-sm leading-snug text-slate-900">{place.name}</h4>
            <p className="text-xs text-slate-600 leading-snug">{place.address}</p>
            {place.rating !== null && (
              <p className="text-xs font-medium text-amber-700 flex items-center gap-1 tabular-nums">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500 shrink-0" />
                <span>
                  {place.rating.toFixed(1)}
                  {place.ratingCount ? ` (${place.ratingCount})` : ''}
                </span>
              </p>
            )}
            {place.phone && (
              <p className="text-xs text-slate-700 font-mono flex items-center gap-1.5">
                <Phone className="h-3 w-3 text-slate-500 shrink-0" />
                <span>{place.phone}</span>
              </p>
            )}
            <div className="pt-1.5 border-t border-slate-200 flex items-center gap-3">
              {place.mapsUri && (
                <a
                  href={place.mapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                >
                  <Navigation className="h-3 w-3" />
                  <span>{t('Directions', 'रास्ता देखें')}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <button
                type="button"
                onClick={onBookmark}
                className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-teal-700"
              >
                {bookmarked ? (
                  <>
                    <BookmarkCheck className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{t('Saved', 'सेव किया')}</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>{t('Save', 'सेव करें')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

/**
 * Modern Places API (New) Autocomplete & Smart Search Control.
 * Uses AutocompleteSuggestion.fetchAutocompleteSuggestions + AutocompleteSessionToken + Place.fetchFields.
 */
function SmartEnergySearchBox({
  searchInput,
  setSearchInput,
  language,
  loadingPlaces,
  onSelectResolvedLocation,
  onSubmitBrandOrLocation,
}: {
  searchInput: string;
  setSearchInput: (value: string) => void;
  language: 'en' | 'hi';
  loadingPlaces: boolean;
  onSelectResolvedLocation: (target: LocationTarget, brandQuery?: string) => void;
  onSubmitBrandOrLocation: (rawQuery: string) => void;
}) {
  const { t } = useLanguage();
  const placesLib = useMapsLibrary('places');

  interface AutocompleteSuggestionLike {
    placePrediction?: {
      placeId?: string;
      text?: { text?: string };
      mainText?: { text?: string };
      secondaryText?: { text?: string };
      toPlace: () => {
        displayName?: string | null;
        formattedAddress?: string | null;
        location?: { lat: () => number; lng: () => number } | null;
        fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
      };
    };
  }

  interface PlacesAutocompleteRuntimeLib {
    AutocompleteSessionToken: new () => unknown;
    AutocompleteSuggestion: {
      fetchAutocompleteSuggestions: (
        req: Record<string, unknown>
      ) => Promise<{ suggestions?: AutocompleteSuggestionLike[] }>;
    };
  }

  const sessionTokenRef = useRef<unknown | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionLike[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [fetchingSuggestions, setFetchingSuggestions] = useState(false);
  const [resolving, setResolving] = useState(false);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
    setDropdownOpen(false);
  }, []);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  // Fetch debounced live suggestions via Places API (New) AutocompleteSuggestion
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!placesLib || trimmed.length < 2) {
      setSuggestions([]);
      setFetchingSuggestions(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setFetchingSuggestions(true);
        const runtimeLib = placesLib as unknown as PlacesAutocompleteRuntimeLib;
        const { AutocompleteSessionToken, AutocompleteSuggestion } = runtimeLib;
        if (!AutocompleteSessionToken || !AutocompleteSuggestion) {
          return;
        }
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new AutocompleteSessionToken();
        }
        const request: Record<string, unknown> = {
          input: trimmed,
          includedRegionCodes: ['in'],
          language,
          sessionToken: sessionTokenRef.current,
        };
        const res = await AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
        if (!cancelled) {
          setSuggestions(res.suggestions || []);
          setDropdownOpen((res.suggestions || []).length > 0);
        }
      } catch {
        if (!cancelled) {
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) {
          setFetchingSuggestions(false);
        }
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, searchInput, language]);

  const handleSelectSuggestion = async (suggestion: AutocompleteSuggestionLike) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setResolving(true);
    setDropdownOpen(false);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });

      const predictionText = suggestion.placePrediction.text?.text || '';
      const displayName = place.displayName || predictionText || searchInput.trim();
      const formattedAddress = place.formattedAddress || predictionText;
      const loc = place.location;

      resetSession();

      if (loc) {
        const isEnergyBusiness = ENERGY_SERVICE_REGEX.test(displayName);

        const target: LocationTarget = {
          name: displayName,
          label: formattedAddress || displayName,
          lat: loc.lat(),
          lng: loc.lng(),
          isSearchedLocation: true,
        };

        setSearchInput(displayName);
        if (isEnergyBusiness) {
          onSelectResolvedLocation(target, displayName);
        } else {
          onSelectResolvedLocation(target);
        }
      } else {
        onSubmitBrandOrLocation(displayName);
      }
    } catch {
      onSubmitBrandOrLocation(searchInput.trim());
    } finally {
      setResolving(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchInput.trim();
    setDropdownOpen(false);
    resetSession();
    onSubmitBrandOrLocation(query);
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0 w-full sm:min-w-[240px] max-w-lg">
      <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchInput}
            onFocus={() => {
              if (suggestions.length > 0) setDropdownOpen(true);
            }}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t(
              'Search city, area, PIN code, DISCOM, solar or EV...',
              'शहर, इलाका, पिन कोड, बिजली दफ्तर, सोलर या ईवी खोजें...'
            )}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 pl-3.5 pr-8 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/40"
          />
          {searchInput && (
            <button
              type="button"
              aria-label={t('Clear search', 'खोज हटाएं')}
              onClick={() => {
                setSearchInput('');
                resetSession();
                onSubmitBrandOrLocation('');
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={loadingPlaces || resolving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
        >
          {resolving || fetchingSuggestions ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          <span>{t('Search', 'खोजें')}</span>
        </button>
      </form>

      {dropdownOpen && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto"
        >
          {suggestions.map((suggestion, index) => {
            const mainText = suggestion.placePrediction?.mainText?.text;
            const secondaryText = suggestion.placePrediction?.secondaryText?.text;
            const fullText = suggestion.placePrediction?.text?.text || '';
            return (
              <li key={suggestion.placePrediction?.placeId || index}>
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(suggestion)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-start gap-2.5 transition-colors"
                >
                  <MapPin className="h-4 w-4 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {mainText || fullText}
                    </p>
                    {secondaryText && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {secondaryText}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function EnergyMapInner({
  target,
  categoryFilter,
  customSearch,
  searchTrigger,
  language,
  onPlacesChange,
  onStatusChange,
  onResolvedLocationFromSearch,
  onSearchMapCenter,
  selectedId,
  onSelectId,
  onBookmarkPlace,
  bookmarkedIds,
}: {
  target: LocationTarget;
  categoryFilter: CategoryFilter;
  customSearch: string;
  searchTrigger: number;
  language: 'en' | 'hi';
  onPlacesChange: (places: EnergyPlaceItem[]) => void;
  onStatusChange: (loading: boolean, error: string | null) => void;
  onResolvedLocationFromSearch: (resolved: LocationTarget) => void;
  onSearchMapCenter: (lat: number, lng: number, radiusMeters?: number) => void;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onBookmarkPlace: (place: EnergyPlaceItem) => void;
  bookmarkedIds: Record<string, boolean>;
}) {
  const { t } = useLanguage();
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const placesLib = useMapsLibrary('places');

  const [places, setPlaces] = useState<EnergyPlaceItem[]>([]);
  const [mapMoved, setMapMoved] = useState(false);

  const mapRef = useRef(map);
  const coreLibRef = useRef(coreLib);
  const onPlacesChangeRef = useRef(onPlacesChange);
  const onStatusChangeRef = useRef(onStatusChange);
  const onResolvedLocationRef = useRef(onResolvedLocationFromSearch);
  const programmaticMoveRef = useRef(false);

  useEffect(() => {
    mapRef.current = map;
  }, [map]);

  useEffect(() => {
    coreLibRef.current = coreLib;
  }, [coreLib]);

  useEffect(() => {
    onPlacesChangeRef.current = onPlacesChange;
  }, [onPlacesChange]);

  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    onResolvedLocationRef.current = onResolvedLocationFromSearch;
  }, [onResolvedLocationFromSearch]);

  // Listen to user drag so we can offer "Search This Area" cleanly
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('dragend', () => {
      if (!programmaticMoveRef.current) {
        setMapMoved(true);
      }
    });
    return () => {
      listener.remove();
    };
  }, [map]);

  // Pan to target center whenever coordinates change (preserve zoom if user dragged "Search this map area")
  useEffect(() => {
    if (!map) return;
    if (target.isCustomArea) {
      setMapMoved(false);
      return;
    }
    programmaticMoveRef.current = true;
    map.panTo({ lat: target.lat, lng: target.lng });
    map.setZoom(12);
    setMapMoved(false);
    const timer = window.setTimeout(() => {
      programmaticMoveRef.current = false;
    }, 750);
    return () => window.clearTimeout(timer);
  }, [map, target.lat, target.lng, target.isCustomArea]);

  // Smoothly focus the map whenever a user selects a place from the list or marker
  useEffect(() => {
    if (!map || !selectedId) return;
    const selectedPlace = places.find((p) => p.id === selectedId);
    if (!selectedPlace) return;
    programmaticMoveRef.current = true;
    map.panTo({ lat: selectedPlace.lat, lng: selectedPlace.lng });
    const currentZoom = map.getZoom() ?? 12;
    if (currentZoom < 14) {
      map.setZoom(15);
    }
    const timer = window.setTimeout(() => {
      programmaticMoveRef.current = false;
    }, 750);
    return () => window.clearTimeout(timer);
  }, [map, selectedId, places]);

  // Run Places API (New) text search cleanly — supports:
  // 1) Any city/area/PIN code search -> resolves real location + fetches real Solar Installers, DISCOM Offices, and EV Charging stations there!
  // 2) Specific brand/DISCOM/EV search -> searches directly via Places API (New) and focuses on real results!
  // 3) All-in-one mode ('all') -> fetches Solar + DISCOM + EV in parallel with color-coded markers!
  useEffect(() => {
    if (!placesLib) return;
    let cancelled = false;

    const commonFields = [
      'id',
      'displayName',
      'formattedAddress',
      'location',
      'rating',
      'userRatingCount',
      'googleMapsURI',
      'nationalPhoneNumber',
    ];

    const runCategoryQuery = async (
      cat: PlaceCategory,
      lat: number,
      lng: number,
      placeLabel: string | null,
      maxResultCount: number
    ): Promise<EnergyPlaceItem[]> => {
      const queryText = placeLabel
        ? `${CATEGORY_CONFIG[cat].querySuffix} in ${placeLabel}, India`
        : CATEGORY_CONFIG[cat].querySuffix;

      const req: Record<string, unknown> = {
        textQuery: queryText,
        fields: commonFields,
        locationBias: {
          center: { lat, lng },
          radius: target.searchRadiusMeters || 15000,
        },
        language,
        region: 'IN',
        maxResultCount,
      };

      const { places: found } = await placesLib.Place.searchByText(
        req as unknown as Parameters<typeof placesLib.Place.searchByText>[0]
      );
      return mapRawPlaces((found || []) as RawNewPlace[], cat);
    };

    const runSearch = async () => {
      onStatusChangeRef.current(true, null);
      try {
        const trimmedSearch = customSearch.trim();
        let activeLat = target.lat;
        let activeLng = target.lng;
        let placeLabel: string | null =
          target.isCurrentLocation || target.isCustomArea ? null : target.label || target.name;

        // If user typed a location (city, locality, town, PIN code) without energy keywords,
        // resolve that real Indian location first so we fetch Solar, DISCOM & EV there!
        if (trimmedSearch && !ENERGY_SERVICE_REGEX.test(trimmedSearch)) {
          const resolveReq: Record<string, unknown> = {
            textQuery: /\bindia\b/i.test(trimmedSearch)
              ? trimmedSearch
              : `${trimmedSearch}, India`,
            fields: ['displayName', 'formattedAddress', 'location'],
            language,
            region: 'IN',
            maxResultCount: 1,
          };

          const { places: resolved } = await placesLib.Place.searchByText(
            resolveReq as unknown as Parameters<typeof placesLib.Place.searchByText>[0]
          );
          if (cancelled) return;

          const first = ((resolved || []) as RawNewPlace[])[0];
          if (first?.location) {
            activeLat = first.location.lat();
            activeLng = first.location.lng();
            placeLabel = first.displayName || first.formattedAddress || trimmedSearch;

            // Sync parent target smoothly so the dropdown & active location header reflect the real searched place
            if (
              Math.abs(activeLat - target.lat) > 0.002 ||
              Math.abs(activeLng - target.lng) > 0.002 ||
              !target.isSearchedLocation
            ) {
              onResolvedLocationRef.current({
                name: first.displayName || trimmedSearch,
                label: first.formattedAddress || first.displayName || trimmedSearch,
                lat: activeLat,
                lng: activeLng,
                isSearchedLocation: true,
              });
              // Parent state update will immediately run the category fetch once at the resolved coordinates
              return;
            }
          } else {
            placeLabel = trimmedSearch;
          }
        }

        let mapped: EnergyPlaceItem[] = [];

        if (trimmedSearch && ENERGY_SERVICE_REGEX.test(trimmedSearch)) {
          // Specific brand/DISCOM/solar/EV search — query Google Places directly
          // without forcing an unrelated dropdown city name into the query.
          const hasExplicitPlaceHint = /\b(in|near|at)\b/i.test(trimmedSearch) || /\d{6}/.test(trimmedSearch);
          const queryText =
            hasExplicitPlaceHint || target.isCurrentLocation || target.isCustomArea
              ? trimmedSearch
              : `${trimmedSearch} near ${placeLabel || target.name}, India`;

          const directReq: Record<string, unknown> = {
            textQuery: queryText,
            fields: commonFields,
            locationBias: {
              center: { lat: activeLat, lng: activeLng },
              radius: 20000,
            },
            language,
            region: 'IN',
            maxResultCount: 14,
          };

          const { places: found } = await placesLib.Place.searchByText(
            directReq as unknown as Parameters<typeof placesLib.Place.searchByText>[0]
          );
          if (cancelled) return;

          const inferredDefault = inferCategoryFromText(trimmedSearch, categoryFilter);
          mapped = ((found || []) as RawNewPlace[])
            .filter((p) => Boolean(p.location))
            .map((p, idx) => {
              const cat = inferCategoryFromText(
                `${p.displayName || ''} ${trimmedSearch}`,
                inferredDefault
              );
              return {
                id: p.id || `${cat}-${p.displayName || 'place'}-${idx}`,
                name: p.displayName || 'Energy Service Location',
                address: p.formattedAddress || '',
                lat: p.location!.lat(),
                lng: p.location!.lng(),
                rating: typeof p.rating === 'number' ? p.rating : null,
                ratingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
                mapsUri:
                  p.googleMapsURI ||
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${p.displayName || ''} ${p.formattedAddress || ''}`.trim()
                  )}`,
                phone: p.nationalPhoneNumber || null,
                category: cat,
              };
            });
        } else if (categoryFilter === 'all') {
          // Fetch real Solar Installers, DISCOM Offices, and EV Charging stations in parallel!
          const settled = await Promise.allSettled([
            runCategoryQuery('solar', activeLat, activeLng, placeLabel, 6),
            runCategoryQuery('discom', activeLat, activeLng, placeLabel, 6),
            runCategoryQuery('ev', activeLat, activeLng, placeLabel, 6),
          ]);
          if (cancelled) return;

          const [solarRes, discomRes, evRes] = settled;
          const solarList = solarRes.status === 'fulfilled' ? solarRes.value : [];
          const discomList = discomRes.status === 'fulfilled' ? discomRes.value : [];
          const evList = evRes.status === 'fulfilled' ? evRes.value : [];

          if (
            solarRes.status === 'rejected' &&
            discomRes.status === 'rejected' &&
            evRes.status === 'rejected'
          ) {
            throw solarRes.reason;
          }

          // Interleave Solar, DISCOM, and EV results and deduplicate by Place ID
          const seen: Record<string, boolean> = {};
          const maxLen = Math.max(solarList.length, discomList.length, evList.length);
          for (let i = 0; i < maxLen; i += 1) {
            for (const group of [solarList, discomList, evList]) {
              const item = group[i];
              if (item && !seen[item.id]) {
                seen[item.id] = true;
                mapped.push(item);
              }
            }
          }
        } else {
          mapped = await runCategoryQuery(categoryFilter, activeLat, activeLng, placeLabel, 12);
          if (cancelled) return;
        }

        setPlaces(mapped);
        onPlacesChangeRef.current(mapped);
        onStatusChangeRef.current(false, null);
        setMapMoved(false);

        const activeMap = mapRef.current;
        const activeCore = coreLibRef.current;
        if (activeMap && activeCore && mapped.length > 0 && !target.isCustomArea) {
          programmaticMoveRef.current = true;
          if (mapped.length === 1) {
            activeMap.panTo({ lat: mapped[0].lat, lng: mapped[0].lng });
            activeMap.setZoom(15);
          } else {
            const bounds = new activeCore.LatLngBounds();
            mapped.forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
            activeMap.fitBounds(bounds, 56);
          }
          window.setTimeout(() => {
            programmaticMoveRef.current = false;
          }, 750);
        }
      } catch (err) {
        if (cancelled) return;
        console.error('Places API (New) search error:', err);
        onStatusChangeRef.current(
          false,
          language === 'hi'
            ? 'अभी नज़दीकी स्थान लोड नहीं हो सके। कृपया अपना नेटवर्क या मैप सेटिंग जांचें।'
            : 'Unable to load nearby locations right now. Please check your network or Google Maps API settings.'
        );
      }
    };

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [
    placesLib,
    target.lat,
    target.lng,
    target.name,
    target.label,
    target.searchRadiusMeters,
    target.isCurrentLocation,
    target.isCustomArea,
    categoryFilter,
    customSearch,
    searchTrigger,
    language,
  ]);

  const handleSearchThisArea = () => {
    if (!map) return;
    const c = map.getCenter();
    if (!c) return;
    let radiusMeters = 15000;
    const bounds = map.getBounds();
    if (bounds) {
      const ne = bounds.getNorthEast();
      const latDiffKm = Math.abs(ne.lat() - c.lat()) * 111;
      const lngDiffKm = Math.abs(ne.lng() - c.lng()) * 111 * Math.cos((c.lat() * Math.PI) / 180);
      const visibleMeters = Math.round(Math.hypot(latDiffKm, lngDiffKm) * 1000);
      radiusMeters = Math.min(30000, Math.max(2500, visibleMeters));
    }
    setMapMoved(false);
    onSearchMapCenter(c.lat(), c.lng(), radiusMeters);
  };

  return (
    <>
      {/* User's GPS center pin when Near Me is active */}
      {target.isCurrentLocation && (
        <AdvancedMarker position={{ lat: target.lat, lng: target.lng }} title="Your Location" zIndex={5}>
          <div className="h-4 w-4 rounded-full bg-blue-600 border-2 border-white shadow-md" />
        </AdvancedMarker>
      )}

      {places.map((place) => (
        <PlaceMarker
          key={place.id}
          place={place}
          selected={selectedId === place.id}
          onSelect={() => onSelectId(place.id)}
          onClose={() => onSelectId(null)}
          onBookmark={() => onBookmarkPlace(place)}
          bookmarked={Boolean(bookmarkedIds[place.id])}
        />
      ))}

      {/* Floating Search This Area button after user pans map */}
      {mapMoved && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 pointer-events-auto">
          <button
            type="button"
            onClick={handleSearchThisArea}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0B1F3A] text-white text-xs font-semibold shadow-lg border border-white/15 hover:bg-[#14325B] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5 text-teal-300" />
            <span>{t('Search this map area', 'इस क्षेत्र में खोजें')}</span>
          </button>
        </div>
      )}
    </>
  );
}

export default function EnergyMapPage() {
  const { user, firebaseUser } = useAuth();
  const { language, t } = useLanguage();

  // Keep initial APIProvider loader language stable to prevent script reload glitches;
  // dynamic Places API (New) results automatically follow the live `language` toggle.
  const initialLoaderLanguageRef = useRef<'en' | 'hi'>(language);

  const matchProfileCity = useCallback((rawCity?: string | null) => {
    const cleaned = (rawCity || '').trim().toLowerCase();
    if (!cleaned) return null;
    return (
      INDIAN_CITIES.find((c) => cleaned === c.name.toLowerCase() || cleaned.includes(c.name.toLowerCase())) ||
      null
    );
  }, []);

  const initialCity = matchProfileCity(user?.profile?.city) || INDIAN_CITIES[0];

  const [mapsApiKey, setMapsApiKey] = useState<string>(
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || ''
  );
  const [keyLoading, setKeyLoading] = useState(!mapsApiKey);
  const [target, setTarget] = useState<LocationTarget>(initialCity);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [searchTrigger, setSearchTrigger] = useState(0);

  const [places, setPlaces] = useState<EnergyPlaceItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [locatingUser, setLocatingUser] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const profileSyncedRef = useRef(false);
  const userInteractedRef = useRef(false);

  // Sync map center once to the logged-in user's profile city (e.g. Pune, Maharashtra) as soon as profile loads
  useEffect(() => {
    if (profileSyncedRef.current || userInteractedRef.current) return;
    const profileCity = user?.profile?.city?.trim();
    if (!profileCity) return;
    profileSyncedRef.current = true;
    const preset = matchProfileCity(profileCity);
    if (preset) {
      setTarget(preset);
    } else {
      const fullQuery = user?.profile?.state
        ? `${profileCity}, ${user.profile.state}`
        : profileCity;
      setAppliedSearch(fullQuery);
      setSearchTrigger((n) => n + 1);
    }
  }, [user?.profile?.city, user?.profile?.state, matchProfileCity]);

  useEffect(() => {
    let active = true;
    configApi
      .getMapsKey()
      .then((res) => {
        if (active && res.mapsApiKey) {
          setMapsApiKey(res.mapsApiKey);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setKeyLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<PlaceCategory, number> = { solar: 0, discom: 0, ev: 0 };
    places.forEach((p) => {
      counts[p.category] += 1;
    });
    return counts;
  }, [places]);

  const handleStatusChange = useCallback((loading: boolean, err: string | null) => {
    setLoadingPlaces(loading);
    setError(err);
  }, []);

  const handlePlacesChange = useCallback((list: EnergyPlaceItem[]) => {
    setPlaces(list);
  }, []);

  const handleResolvedLocationFromSearch = useCallback((resolved: LocationTarget) => {
    setTarget(resolved);
    // Clear appliedSearch so future category clicks stay anchored cleanly on this resolved location
    setAppliedSearch('');
  }, []);

  const handleSearchMapCenter = useCallback((lat: number, lng: number, radiusMeters?: number) => {
    userInteractedRef.current = true;
    setError(null);
    setNotice(null);
    setSelectedId(null);
    setAppliedSearch('');
    setTarget({
      name: '__custom_area__',
      lat,
      lng,
      searchRadiusMeters: radiusMeters || 15000,
      isCustomArea: true,
    });
    setSearchTrigger((n) => n + 1);
  }, []);

  const fallbackToProfileCity = useCallback(() => {
    const profileCity = user?.profile?.city?.trim();
    if (profileCity) {
      const preset = matchProfileCity(profileCity);
      if (preset) {
        setTarget(preset);
        setSearchInput('');
        setAppliedSearch('');
      } else {
        const query = user?.profile?.state ? `${profileCity}, ${user.profile.state}` : profileCity;
        setSearchInput(profileCity);
        setAppliedSearch(query);
      }
      setSearchTrigger((n) => n + 1);
      setNotice(
        t(
          `Browser GPS was blocked or unavailable, so the map centered on your profile city (${profileCity}). You can also search any city or PIN code above.`,
          `ब्राउज़र जीपीएस अनुमति उपलब्ध नहीं थी, इसलिए मैप आपके प्रोफ़ाइल शहर (${translateCity(profileCity, 'hi')}) पर सेट किया गया है। आप ऊपर कोई भी शहर या पिन कोड खोज सकते हैं।`
        )
      );
      return true;
    }
    return false;
  }, [user?.profile?.city, user?.profile?.state, matchProfileCity, t]);

  const handleUseMyLocation = () => {
    userInteractedRef.current = true;
    setError(null);
    setNotice(null);
    if (!navigator.geolocation) {
      if (!fallbackToProfileCity()) {
        setNotice(
          t(
            'Geolocation is not supported here. Please search any city, locality, or PIN code above.',
            'यहाँ जीपीएस लोकेशन उपलब्ध नहीं है। कृपया ऊपर कोई भी शहर, इलाका या पिन कोड खोजें।'
          )
        );
      }
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingUser(false);
        setSelectedId(null);
        setSearchInput('');
        setAppliedSearch('');
        setTarget({
          name: '__my_location__',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          isCurrentLocation: true,
        });
        setSearchTrigger((n) => n + 1);
      },
      () => {
        setLocatingUser(false);
        if (!fallbackToProfileCity()) {
          setNotice(
            t(
              'GPS permission was unavailable in this browser view. Search any Indian city, area, or PIN code in the search bar to see live results.',
              'इस ब्राउज़र व्यू में जीपीएस अनुमति उपलब्ध नहीं है। वास्तविक स्थान देखने के लिए ऊपर सर्च बार में अपना शहर, इलाका या पिन कोड लिखें।'
            )
          );
        }
      },
      { timeout: 9000, enableHighAccuracy: false, maximumAge: 60000 }
    );
  };

  const handleBookmarkPlace = async (place: EnergyPlaceItem) => {
    if (!firebaseUser) {
      setNotice(
        t(
          'Sign in with Google on the Login page to bookmark map places to Firebase Cloud.',
          'स्थान सेव करने के लिए लॉगिन पेज पर गूगल से साइन इन करें।'
        )
      );
      return;
    }
    try {
      await saveEnergyNoteToCloud({
        title: place.name,
        summary: `${place.address}${place.phone ? ` | Phone: ${place.phone}` : ''}${place.mapsUri ? ` | ${place.mapsUri}` : ''}`,
        category: 'map_place',
      });
      setBookmarkedIds((prev) => ({ ...prev, [place.id]: true }));
      setNotice(
        t(`Saved "${place.name}" to your Firebase Cloud notes.`, `"${place.name}" आपके क्लाउड नोट्स में सेव हुआ।`)
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Unable to save bookmark.', 'बुकमार्क सेव करने में समस्या आई।')
      );
    }
  };

  const selectValue = target.isCurrentLocation
    ? '__my_location__'
    : target.isCustomArea
      ? '__custom_area__'
      : target.isSearchedLocation
        ? '__searched_location__'
        : target.name;

  const activeLocationDisplay = target.isCurrentLocation
    ? t('Your Current Location', 'आपकी वर्तमान लोकेशन')
    : target.isCustomArea
      ? t('Selected Map Area', 'चुना गया मैप क्षेत्र')
      : translateCity(target.label || target.name, language);

  const mapWorkspace = (
    <>
      {/* Category & Smart Location Search Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              userInteractedRef.current = true;
              setError(null);
              setNotice(null);
              setCategoryFilter('all');
              setAppliedSearch('');
              setSelectedId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t('All (Solar + DISCOM + EV)', 'सभी (सोलर + बिजली + ईवी)')}</span>
          </button>

          {([
            { id: 'solar', icon: Sun },
            { id: 'discom', icon: Building2 },
            { id: 'ev', icon: Zap },
          ] as const).map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                userInteractedRef.current = true;
                setError(null);
                setNotice(null);
                setCategoryFilter(id);
                setAppliedSearch('');
                setSelectedId(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === id
                  ? 'bg-[#0B1F3A] dark:bg-teal-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t(CATEGORY_CONFIG[id].en, CATEGORY_CONFIG[id].hi)}</span>
            </button>
          ))}
        </div>

        {mapsApiKey ? (
          <SmartEnergySearchBox
            searchInput={searchInput}
            setSearchInput={setSearchInput}
            language={language}
            loadingPlaces={loadingPlaces}
            onSelectResolvedLocation={(resolvedTarget, brandQuery) => {
              userInteractedRef.current = true;
              setError(null);
              setNotice(null);
              setSelectedId(null);
              setTarget(resolvedTarget);
              setAppliedSearch(brandQuery || '');
              setSearchTrigger((n) => n + 1);
            }}
            onSubmitBrandOrLocation={(rawQuery) => {
              userInteractedRef.current = true;
              setError(null);
              setNotice(null);
              setSelectedId(null);
              setAppliedSearch(rawQuery);
              setSearchTrigger((n) => n + 1);
            }}
          />
        ) : (
          <div className="flex-1 min-w-0 w-full sm:min-w-[220px] max-w-lg text-xs text-slate-400">
            {t('Loading location search...', 'लोकेशन खोज लोड हो रही है...')}
          </div>
        )}
      </div>

      {/* Active Location & Color Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="truncate">
            {t('Real Google Maps results near:', 'नज़दीकी वास्तविक गूगल मैप्स स्थान:')}{' '}
            <strong className="text-slate-900 dark:text-slate-100 font-semibold">
              {activeLocationDisplay}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span>
              {t('Solar', 'सोलर')} ({categoryCounts.solar})
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-700" />
            <span>
              {t('DISCOM', 'बिजली दफ्तर')} ({categoryCounts.discom})
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
            <span>
              {t('EV Charging', 'ईवी चार्जिंग')} ({categoryCounts.ev})
            </span>
          </span>
        </div>
      </div>

      {notice && (
        <div className="flex items-start justify-between gap-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-200">
          <span>{notice}</span>
          <button
            type="button"
            aria-label={t('Dismiss notice', 'सूचना बंद करें')}
            onClick={() => setNotice(null)}
            className="text-teal-700 dark:text-teal-300 hover:opacity-75 shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start justify-between gap-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3.5 text-sm text-red-800 dark:text-red-300">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            aria-label={t('Dismiss error', 'त्रुटि बंद करें')}
            onClick={() => setError(null)}
            className="text-red-600 dark:text-red-300 hover:opacity-75 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
        {/* Map Canvas */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden h-[380px] sm:h-[460px] lg:h-[560px] relative">
          {keyLoading ? (
            <div className="h-full flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              <span>{t('Initializing Google Maps...', 'गूगल मैप्स लोड हो रहा है...')}</span>
            </div>
          ) : !mapsApiKey ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
              <MapPin className="h-8 w-8 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {t(
                  'Google Maps API key not detected in runtime environment.',
                  'रनटाइम में गूगल मैप्स कुंजी नहीं मिली।'
                )}
              </p>
              <p className="text-xs text-slate-500 max-w-md">
                {t(
                  'Ensure GOOGLE_MAPS_PLATFORM_KEY is set for this project and restart the server.',
                  'सुनिश्चित करें कि इस प्रोजेक्ट में गूगल मैप्स कुंजी सेट है और सर्वर रीस्टार्ट करें।'
                )}
              </p>
            </div>
          ) : (
            <GoogleMap
              defaultCenter={{ lat: initialCity.lat, lng: initialCity.lng }}
              defaultZoom={12}
              mapId="DEMO_MAP_ID"
              gestureHandling="auto"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
              onClick={() => setSelectedId(null)}
            >
              <EnergyMapInner
                target={target}
                categoryFilter={categoryFilter}
                customSearch={appliedSearch}
                searchTrigger={searchTrigger}
                language={language}
                onPlacesChange={handlePlacesChange}
                onStatusChange={handleStatusChange}
                onResolvedLocationFromSearch={handleResolvedLocationFromSearch}
                onSearchMapCenter={handleSearchMapCenter}
                selectedId={selectedId}
                onSelectId={setSelectedId}
                onBookmarkPlace={handleBookmarkPlace}
                bookmarkedIds={bookmarkedIds}
              />
            </GoogleMap>
          )}
        </div>

        {/* Places Results List */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 flex flex-col max-h-[460px] lg:max-h-none lg:h-[560px]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              {t(`Nearby Results (${places.length})`, `नज़दीकी स्थान (${places.length})`)}
            </h3>
            {loadingPlaces ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-teal-600 dark:text-teal-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{t('Searching...', 'खोज रहे हैं...')}</span>
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                {t('Click any place to focus', 'देखने के लिए क्लिक करें')}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto pt-3 space-y-2.5 pr-1">
            {loadingPlaces && places.length === 0 ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : places.length === 0 ? (
              <div className="text-center py-10 space-y-2">
                <MapPin className="h-6 w-6 text-slate-400 mx-auto" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'No matching places found in this area. Try searching another city, area, or PIN code.',
                    'इस क्षेत्र में कोई परिणाम नहीं मिला। कोई अन्य शहर, इलाका या पिन कोड खोजें।'
                  )}
                </p>
              </div>
            ) : (
              places.map((p) => {
                const isSelected = selectedId === p.id;
                const isSaved = Boolean(bookmarkedIds[p.id]);
                const catStyle = CATEGORY_CONFIG[p.category];
                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedId(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(p.id);
                      }
                    }}
                    className={`w-full text-left rounded-xl p-3.5 border transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/50'
                        : 'border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide ${catStyle.labelClass}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${catStyle.dotClass}`} />
                        <span>{t(catStyle.shortEn, catStyle.shortHi)}</span>
                      </span>

                      {p.rating !== null && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          {p.rating.toFixed(1)}
                          {p.ratingCount ? (
                            <span className="text-slate-400 font-normal ml-0.5">({p.ratingCount})</span>
                          ) : null}
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {p.name}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {p.address}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                      <a
                        href={p.mapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        <Navigation className="h-3 w-3" />
                        <span>{t('Directions', 'रास्ता देखें')}</span>
                      </a>

                      {p.phone && (
                        <a
                          href={`tel:${p.phone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:text-teal-600 truncate max-w-[115px]"
                        >
                          <Phone className="h-3 w-3 shrink-0" />
                          <span className="truncate">{p.phone}</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleBookmarkPlace(p);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 shrink-0"
                      >
                        {isSaved ? (
                          <>
                            <BookmarkCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>{t('Saved', 'सेव')}</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="h-3.5 w-3.5" />
                            <span>{t('Save', 'सेव करें')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0B1F3A] dark:text-white tracking-tight">
            {t('Solar, DISCOM & EV Energy Map', 'सोलर, बिजली दफ्तर व ईवी ऊर्जा मैप')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'Search any Indian city, locality, or PIN code to locate real solar installers, DISCOM offices, and EV charging stations.',
              'किसी भी भारतीय शहर, इलाके या पिन कोड में वास्तविक सोलर इंस्टॉलर, बिजली दफ्तर और ईवी चार्जिंग स्टेशन खोजें।'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t('Select Indian City', 'भारतीय शहर चुनें')}
            value={selectValue}
            onChange={(e) => {
              const found = INDIAN_CITIES.find((c) => c.name === e.target.value);
              if (found) {
                userInteractedRef.current = true;
                setError(null);
                setNotice(null);
                setTarget(found);
                setSearchInput('');
                setAppliedSearch('');
                setSelectedId(null);
              }
            }}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 px-3.5 py-2 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/40 max-w-[200px]"
          >
            {target.isCurrentLocation && (
              <option value="__my_location__">{t('My Current Location', 'मेरी वर्तमान लोकेशन')}</option>
            )}
            {target.isCustomArea && (
              <option value="__custom_area__">{t('Selected Map Area', 'चुना गया मैप क्षेत्र')}</option>
            )}
            {target.isSearchedLocation && (
              <option value="__searched_location__">{translateCity(target.name, language)}</option>
            )}
            {INDIAN_CITIES.map((c) => (
              <option key={c.name} value={c.name}>
                {translateCity(c.name, language)}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={locatingUser}
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {locatingUser ? (
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
            ) : (
              <LocateFixed className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            )}
            <span>{locatingUser ? t('Locating...', 'खोज रहे हैं...') : t('Near Me', 'मेरे पास')}</span>
          </button>
        </div>
      </div>

      {mapsApiKey ? (
        <APIProvider
          apiKey={mapsApiKey}
          language={initialLoaderLanguageRef.current}
          region="IN"
          libraries={['places', 'marker']}
        >
          {mapWorkspace}
        </APIProvider>
      ) : (
        mapWorkspace
      )}
    </div>
  );
}
