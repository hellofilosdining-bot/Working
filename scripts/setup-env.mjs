#!/usr/bin/env node
/**
 * Reads the root .env and writes web/.env.local with the variables
 * that Next.js needs as NEXT_PUBLIC_* names.
 *
 * Run automatically before `npm run dev`.
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { networkInterfaces } from 'os';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir   = resolve(__dirname, '..');
const envPath   = resolve(rootDir, '.env');

if (!existsSync(envPath)) {
  console.error('\n❌  Root .env not found.\n   Copy .env.example → .env and fill in your Supabase credentials.\n');
  process.exit(1);
}

// Parse the root .env manually (no external deps needed here)
const lines = readFileSync(envPath, 'utf-8').split('\n');
const vars = {};
for (const line of lines) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eqIdx = trimmed.indexOf('=');
  if (eqIdx === -1) continue;
  const key = trimmed.slice(0, eqIdx).trim();
  const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
  vars[key] = val;
}

const supabaseUrl  = vars['SUPABASE_URL']       ?? '';
const anonKey      = vars['SUPABASE_ANON_KEY']  ?? '';
const port         = vars['PORT'] ?? '3000';
const addresses    = Object.entries(networkInterfaces()).flatMap(([name, entries]) =>
  (entries ?? [])
    .filter(({ family, internal, address }) =>
      family === 'IPv4' &&
      !internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)
    )
    .map(({ address }) => ({ name, address }))
);
addresses.sort((a, b) =>
  Number(!/wi-?fi|wireless|wlan/i.test(a.name)) - Number(!/wi-?fi|wireless|wlan/i.test(b.name))
);
const lanIp        = addresses[0]?.address;
const apiUrl       = `http://${lanIp ?? 'localhost'}:${port}`;

const webEnvLocal = `# Auto-generated from root .env — do not edit manually.
# Re-generated every time you run npm run dev from the project root.
NEXT_PUBLIC_SUPABASE_URL=${supabaseUrl}
NEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}
NEXT_PUBLIC_API_URL=${apiUrl}
`;

const webEnvPath = resolve(rootDir, 'web', '.env.local');
writeFileSync(webEnvPath, webEnvLocal, 'utf-8');
console.log('✅  web/.env.local written from root .env');
if (lanIp) {
  console.log(`LAN access: http://${lanIp}:3001 (open this on devices using the same Wi-Fi)`);
} else {
  console.warn('Could not detect a private LAN IPv4 address; other devices may not be able to connect.');
}
