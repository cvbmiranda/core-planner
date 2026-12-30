export type WeatherIconKind =
  'clear' | 'partly-cloudy' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow';

export interface WeatherInfo {
  city: string;
  temperature_c: number;
  apparent_c: number;
  condition: string;
  icon: WeatherIconKind;
  is_day: boolean;
}

const CACHE_TTL_MS = 20 * 60 * 1000;
const weatherCache = new Map<string, { expiresAt: number; data: WeatherInfo }>();

function mapWmoCode(code: number): { condition: string; icon: WeatherIconKind } {
  if (code === 0) return { condition: 'Céu limpo', icon: 'clear' };
  if (code === 1 || code === 2)
    return { condition: 'Parcialmente nublado', icon: 'partly-cloudy' };
  if (code === 3) return { condition: 'Nublado', icon: 'cloudy' };
  if (code === 45 || code === 48) return { condition: 'Neblina', icon: 'fog' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'Chuva', icon: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'Neve', icon: 'snow' };
  }
  if (code >= 95 && code <= 99) {
    return { condition: 'Tempestade', icon: 'storm' };
  }
  return { condition: 'Tempo estável', icon: 'partly-cloudy' };
}

interface GeoResult {
  results?: Array<{
    name?: string;
    admin1?: string;
    latitude?: number;
    longitude?: number;
  }>;
}

interface ForecastResponse {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    weather_code?: number;
    is_day?: number;
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getWeatherInfo(params: {
  lat?: number;
  lon?: number;
  city?: string;
}): Promise<WeatherInfo | null> {
  const isTest = process.env.NODE_ENV === 'test';
  if (isTest) return null;

  let lat = params.lat;
  let lon = params.lon;
  let cityLabel = params.city?.trim() || '';

  const cacheKey =
    lat !== undefined && lon !== undefined
      ? `coord:${lat.toFixed(2)},${lon.toFixed(2)}`
      : `city:${(cityLabel || 'São Paulo').toLowerCase()}`;

  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    if (lat === undefined || lon === undefined) {
      const searchCity = cityLabel || 'São Paulo';
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        searchCity
      )}&count=1&language=pt&format=json`;
      const geo = await fetchJsonWithTimeout<GeoResult>(geoUrl);
      const match = geo.results?.[0];
      if (match?.latitude !== undefined && match?.longitude !== undefined) {
        lat = match.latitude;
        lon = match.longitude;
        cityLabel = match.name || searchCity;
      } else {
        lat = -23.5505;
        lon = -46.6333;
        cityLabel = 'São Paulo';
      }
    } else if (!cityLabel) {
      cityLabel = 'Sua localização';
    }

    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code,is_day&timezone=auto`;
    const forecast = await fetchJsonWithTimeout<ForecastResponse>(forecastUrl);
    const cur = forecast.current;
    if (!cur || typeof cur.temperature_2m !== 'number') {
      return null;
    }

    const mapped = mapWmoCode(cur.weather_code ?? 0);
    const data: WeatherInfo = {
      city: cityLabel,
      temperature_c: Math.round(cur.temperature_2m),
      apparent_c: Math.round(cur.apparent_temperature ?? cur.temperature_2m),
      condition: mapped.condition,
      icon: mapped.icon,
      is_day: (cur.is_day ?? 1) === 1,
    };

    if (weatherCache.size > 200) {
      weatherCache.clear();
    }
    weatherCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data });
    return data;
  } catch {
    return null;
  }
}
