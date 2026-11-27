#!/usr/bin/env node
// agy-doctor: cross-platform health check for Google Antigravity (Windows / macOS / Linux).
// Usage: node doctor.mjs [--dir <workspace>] [--json]    full report
//        node doctor.mjs --quick                          SessionStart hook: warn if localization was overwritten
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';
const LOCALIZED_MARKERS = ['DOM_TRANSLATOR_INJECTION', 'menuTranslationMap'];
const PROXY_PORTS = [7890, 7897, 10809, 10808, 1080, 8080];
const ENDPOINTS = [
  ['Antigravity API', 'https://cloudcode-pa.googleapis.com/'],
  ['Antigravity API (daily)', 'https://daily-cloudcode-pa.googleapis.com/'],
  ['Google OAuth', 'https://oauth2.googleapis.com/'],
  ['GitHub', 'https://github.com/'],
  ['npm registry', 'https://registry.npmjs.org/'],
];

function run(cmd, args, timeout = 15000) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout, windowsHide: true });
  return { ok: !r.error && r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || r.error?.message || '').trim() };
}

const result = (name, status, detail, fix) => ({ name, status, detail, ...(fix ? { fix } : {}) });

export function findAsar() {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = IS_WIN
    ? [path.join(local, 'Programs', 'antigravity', 'resources', 'app.asar')]
    : IS_MAC
      ? [
          '/Applications/Antigravity.app/Contents/Resources/app.asar',
          path.join(os.homedir(), 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'app.asar'),
        ]
      : ['/usr/share/antigravity/resources/app.asar', '/opt/Antigravity/resources/app.asar'];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

// app.asar = [u32 4][u32 headerPickleSize][u32 payloadSize][u32 jsonLen][json...]; file data starts at 8 + headerPickleSize.
export function readAsarVersion(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const header = JSON.parse(buf.toString('utf8', 16, 16 + jsonLen));
  const entry = header.files?.['package.json'];
  if (!entry?.size || entry.unpacked) return null;
  const start = 8 + buf.readUInt32LE(4) + Number(entry.offset);
  return JSON.parse(buf.toString('utf8', start, start + entry.size)).version ?? null;
}

// GUI apps on macOS inherit a minimal PATH (/usr/bin:/bin:...), so a node
// installed by Homebrew/NVM/fnm may be invisible to plugin hooks even though
// it works in a login shell. Flag it as a hint, not a hard failure.
export function isGuiHiddenNode(nodePath, platform) {
  if (platform !== 'darwin') return false;
  const p = nodePath.replace(/\\/g, '/');
  return /\/(opt\/homebrew|usr\/local|Users\/[^/]+\/\.(nvm|fnm|volta))(\/|$)/.test(p);
}

function checkNode() {
  const major = Number(process.versions.node.split('.')[0]);
  const out = major >= 20
    ? [result('Node.js', 'ok', process.version)]
    : [result('Node.js', 'warn', `${process.version} 过旧`, '安装 Node.js 20+（agy-fast、agent-guard 等插件需要）')];
  if (isGuiHiddenNode(process.execPath, process.platform)) {
    out.push(result('Node.js GUI PATH', 'warn', `${process.execPath} 不在 GUI 默认 PATH 中`,
      '从 Dock 启动 Antigravity 时钩子可能因找不到 node 而静默失效。用终端启动客户端，或运行 launchctl setenv PATH "/opt/homebrew/bin:/usr/local/bin:$PATH" 后重启客户端'));
  }
  return out;
}

function checkInstall(asar, buf) {
  if (!asar) return result('Antigravity 安装', 'fail', '默认位置未找到 app.asar', '确认 Antigravity 已安装；自定义安装路径可忽略此项');
  let version = '未知';
  try { version = readAsarVersion(buf) || version; } catch {}
  const sysDrive = (process.env.SystemDrive || 'C:').toUpperCase();
  if (IS_WIN && !asar.toUpperCase().startsWith(sysDrive)) {
    return result('Antigravity 安装', 'warn', `v${version}，安装在非系统盘：${asar}`,
      '社区反馈非系统盘安装时自动更新容易出错并引发 "Agent terminated due to error"；建议装回默认位置');
  }
  return result('Antigravity 安装', 'ok', `v${version}（${path.dirname(path.dirname(asar))}）`);
}

function checkLocalization(asar, buf) {
  if (!asar) return result('中文汉化', 'skip', '未找到客户端');
  if (LOCALIZED_MARKERS.some((m) => buf.includes(m))) return result('中文汉化', 'ok', '客户端已汉化');
  if (fs.existsSync(`${asar}.bak`)) {
    return result('中文汉化', 'warn', '存在 app.asar.bak 但当前客户端未汉化，可能被客户端自动更新覆盖',
      '在 Antigravity-Chinese-Localization 目录运行「一键更新汉化」或 node localize.js --auto-restore（汉化包须与客户端版本一致）');
  }
  return result('中文汉化', 'skip', '未安装汉化');
}

function checkGit(dir) {
  const ver = run('git', ['--version']);
  if (!ver.ok) return [result('Git', 'fail', '未找到 git', '安装 Git 并加入 PATH')];
  const out = [result('Git', 'ok', ver.out.replace('git version ', 'v'))];
  const root = run('git', ['-C', dir, 'rev-parse', '--show-toplevel']);
  if (!root.ok) return out;
  const worktreeConfig = run('git', ['-C', root.out, 'config', '--get', 'extensions.worktreeConfig']).out;
  const trees = run('git', ['-C', root.out, 'worktree', 'list', '--porcelain']).out
    .split('\n').filter((l) => l.startsWith('worktree ')).length;
  if (worktreeConfig === 'true') {
    out.push(result('Git worktree 配置', 'warn', `${root.out} 启用了 extensions.worktreeConfig（${trees} 个 worktree）`,
      'Antigravity 内置 git 库无法解析该扩展，易导致工作区丢失或 "Agent terminated due to error"。确认不需要按 worktree 区分配置后运行：git config --unset extensions.worktreeConfig'));
  } else {
    out.push(result('Git worktree 配置', 'ok', `${root.out}（${trees} 个 worktree）`));
  }
  return out;
}

function probe(url, timeout = 6000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = https.request(url, { method: 'HEAD', timeout }, (res) => {
      res.resume();
      resolve({ ok: true, ms: Date.now() - t0 });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ ok: false, err: e.code || e.message }));
    req.end();
  });
}

