import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function collectJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return collectJsFiles(fullPath);
    if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) return [fullPath];
    return [];
  });
}

const files = [...collectJsFiles('src/lib'), ...collectJsFiles('test'), 'next.config.mjs'];
for (const file of files) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

console.log(`Frontend syntax check passed (${files.length} JS/MJS files).`);
