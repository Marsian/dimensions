/**
 * 装载前冒烟测试：在 Node 里验证三件事，全部通过才允许装进 profile。
 *
 *   1. package.json 契约：声明了 dsh.client 就必须提供 exports["./client"]，
 *      且该文件存在 —— 缺这一条 DSH 会在 compose 阶段抛
 *      "declares dsh.client but exports no './client' bundle"，整个 profile 起不来。
 *   2. host 入口：exports["."] 指向的文件能 import 且导出 apply。
 *   3. client 入口：client.js 能执行到 __ModuleLoader__.load，导出 apply，
 *      且在最小 cordis ctx 上 apply() 不抛错（挡住「调用了没声明的服务」这类错误）。
 *
 * 这三条是最致命事故的防线。真实 UI 行为仍需重启后人工验收。
 */
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const here = new URL('./', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json', here), 'utf8'));
const problems = [];

// ---- 1. package.json 契约 ------------------------------------------------- //
const exportsMap = pkg.exports || {};
const hasClientDecl = Boolean(pkg.dsh && pkg.dsh.client);
const clientEntry = typeof exportsMap['./client'] === 'string'
  ? exportsMap['./client']
  : exportsMap['./client'] && (exportsMap['./client'].default || exportsMap['./client'].import);

if (hasClientDecl && !clientEntry) {
  problems.push('dsh.client 已声明，但 exports 里没有 "./client" 入口 —— DSH 会在 compose 阶段直接失败');
}
if (hasClientDecl && clientEntry && !existsSync(new URL(clientEntry, here))) {
  problems.push('exports["./client"] 指向的文件不存在: ' + clientEntry);
}
const mainEntry = typeof exportsMap['.'] === 'string'
  ? exportsMap['.']
  : exportsMap['.'] && (exportsMap['.'].default || exportsMap['.'].import);
if (!mainEntry) problems.push('exports 里没有 "." 主入口');
else if (!existsSync(new URL(mainEntry, here))) problems.push('exports["."] 指向的文件不存在: ' + mainEntry);

console.log('package.json 契约');
console.log('  dsh.client 声明   :', hasClientDecl ? '是' : '否');
console.log('  exports["./client"]:', clientEntry || '❌ 缺失');
console.log('  exports["."]      :', mainEntry || '❌ 缺失');

if (problems.length) {
  console.error('\n❌ 致命问题：');
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

// ---- 2. host 入口 --------------------------------------------------------- //
const host = await import(pathToFileURL(new URL(mainEntry, here).pathname).href);
if (typeof host.apply !== 'function') problems.push('host 入口没有导出 apply()');
console.log('host 入口         : apply()', typeof host.apply === 'function' ? '✅' : '❌');

// ---- 3. client 入口（最小 DOM + 最小 ctx） ------------------------------- //
const created = [];
const fakeEl = (tag) => {
  const el = {
    tagName: String(tag).toUpperCase(), style: { cssText: '' }, dataset: {}, children: [],
    className: '', textContent: '', innerHTML: '', id: '', parentNode: null, isConnected: true,
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    setAttribute() {}, getAttribute() { return null; },
    addEventListener() {}, removeEventListener() {},
    querySelector() { return null; }, querySelectorAll() { return []; },
    insertAdjacentElement() {}, closest() { return null; },
    getBoundingClientRect() { return { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }; },
  };
  created.push(el);
  return el;
};

globalThis.window = {
  __ModuleLoader__: { load: (def) => { globalThis.__def = def; } },
  addEventListener() {}, removeEventListener() {},
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  requestAnimationFrame: (fn) => { fn(); return 1; }, cancelAnimationFrame() {},
  innerWidth: 1440, innerHeight: 900,
};
globalThis.document = {
  body: fakeEl('body'), head: fakeEl('head'), documentElement: fakeEl('html'),
  createElement: fakeEl, getElementById: () => null,
  querySelector: () => null, querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {},
};
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.AbortController = class {
  constructor() { this.signal = { aborted: false, addEventListener() {}, removeEventListener() {} }; }
  abort() {}
};

const clientSrc = readFileSync(new URL(clientEntry, here), 'utf8');
await import('data:text/javascript,' + encodeURIComponent(clientSrc));

const def = globalThis.__def;
if (!def) problems.push('client.js 没有调用 window.__ModuleLoader__.load');
else {
  if (def.id !== pkg.name) problems.push('client 注册的 id 与包名不一致: ' + def.id + ' vs ' + pkg.name);
  const plugin = def.factory ? def.factory() : null;
  if (!plugin || typeof plugin.apply !== 'function') problems.push('client 的 factory 没有返回 apply()');
  else {
    const declared = new Set((pkg.dsh.client.inject || []).map((s) => s.split('/').pop().replace('dsh-client-', '').replace('dsh-client-ui-', '')));
    // inject 里声明的是包名，ctx 上暴露的是短名：locale / slots / conversation / sidebarRight ...
    const allowed = new Set(['effect', 'locale', 'slots', 'sessions', 'conversation', 'sidebarRight', 'sidebarRightTabs', 'contextMenus', 'layout', 'resources', 'uiSession', 'shortcuts', 'workspaces']);
    const used = new Set();
    const ctx = {
      effect(fn, label) {
        used.add('effect');
        const dispose = fn();
        if (dispose !== undefined && typeof dispose !== 'function') {
          problems.push('effect(' + label + ') 的返回值不是 disposer');
        }
        return dispose;
      },
      locale: { register() { used.add('locale'); }, bind() { used.add('locale'); return (k) => k; }, subscribe() { used.add('locale'); return () => {}; } },
      slots: { inject() { used.add('slots'); }, register() { used.add('slots'); } },
      sidebarRight: { commandTarget() { used.add('sidebarRight'); return undefined; } },
      sessions: { scope() { used.add('sessions'); return undefined; } },
      conversation: { input: { for() { used.add('conversation'); return undefined; } } },
    };
    try {
      plugin.apply(ctx);
    } catch (error) {
      problems.push('apply() 抛错: ' + error.message);
    }
    const undeclared = [...used].filter((n) => !allowed.has(n));
    if (undeclared.length) problems.push('apply 用到了未在 inject 声明的服务: ' + undeclared.join(', '));
    console.log('client 入口       : apply() 触达', [...used].sort().join('/') || '(无)');
  }
}

if (problems.length) {
  console.error('\n❌ 冒烟测试未通过：');
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

console.log('\n✅ 冒烟测试全部通过 —— 可以装进 profile（装完仍需重启人工验收）');
