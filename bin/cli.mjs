#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cmd = process.argv[2] || 'install';
const dest = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'agy-doctor');

if (cmd === 'install') {
  fs.mkdirSync(dest, { recursive: true });
  for (const item of ['plugin.json', 'hooks.json', 'assets', 'scripts', 'skills', 'README.md', 'README.zh-CN.md', 'LICENSE']) {
    const src = path.join(root, item);
    if (fs.existsSync(src)) fs.cpSync(src, path.join(dest, item), { recursive: true, force: true });
  }
  console.log(`Installed agy-doctor -> ${dest}`);
} else if (cmd === 'uninstall') {
  fs.rmSync(dest, { recursive: true, force: true });
  console.log(`Removed ${dest}`);
} else if (cmd === 'check' || cmd === 'doctor') {
  await import(new URL('../scripts/doctor.mjs', import.meta.url).href);
} else {
  console.log('Usage: npx agy-doctor [install|uninstall|check]');
}
