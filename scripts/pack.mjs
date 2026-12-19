import { execFileSync, execSync } from 'node:child_process';
import { existsSync, rmSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const distDir = resolve(root, 'dist');
const zipPath = resolve(root, 'dist.zip');

console.log('1/2 Building production bundle...');
execSync('npm run build', { stdio: 'inherit', cwd: root });

if (!existsSync(distDir)) {
  console.error('dist/ directory not found!');
  process.exit(1);
}

if (existsSync(zipPath)) {
  rmSync(zipPath, { force: true });
}

console.log('2/2 Packing dist.zip for Yandex Games (POSIX paths)...');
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
console.log(`Done! Created dist.zip (${sizeKb} KB)`);
