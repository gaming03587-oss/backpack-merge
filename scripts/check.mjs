import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = process.cwd();
const distDir = resolve(root, 'dist');
const zipPath = resolve(root, 'dist.zip');
const errors = [];

function fail(msg) {
  errors.push(msg);
  console.error(`  [FAIL] ${msg}`);
}

function ok(msg) {
  console.log(`  [OK]   ${msg}`);
}

console.log('Running release integrity check...');

if (!existsSync(distDir)) {
  fail('dist/ directory missing. Run npm run build first.');
  process.exit(1);
}

const indexPath = join(distDir, 'index.html');
if (!existsSync(indexPath)) {
  fail('dist/index.html missing.');
} else {
  const html = readFileSync(indexPath, 'utf8');
  if (/(?:src|href)=["']\/assets\//.test(html)) {
    fail('dist/index.html contains root-relative /assets/ path (must be ./assets/).');
  } else {
    ok('dist/index.html uses relative ./assets/ paths.');
  }
  if (!html.includes('onGPInit')) {
    fail('dist/index.html missing GamePush onGPInit hook.');
  } else {
    ok('GamePush SDK hook present in dist/index.html.');
  }
}

// Walk dist/ for 0-byte files and asset references
const allFiles = [];
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else allFiles.push(full);
  }
}
walk(distDir);

for (const f of allFiles) {
  if (statSync(f).size === 0) {
    fail(`Zero-byte file in dist/: ${f.slice(distDir.length + 1)}`);
  }
}
ok(`Checked ${allFiles.length} files in dist/ (no zero-byte files).`);

const textFiles = allFiles.filter((f) => /\.(html|js|css)$/.test(f));
const missingRefs = new Set();
let debugLeak = false;
const refRegex = /\.\/(assets\/[A-Za-z0-9._\-/]+\.(?:js|css|jpg|jpeg|png|webp|svg|woff2?))/g;

for (const f of textFiles) {
  const content = readFileSync(f, 'utf8');
  if (f.endsWith('.js') && (content.includes('GOD MODE:') || content.includes('__debug ready'))) {
    debugLeak = true;
  }
  let m;
  while ((m = refRegex.exec(content)) !== null) {
    const target = join(distDir, m[1]);
    if (!existsSync(target)) {
      missingRefs.add(m[1]);
    }
  }
}

if (debugLeak) {
  fail('DEV __debug code leaked into production JS bundle.');
} else {
  ok('No DEV __debug leaks in production JS.');
}

if (missingRefs.size > 0) {
  fail(`Missing referenced assets in dist/: ${[...missingRefs].join(', ')}`);
} else {
  ok('All referenced ./assets/* files exist in dist/.');
}

if (existsSync(zipPath)) {
  const sizeBytes = statSync(zipPath).size;
  const sizeMb = sizeBytes / (1024 * 1024);
  if (sizeMb > 10) {
    fail(`dist.zip is too large (${sizeMb.toFixed(2)} MB > 10 MB limit).`);
  } else {
    ok(`dist.zip size is ${(sizeBytes / 1024).toFixed(1)} KB.`);
  }
  if (process.platform === 'win32') {
    const out = execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/'/g, "''")}'); try { $z.Entries | ForEach-Object { $_.FullName } } finally { $z.Dispose() }`,
      ],
      { encoding: 'utf8' },
    );
    const entries = out.split(/\r?\n/).filter(Boolean);
    if (!entries.includes('index.html')) {
      fail('dist.zip does not contain index.html at archive root.');
    } else {
      ok('dist.zip contains index.html at root.');
    }
    if (entries.some((e) => e.includes('\\'))) {
      fail('dist.zip contains backslash paths (must be POSIX /).');
    } else {
      ok('dist.zip uses POSIX / separators.');
    }
  }
} else {
  fail('dist.zip missing.');
}

if (errors.length > 0) {
  console.error(`\nCheck failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log('\nAll release integrity checks passed!');
