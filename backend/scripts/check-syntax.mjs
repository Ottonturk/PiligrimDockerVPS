import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function collectJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return collectJsFiles(fullPath);
    if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) return [fullPath];
    return [];
  });
}

const files = [...collectJsFiles('src'), ...collectJsFiles('test')];
for (const file of files) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

console.log(`Backend syntax check passed (${files.length} files).`);
