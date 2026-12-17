import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const root = process.cwd();
const envPath = path.join(root, '.env');
const env = {};
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([\w]+)\s*=\s*(.*)?\s*$/);
    if (!match) continue;
    env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2').trim();
  }
}
for (const [key, value] of Object.entries(env)) process.env[key] ??= value;

fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.cpSync(path.join(root, 'public'), path.join(root, 'dist'), { recursive: true });
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('/src/app.js', '/app.js');
fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);

const context = await esbuild.context({
  entryPoints: [path.join(root, 'src', 'app.js')],
  outfile: path.join(root, 'dist', 'app.js'),
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  sourcemap: true,
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.VITE_SUPABASE_URL || ''),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(process.env.VITE_SUPABASE_ANON_KEY || ''),
    'import.meta.env.VITE_JAMENDO_CLIENT_ID': JSON.stringify(process.env.VITE_JAMENDO_CLIENT_ID || ''),
  },
});

await context.watch();
const result = await context.serve({
  host: '127.0.0.1',
  port: 4173,
  servedir: path.join(root, 'dist'),
});

console.log(`SONORA running at http://${result.host}:${result.port}`);
