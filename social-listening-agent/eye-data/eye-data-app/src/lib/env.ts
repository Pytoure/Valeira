function envString(name: string, fallback = ''): string {
  const value = process.env[name];
  return typeof value === 'string' ? value : fallback;
}

function normalizeBaseUrl(raw: string) {
  return raw.trim().replace(/\/+$/, '');
}

const defaultNatBaseUrl =
  process.env.NODE_ENV === 'development' ? 'http://127.0.0.1:8001' : '';

export const env = {
  nat: {
    baseUrl: normalizeBaseUrl(
      envString('NAT_BASE_URL') || envString('NEXT_PUBLIC_NAT_BASE_URL', defaultNatBaseUrl),
    ),
    chatModel: envString('NAT_CHAT_MODEL', 'eye-data'),
  },
  brightdata: {
    token: envString('BRIGHTDATA_API_TOKEN') || envString('API_TOKEN'),
    zone:
      envString('BRIGHTDATA_WEB_UNLOCKER_ZONE') ||
      envString('BRIGHTDATA_UNLOCKER_ZONE') ||
      envString('WEB_UNLOCKER_ZONE') ||
      'mcp_unlocker',
    serpZone: envString('BRIGHTDATA_SERP_ZONE') || envString('BRIGHTDATA_SERP_ZONE_NAME') || '',
  },
};

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL);
}

export function hasBrightData() {
  return Boolean(env.brightdata.token && env.brightdata.zone);
}

export function hasNat() {
  return Boolean(env.nat.baseUrl);
}

export function brightDataSerpZone() {
  return env.brightdata.serpZone || env.brightdata.zone;
}

export function natUrl(path: string) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${env.nat.baseUrl}${normalizedPath}`;
}
