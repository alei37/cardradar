#!/usr/bin/env node
/**
 * 拼多多安全验证的“一键处理”窗口。
 *
 * 采集器撞到 psnl_verification.html 时会调用本脚本：在**主显示器**上打开一个
 * 可见的 Chrome 窗口，停在验证页并弹出桌面通知。用户点一次“安全验证”按钮即可，
 * 脚本检测到搜索结果恢复后自动关闭窗口并通知。
 *
 * 本脚本只负责“把人叫过来 + 把窗口摆到位”，不会、也不应该自动破解验证。
 *
 *   node tools/pdd-verify-window.mjs [--minutes=20]
 */
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSISTANT_DIR = process.env.PDD_ASSISTANT_PATH
  ? path.resolve(process.env.PDD_ASSISTANT_PATH)
  : path.resolve(ROOT, '..', 'dsh-pdd-web-assistant');
const ASSISTANT_ENTRY = path.join(ASSISTANT_DIR, 'lib', 'browser.js');
const PROBE_QUERY = '塞尔达 Switch 卡带';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    if (!arg.startsWith('--')) return [arg, true];
    const [key, ...rest] = arg.slice(2).split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const keepMinutes = Math.max(1, Number(args.minutes) || 20);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function notify(title, body, urgency = 'normal') {
  spawnSync('notify-send', ['-u', urgency, '-a', 'CardRadar', title, body], {
    env: process.env,
    timeout: 8000,
  });
}

/**
 * 找到主显示器（xrandr --listmonitors 里带 * 的那个）的可用区域，
 * 免得窗口又落到副屏/竖屏上，用户根本看不见。
 */
function primaryWindowPlacement() {
  const fallback = { x: 60, y: 60, width: 1400, height: 950 };
  try {
    const out = execFileSync('xrandr', ['--listmonitors'], { encoding: 'utf8', timeout: 5000 });
    const parsed = out
      .split('\n')
      .filter((line) => /^\s*\d+:/.test(line))
      .map((line) => {
        const match = line.match(/(\d+)\/\d+x(\d+)\/\d+\+(\d+)\+(\d+)/);
        if (!match) return null;
        const [, w, h, x, y] = match;
        return { primary: line.includes('+*'), width: Number(w), height: Number(h), x: Number(x), y: Number(y) };
      });
    const monitor = parsed.find((item) => item && item.primary) ?? parsed.find(Boolean);
    if (!monitor) return fallback;
    return {
      x: monitor.x + 60,
      y: monitor.y + 60,
      width: Math.max(900, Math.min(monitor.width - 160, 1500)),
      height: Math.max(650, Math.min(monitor.height - 180, 1000)),
    };
  } catch {
    return fallback;
  }
}

/**
 * Chrome 会用上次会话的窗口尺寸恢复，命令行里的 --window-position 往往不生效，
 * 所以启动后再用 xdotool 把最大的那个 Chrome 窗口搬到主屏。
 */
function placeChromeOnPrimary(placement) {
  try {
    const ids = execFileSync('xdotool', ['search', '--onlyvisible', '--class', 'chrome'], {
      encoding: 'utf8',
      timeout: 5000,
    })
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    let best = null;
    for (const id of ids) {
      const geo = execFileSync('xdotool', ['getwindowgeometry', '--shell', id], {
        encoding: 'utf8',
        timeout: 5000,
      });
      const width = Number((geo.match(/WIDTH=(\d+)/) ?? [])[1] ?? 0);
      const height = Number((geo.match(/HEIGHT=(\d+)/) ?? [])[1] ?? 0);
      if (!width || !height) continue;
      if (!best || width * height > best.area) best = { id, area: width * height };
    }
    if (!best) return null;
    execFileSync('xdotool', ['windowmove', '--sync', best.id, String(placement.x), String(placement.y)], { timeout: 5000 });
    execFileSync('xdotool', ['windowsize', '--sync', best.id, String(placement.width), String(placement.height)], { timeout: 5000 });
    execFileSync('xdotool', ['windowactivate', best.id], { timeout: 5000 });
    const geo = execFileSync('xdotool', ['getwindowgeometry', '--shell', best.id], { encoding: 'utf8', timeout: 5000 });
    return {
      id: best.id,
      x: Number((geo.match(/X=(-?\d+)/) ?? [])[1] ?? NaN),
      y: Number((geo.match(/Y=(-?\d+)/) ?? [])[1] ?? NaN),
      width: Number((geo.match(/WIDTH=(\d+)/) ?? [])[1] ?? NaN),
      height: Number((geo.match(/HEIGHT=(\d+)/) ?? [])[1] ?? NaN),
    };
  } catch {
    return null;
  }
}

