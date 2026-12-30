import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  LocateFixed,
  MapPin,
  Moon,
  Sun,
} from 'lucide-react';
import { apiRequest } from '../../shared/api/http';
import { formatLocalDatePtBR, getActiveTimeZone } from '../../shared/utils/date';

type WeatherIconKind =
  'clear' | 'partly-cloudy' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow';

interface WeatherInfo {
  city: string;
  temperature_c: number;
  apparent_c: number;
  condition: string;
  icon: WeatherIconKind;
  is_day: boolean;
}

interface GreetingHeaderProps {
  token: string;
  userName?: string | null;
  todayKey: string;
}

const CITY_STORAGE_KEY = 'core-planner:weather-city';

function getClockAndGreeting(
  timeZone: string,
  now: Date
): {
  greeting: string;
  clock: string;
  isNight: boolean;
} {
  try {
    const parts = new Intl.DateTimeFormat('pt-BR', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '12';
    const minStr = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const hour = Number(hourStr);
    const greeting =
      hour >= 5 && hour < 12
        ? 'Bom dia'
        : hour >= 12 && hour < 18
          ? 'Boa tarde'
          : 'Boa noite';
    return {
      greeting,
      clock: `${hourStr}:${minStr}`,
      isNight: hour < 5 || hour >= 18,
    };
  } catch {
    const hour = now.getHours();
    const greeting =
      hour >= 5 && hour < 12
        ? 'Bom dia'
        : hour >= 12 && hour < 18
          ? 'Boa tarde'
          : 'Boa noite';
    return {
      greeting,
      clock: `${String(hour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      isNight: hour < 5 || hour >= 18,
    };
  }
}

function WeatherGlyph({ icon, isDay }: { icon: WeatherIconKind; isDay: boolean }) {
  switch (icon) {
    case 'clear':
      return isDay ? (
        <Sun className="h-4.5 w-4.5 text-amber-500" strokeWidth={1.75} />
      ) : (
        <Moon className="h-4.5 w-4.5 text-indigo-400" strokeWidth={1.75} />
      );
    case 'partly-cloudy':
      return isDay ? (
        <CloudSun className="h-4.5 w-4.5 text-amber-500" strokeWidth={1.75} />
      ) : (
        <Cloud className="h-4.5 w-4.5 text-slate-400" strokeWidth={1.75} />
      );
    case 'cloudy':
      return <Cloud className="h-4.5 w-4.5 text-slate-400" strokeWidth={1.75} />;
    case 'fog':
      return <CloudFog className="h-4.5 w-4.5 text-slate-400" strokeWidth={1.75} />;
    case 'rain':
      return <CloudRain className="h-4.5 w-4.5 text-sky-500" strokeWidth={1.75} />;
    case 'storm':
      return <CloudLightning className="h-4.5 w-4.5 text-amber-500" strokeWidth={1.75} />;
    case 'snow':
      return <CloudSnow className="h-4.5 w-4.5 text-sky-300" strokeWidth={1.75} />;
  }
}

export function GreetingHeader({ token, userName, todayKey }: GreetingHeaderProps) {
  const tz = getActiveTimeZone();
  const [now, setNow] = useState<Date>(() => new Date());
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [cityOpen, setCityOpen] = useState(false);
  const [cityInput, setCityInput] = useState(() => {
    try {
      return localStorage.getItem(CITY_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [locating, setLocating] = useState(false);

  // Live clock tick every 15s
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Fetch initial weather (by saved city or default)
  useEffect(() => {
    let cancelled = false;
    const savedCity = (() => {
      try {
        return localStorage.getItem(CITY_STORAGE_KEY) || '';
      } catch {
        return '';
      }
    })();
    const qs = savedCity ? `?city=${encodeURIComponent(savedCity)}` : '';
    apiRequest<{ weather: WeatherInfo | null }>(`/integrations/weather${qs}`, { token })
      .then((res) => {
        if (!cancelled && res.weather) setWeather(res.weather);
      })
      .catch(() => {
        // Silent fallback if weather provider is unreachable
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSaveCity = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = cityInput.trim();
    if (!trimmed) return;
    try {
      localStorage.setItem(CITY_STORAGE_KEY, trimmed);
    } catch {
      // ignore storage errors
    }
    try {
      const res = await apiRequest<{ weather: WeatherInfo | null }>(
        `/integrations/weather?city=${encodeURIComponent(trimmed)}`,
        { token }
      );
      if (res.weather) setWeather(res.weather);
      setCityOpen(false);
    } catch {
      setCityOpen(false);
    }
  };

  const handleUseGeolocation = () => {
    if (!('geolocation' in navigator) || locating) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await apiRequest<{ weather: WeatherInfo | null }>(
            `/integrations/weather?lat=${latitude}&lon=${longitude}`,
            { token }
          );
          if (res.weather) setWeather(res.weather);
          setCityOpen(false);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
      },
      { timeout: 6000 }
    );
  };

  const { greeting, clock, isNight } = getClockAndGreeting(tz, now);
  const firstName = userName?.trim().split(/\s+/)[0] || '';

  return (
    <div className="relative flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
          {greeting}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 sm:text-sm dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span>{formatLocalDatePtBR(todayKey)}</span>
          </span>
          <span aria-hidden="true" className="opacity-40">
            ·
          </span>
          <span className="inline-flex items-center gap-1 font-medium tabular-nums text-slate-700 dark:text-slate-300">
            <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            {clock}
          </span>
        </p>
      </div>

      {/* Weather Pill */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setCityOpen((prev) => !prev)}
          title="Clique para alterar a cidade do clima"
          className="inline-flex items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2 text-left shadow-xs transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
        >
          {weather ? (
            <>
              <WeatherGlyph icon={weather.icon} isDay={weather.is_day} />
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {weather.temperature_c}°C
                  </span>
                  <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {weather.condition}
                  </span>
                </div>
                <p className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                  <MapPin className="h-2.5 w-2.5 shrink-0" strokeWidth={2} />
                  <span className="truncate">{weather.city}</span>
                </p>
              </div>
            </>
          ) : (
            <>
              {isNight ? (
                <Moon className="h-4 w-4 text-indigo-400" strokeWidth={1.75} />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" strokeWidth={1.75} />
              )}
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Definir cidade
              </span>
            </>
          )}
        </button>

        {cityOpen && (
          <div className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <form onSubmit={(e) => void handleSaveCity(e)} className="space-y-2.5">
              <label
                htmlFor="weather-city-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cidade para o clima
              </label>
              <input
                id="weather-city-input"
                type="text"
                maxLength={80}
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="Ex.: São Paulo, Curitiba..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleUseGeolocation}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <LocateFixed className="h-3 w-3" strokeWidth={1.75} />
                  {locating ? 'Localizando...' : 'Usar GPS'}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