function portOpen(port, timeout = 800) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port });
    const done = (ok) => { s.destroy(); resolve(ok); };
    s.setTimeout(timeout, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

function proxyReaches(port, target = 'github.com:443', timeout = 6000) {
  return new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, method: 'CONNECT', path: target, timeout });
    req.on('connect', (res, socket) => { socket.destroy(); resolve(res.statusCode === 200); });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', () => resolve(false));
    req.end();
  });
}

async function checkNetwork() {
  const probes = await Promise.all(ENDPOINTS.map(([, url]) => probe(url)));
  return ENDPOINTS.map(([name, url], i) => (probes[i].ok
    ? result(`直连 ${name}`, 'ok', `${probes[i].ms} ms`)
    : result(`直连 ${name}`, 'fail', `${new URL(url).host} 不可达（${probes[i].err}）`)));
}

export function parseMacScutilProxy(text) {
  if (!text) return '';
  const enabled = /HTTPS?Enable\s*:\s*1\b/.test(text);
  if (!enabled) return '';
  const host = text.match(/HTTPSProxy\s*:\s*(\S+)/)?.[1] || text.match(/HTTPProxy\s*:\s*(\S+)/)?.[1];
  const port = text.match(/HTTPSPort\s*:\s*(\d+)/)?.[1] || text.match(/HTTPPort\s*:\s*(\d+)/)?.[1];
  return host && port ? `${host}:${port}` : '';
}

function detectSystemProxy() {
  if (IS_WIN) {
    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
    const enabled = /0x1\b/.test(run('reg', ['query', key, '/v', 'ProxyEnable']).out);
    const server = run('reg', ['query', key, '/v', 'ProxyServer']).out.match(/REG_SZ\s+(\S+)/)?.[1];
    return enabled && server ? server : '';
  }
  if (IS_MAC) return parseMacScutilProxy(run('scutil', ['--proxy']).out);
  const mode = run('gsettings', ['get', 'org.gnome.system.proxy', 'mode']).out.replace(/'/g, '');
  if (mode === 'manual') {
    const host = run('gsettings', ['get', 'org.gnome.system.proxy.http', 'host']).out.replace(/'/g, '');
    const port = run('gsettings', ['get', 'org.gnome.system.proxy.http', 'port']).out;
    if (host && Number(port) > 0) return `${host}:${port}`;
  }
  return '';
}

async function checkProxy(network) {
  const env = ['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY'].map((k) => process.env[k] || process.env[k.toLowerCase()]).filter(Boolean);
  const gitProxy = run('git', ['config', '--global', '--get', 'http.proxy']).out;
  const sysProxy = detectSystemProxy();
  const flags = await Promise.all(PROXY_PORTS.map((p) => portOpen(p)));
  const open = PROXY_PORTS.filter((_, i) => flags[i]);
  let working = null;
  for (const port of open) {
    if (await proxyReaches(port)) { working = port; break; }
  }
  const detail = [
    `系统代理 ${sysProxy || '未启用'}`,
    `环境变量 ${env.join(', ') || '无'}`,
    `git http.proxy ${gitProxy || '未设置'}`,
    `本地代理端口 ${open.length ? open.join(', ') : '无'}${working ? `（${working} 可连 GitHub）` : ''}`,
  ].join('；');
  const directFail = network.some((r) => r.status === 'fail');
  if (directFail && working && !gitProxy) {
    return result('代理', 'warn', detail,
      `直连失败但本地代理可用。让 git 走代理：git config --global http.proxy http://127.0.0.1:${working}（客户端走系统代理时，直连失败可忽略）`);
  }
  if (directFail && !working && !sysProxy && !env.length) {
    return result('代理', 'fail', detail, '直连失败且未发现可用代理：检查网络，或启动代理软件后重试');
  }
  return result('代理', 'ok', detail);
}

function checkShellProfile() {
  if (IS_WIN) {
    const r = run('powershell', ['-NoLogo', '-NonInteractive', '-Command', 'exit 0'], 30000);
    const paths = run('powershell', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
      '$PROFILE.CurrentUserAllHosts; $PROFILE.CurrentUserCurrentHost']).out
      .split(/\r?\n/).filter((p) => p && fs.existsSync(p));
    if (!r.err) return result('Shell profile', 'ok', paths.length ? `加载无报错（${paths.join(', ')}）` : '无 profile');
    return result('Shell profile', 'warn',
      `PowerShell profile 报错，每条终端命令都会附带噪音并浪费 Token：${r.err.split(/\r?\n/)[0].slice(0, 160)}`,
      `检查 ${paths.join(' / ') || '$PROFILE'} 中报错的语句，用 try { } catch { } 包住或删除`);
  }
  const sh = process.env.SHELL || '/bin/sh';
  const r = run(sh, ['-lic', 'exit 0'], 10000);
  if (!r.err) return result('Shell profile', 'ok', `${path.basename(sh)} 加载无报错`);
  return result('Shell profile', 'warn',
    `${path.basename(sh)} 启动输出了 stderr 噪音：${r.err.split(/\r?\n/)[0].slice(0, 160)}`,
    '检查 ~/.zshrc 或 ~/.bashrc 中向 stderr 输出报错的初始化命令');
}

function parseJsonc(text) {
  try { return JSON.parse(text); } catch {}
  return JSON.parse(text.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/,(\s*[}\]])/g, '$1'));
}