async function main() {
  const placement = primaryWindowPlacement();
  process.env.PDD_WEB_EXTRA_ARGS = [
    process.env.PDD_WEB_EXTRA_ARGS || '',
    `--window-position=${placement.x},${placement.y}`,
    `--window-size=${placement.width},${placement.height}`,
    '--new-window',
  ]
    .filter(Boolean)
    .join(' ');

  const { PddWebSession } = await import(pathToFileURL(ASSISTANT_ENTRY).href);
  const session = new PddWebSession();

  // 采集器刚退出时浏览器锁可能还没释放，重试几次再放弃。
  for (let attempt = 1; ; attempt += 1) {
    try {
      await session._launch(false);
      break;
    } catch (error) {
      if (attempt >= 6) throw error;
      console.warn(`[verify-window] 浏览器启动失败（${error?.message ?? error}），3 秒后重试 ${attempt}/5`);
      await wait(3000);
    }
  }

  try {
    const page = session.page ?? (await session._newPage());
    const placed = placeChromeOnPrimary(placement);
    if (placed) console.log(`[verify-window] 窗口已归位 ${placed.x},${placed.y} ${placed.width}x${placed.height}`);
    else console.warn('[verify-window] 未能移动 Chrome 窗口（xdotool 不可用？），继续在默认位置显示');
    let data = { items: [] };
    try {
      data = await session._searchOnPage(page, { query: PROBE_QUERY, subsidy: false, sort: 'sales' }, {});
    } catch (error) {
      console.warn('[verify-window] 首次搜索失败，保持窗口等待人工处理：', error?.message ?? error);
    }
    const alreadyOpen = Array.isArray(data.items) && data.items.length > 0;
    if (alreadyOpen) {
      notify('CardRadar 采集已恢复', `安全检查已通过，搜索结果 ${data.items.length} 条。`);
      console.log('[verify-window] 验证已通过，无需人工处理');
      return;
    }
    if (!data.verification) {
      // 没有验证页、又拿不到结果，多半是限流：别拿窗口和通知打扰人。
      console.log(`[verify-window] 当前不是验证拦截（${data.blocked ? '限流/系统繁忙' : '结果为空'}），关闭窗口`);
      return;
    }
    notify('CardRadar 需要点一次拼多多安全验证', '窗口已打开并停在前台，点一下“安全验证”按钮即可恢复采集。');
    console.log(`[verify-window] 已在主屏 (${placement.x},${placement.y}) 打开验证窗口`);

    const deadline = Date.now() + keepMinutes * 60 * 1000;
    while (Date.now() < deadline) {
      await wait(4000);
      if (!session.browser || !session.browser.connected) break;
      const snapshot = await session._readSearchData(page).catch(() => null);
      if (snapshot && Array.isArray(snapshot.items) && snapshot.items.length > 0) {
        notify('CardRadar 采集已恢复', `安全验证通过，搜索结果 ${snapshot.items.length} 条；下一轮定时采集会继续补价。`);
        console.log(`[verify-window] 验证已通过（${snapshot.items.length} 条结果），窗口关闭`);
        return;
      }
    }
    console.log('[verify-window] 超时或窗口被关闭，验证未完成');
  } finally {
    await session._closeBrowser().catch(() => {});
  }
}

main().catch((error) => {
  console.error('[verify-window] fatal:', error?.message ?? error);
  process.exitCode = 1;
});
