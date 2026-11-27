// Self-check for doctor.mjs. Run: node scripts/doctor.test.mjs
import assert from 'node:assert/strict';
import { isGuiHiddenNode, parseMacScutilProxy, readAsarVersion } from './doctor.mjs';

const data = Buffer.from(JSON.stringify({ name: 'x', version: '9.8.7' }));
const json = Buffer.from(JSON.stringify({ files: { 'package.json': { size: data.length, offset: '0' } } }));
const aligned = Math.ceil(json.length / 4) * 4;
const head = Buffer.alloc(16 + aligned);
head.writeUInt32LE(4, 0);
head.writeUInt32LE(8 + aligned, 4);
head.writeUInt32LE(4 + aligned, 8);
head.writeUInt32LE(json.length, 12);
json.copy(head, 16);
assert.equal(readAsarVersion(Buffer.concat([head, data])), '9.8.7');

assert.equal(parseMacScutilProxy('  HTTPEnable : 1\n  HTTPProxy : 127.0.0.1\n  HTTPPort : 7890\n'), '127.0.0.1:7890');
assert.equal(parseMacScutilProxy('  HTTPEnable : 0\n'), '');

assert.equal(isGuiHiddenNode('/opt/homebrew/bin/node', 'darwin'), true);
assert.equal(isGuiHiddenNode('/usr/local/bin/node', 'darwin'), true);
assert.equal(isGuiHiddenNode('/Users/me/.nvm/versions/node/v20/bin/node', 'darwin'), true);
assert.equal(isGuiHiddenNode('/usr/bin/node', 'darwin'), false);
assert.equal(isGuiHiddenNode('/opt/homebrew/bin/node', 'linux'), false);
assert.equal(isGuiHiddenNode('C:\\Program Files\\nodejs\\node.exe', 'win32'), false);
console.log('agy-doctor: all checks passed');
