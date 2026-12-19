import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

function countFiles(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      total += countFiles(full);
    } else if (entry.isFile()) {
      total += 1;
    }
  }
  return total;
}

const root = process.cwd();
const distDir = resolve(root, 'dist');
const indexPath = resolve(distDir, 'index.html');
const zipPath = resolve(root, 'dist.zip');

console.log('1/2 Building production bundle...');
execSync('npm run build', { stdio: 'inherit', cwd: root });

if (!existsSync(distDir)) {
  console.error('dist/ directory not found!');
  process.exit(1);
}

if (!existsSync(indexPath)) {
  console.error('dist/index.html not found! Archive root must contain index.html.');
  process.exit(1);
}

const indexHtml = readFileSync(indexPath, 'utf8');
if (indexHtml.includes('/sdk.js')) {
  console.error('dist/index.html still references legacy /sdk.js! Remove it before packing for GamePush.');
  process.exit(1);
}

const entryCount = countFiles(distDir);

if (existsSync(zipPath)) {
  rmSync(zipPath, { force: true });
}

console.log(`2/2 Packing dist.zip for GamePush distribution (${entryCount} files, POSIX paths)...`);
if (process.platform === 'win32') {
  const psScript = [
    'Add-Type -AssemblyName System.IO.Compression',
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    `$dist = '${distDir.replace(/'/g, "''")}'`,
    `$zipPath = '${zipPath.replace(/'/g, "''")}'`,
    '$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)',
    'try {',
    '  Get-ChildItem -Path $dist -Recurse -File | ForEach-Object {',
    "    $rel = $_.FullName.Substring($dist.Length + 1).Replace('\\', '/')",
    '    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null',
    '  }',
    '} finally { $zip.Dispose() }',
  ].join('\n');
  execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-r', zipPath, '.'], { cwd: distDir, stdio: 'inherit' });
}

const sizeKb = (statSync(zipPath).size / 1024).toFixed(1);
console.log(`Done! Created dist.zip (${entryCount} entries, ${sizeKb} KB)`);
