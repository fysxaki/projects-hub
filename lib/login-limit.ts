import "server-only";

// 登录失败次数限制，防止脚本不停猜密码。
// 存在进程内存里：服务只跑一个进程，重启会清零，这对防暴力猜测足够了。

const WINDOW_MS = 15 * 60_000;
// 单个 IP：15 分钟内错 5 次，锁 15 分钟
const IP_MAX_FAILS = 5;
const IP_LOCK_MS = 15 * 60_000;
// 全站兜底：换 IP 轮番猜时，15 分钟内总共错 30 次就整体锁 15 分钟（你自己也会被锁，等一会儿就好）
const GLOBAL_MAX_FAILS = 30;
const GLOBAL_LOCK_MS = 15 * 60_000;

interface Entry {
  fails: number[];
  lockedUntil: number;
}

const byIp = new Map<string, Entry>();
const site: Entry = { fails: [], lockedUntil: 0 };

// nginx 用 $remote_addr 覆盖 X-Real-IP，客户端伪造不了；本地开发没有这个头，统一算一个
export function clientIp(request: Request): string {
  return request.headers.get("x-real-ip")?.trim() || "local";
}

function prune(entry: Entry, now: number) {
  entry.fails = entry.fails.filter((t) => now - t < WINDOW_MS);
}

/** 当前是否被锁；返回还要等多少秒，没锁返回 0 */
export function lockedSeconds(ip: string, now = Date.now()): number {
  const until = Math.max(site.lockedUntil, byIp.get(ip)?.lockedUntil ?? 0);
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

export function recordFailure(ip: string, now = Date.now()) {
  // 防止大量不同 IP 把内存撑大：顺手清掉过期记录
  if (byIp.size > 1000) {
    for (const [k, e] of byIp) {
      prune(e, now);
      if (e.fails.length === 0 && e.lockedUntil <= now) byIp.delete(k);
    }
  }

  const entry = byIp.get(ip) ?? { fails: [], lockedUntil: 0 };
  prune(entry, now);
  entry.fails.push(now);
  if (entry.fails.length >= IP_MAX_FAILS) {
    entry.lockedUntil = now + IP_LOCK_MS;
    entry.fails = [];
  }
  byIp.set(ip, entry);

  prune(site, now);
  site.fails.push(now);
  if (site.fails.length >= GLOBAL_MAX_FAILS) {
    site.lockedUntil = now + GLOBAL_LOCK_MS;
    site.fails = [];
  }
}

export function recordSuccess(ip: string) {
  byIp.delete(ip);
}