function checkPlugins() {
  const root = path.join(os.homedir(), '.gemini', 'config', 'plugins');
  if (!fs.existsSync(root)) return result('插件配置', 'skip', '无插件目录');
  const problems = [];
  const names = new Map();
  const dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory());
  for (const d of dirs) {
    for (const file of ['plugin.json', 'mcp_config.json', 'hooks.json']) {
      const p = path.join(root, d.name, file);
      if (!fs.existsSync(p)) {
        if (file === 'plugin.json') problems.push(`${d.name}: 缺少 plugin.json`);
        continue;
      }
      try {
        const json = parseJsonc(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
        if (file === 'plugin.json') {
          const n = json.name || d.name;
          names.set(n, [...(names.get(n) || []), d.name]);
        }
      } catch (e) {
        problems.push(`${d.name}/${file}: 解析失败（${e.message.slice(0, 60)}）`);
      }
    }
  }
  for (const [n, ds] of names) if (ds.length > 1) problems.push(`插件名 "${n}" 重复：${ds.join(', ')}（只有一个会生效）`);
  return problems.length
    ? result('插件配置', 'warn', problems.join('；'), '修正上述文件；插件名冲突时修改其中一个 plugin.json 的 name')
    : result('插件配置', 'ok', `${dirs.length} 个插件，配置均可解析`);
}

export async function diagnose(dir) {
  const asar = findAsar();
  const buf = asar ? fs.readFileSync(asar) : null;
  const network = await checkNetwork();
  return [
    ...checkNode(),
    checkInstall(asar, buf),
    checkLocalization(asar, buf),
    ...checkGit(dir),
    ...network,
    await checkProxy(network),
    checkShellProfile(),
    checkPlugins(),
  ];
}

function quick() {
  const asar = findAsar();
  if (!asar) return {};
  const r = checkLocalization(asar, fs.readFileSync(asar));
  if (r.status !== 'warn') return {};
  const markdown = `**agy-doctor**：${r.detail}。\n\n修复：${r.fix}`;
  return { injectSteps: [{ systemMessage: { systemMessage: '', metadata: { user_markdown: markdown } } }] };
}

const ICON = { ok: '✅', warn: '⚠️', fail: '❌', skip: '⏭️' };

function print(results) {
  console.log(`agy-doctor 诊断报告  ${new Date().toLocaleString()}`);
  for (const r of results) {
    console.log(`${ICON[r.status]} ${r.name}: ${r.detail}`);
    if (r.fix) console.log(`   修复: ${r.fix}`);
  }
  const bad = results.filter((r) => r.status === 'warn' || r.status === 'fail').length;
  console.log(bad ? `\n共 ${bad} 项需要处理。` : '\n全部正常。');
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes('--quick')) {
    let out = {};
    try { out = quick(); } catch {}
    process.stdout.write(JSON.stringify(out));
  } else {
    const i = args.indexOf('--dir');
    const results = await diagnose(i >= 0 && args[i + 1] ? args[i + 1] : process.cwd());
    if (args.includes('--json')) console.log(JSON.stringify(results, null, 2));
    else print(results);
  }
}
