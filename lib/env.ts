export type AppMode = 'live' | 'cached';

export interface EnvStatus {
  missing: string[];
  mode: AppMode;
  requestedMode: AppMode;
  missingSources: string[];
  appUrl: string;
  hasRedis: boolean;
  hasGfw: boolean;
  hasGemini: boolean;
}

function readEnvValue(name: string): string {
  const raw = process.env[name];
  return typeof raw === 'string' ? raw.trim() : '';
}

export function getEnvStatus(): EnvStatus {
  const gfwKey = readEnvValue('GFW_API_KEY');
  const geminiKey = readEnvValue('GEMINI_API_KEY');
  const redisUrl = readEnvValue('UPSTASH_REDIS_REST_URL');
  const redisToken = readEnvValue('UPSTASH_REDIS_REST_TOKEN');
  const appUrl = readEnvValue('NEXT_PUBLIC_APP_URL') || 'http://localhost:3000';
  const rawDemoMode = readEnvValue('DEMO_MODE').toLowerCase();

  const hasGfw = gfwKey.length > 0;
  const hasGemini = geminiKey.length > 0;
  const hasRedis = redisUrl.length > 0 && redisToken.length > 0;

  const missing: string[] = [];
  const missingSources: string[] = [];

  if (!hasGfw) {
    missing.push('GFW_API_KEY');
    missingSources.push('Global Nature Watch Data API');
  }
  if (!hasGemini) {
    missing.push('GEMINI_API_KEY');
    missingSources.push('Gemini');
  }

  const requestedMode: AppMode = rawDemoMode === 'cached' ? 'cached' : 'live';
  const mode: AppMode =
    requestedMode === 'cached' || missing.length > 0 ? 'cached' : 'live';

  return {
    missing,
    mode,
    requestedMode,
    missingSources,
    appUrl,
    hasRedis,
    hasGfw,
    hasGemini,
  };
}
