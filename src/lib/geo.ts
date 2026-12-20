let country = '';

export const geoCountry = (): string => country;

export async function loadGeo(): Promise<void> {
  try {
    const response = await fetch('/api/v1/geo', { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return;
    const body = (await response.json()) as { uc?: string };
    if (body.uc && /^\d{1,4}$/.test(body.uc)) country = body.uc;
  } catch {
    country = '';
  }
}
