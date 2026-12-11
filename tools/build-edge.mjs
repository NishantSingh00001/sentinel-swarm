import { build } from 'esbuild';
await build({ entryPoints: ['supabase/functions/ss-api/src.ts'], bundle: true, platform: 'neutral', outfile: 'supabase/functions/ss-api/index.ts', target: 'es2022', external: ['jsr:*'], format: 'esm', logLevel: 'info', mainFields: ['module', 'main'] });
