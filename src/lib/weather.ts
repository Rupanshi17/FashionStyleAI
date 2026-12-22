import type { WeatherInfo } from '../types.ts';

function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear skies';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 49) return 'Misty / Foggy';
  if (code <= 57) return 'Light drizzle';
  if (code <= 67) return 'Rain showers';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Passing rain';
  if (code <= 99) return 'Thunderstorms';
  return 'Mild conditions';
}

function buildDressingTip(tempC: number, condition: string, humidity: number): string {
  const lower = condition.toLowerCase();
  if (lower.includes('rain') || lower.includes('drizzle') || lower.includes('storm')) {
    return 'Opt for water-resistant outerwear, structured ankle boots, and fabrics that dry cleanly.';
  }
  if (tempC >= 28) {
    return humidity > 70
      ? 'Reach for breathable linen, light silk, or loose cotton silhouettes and skip heavy layering.'
      : 'Light breathable separates and sunglasses keep the silhouette crisp in the heat.';
  }
  if (tempC >= 20) {
    return 'Ideal for tailored separates, light knitwear, or a midi dress with an optional light trench.';
  }
  if (tempC >= 12) {
    return 'Layer fine cashmere or merino beneath structured outerwear with polished leather boots.';
  }
  return 'Prioritize warm wool layering, high necklines, structured coats, and insulated footwear.';
}

export async function fetchLiveWeather(rawCity: string): Promise<WeatherInfo> {
  const city = rawCity.trim().slice(0, 80) || 'Singapore';
  const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
  geoUrl.searchParams.set('name', city);
  geoUrl.searchParams.set('count', '1');
  geoUrl.searchParams.set('language', 'en');
  geoUrl.searchParams.set('format', 'json');

  const geoRes = await fetch(geoUrl.toString(), { signal: AbortSignal.timeout(6000) });
  if (!geoRes.ok) {
    throw new Error('Weather geocoding service is temporarily unavailable.');
  }
  const geoJson = (await geoRes.json()) as {
    results?: Array<{ name: string; country: string; latitude: number; longitude: number }>;
  };
  const place = geoJson.results?.[0];
  if (!place) {
    throw new Error(`Could not locate weather for "${city}". Try a major city name.`);
  }

  const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
  forecastUrl.searchParams.set('latitude', String(place.latitude));
  forecastUrl.searchParams.set('longitude', String(place.longitude));
  forecastUrl.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',
  );

  const weatherRes = await fetch(forecastUrl.toString(), { signal: AbortSignal.timeout(6000) });
  if (!weatherRes.ok) {
    throw new Error('Weather forecast service is temporarily unavailable.');
  }
  const weatherJson = (await weatherRes.json()) as {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      apparent_temperature: number;
      weather_code: number;
      wind_speed_10m: number;
    };
  };

  const c = weatherJson.current;
  const condition = describeWeatherCode(c.weather_code);
  const temperatureC = Math.round(c.temperature_2m);
  const feelsLikeC = Math.round(c.apparent_temperature);
  const humidity = Math.round(c.relative_humidity_2m);
  const windKmh = Math.round(c.wind_speed_10m);

  return {
    city: place.name,
    country: place.country || '',
    temperatureC,
    feelsLikeC,
    humidity,
    windKmh,
    condition,
    dressingTip: buildDressingTip(temperatureC, condition, humidity),
    updatedAt: new Date().toISOString(),
  };
}
