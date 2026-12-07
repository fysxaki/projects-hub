"use client";

import CanadaEETracker from "@/components/CanadaEETracker";
import SprintTasks from "@/components/SprintTasks";
import EscapePlan from "@/components/EscapePlan";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import type {
  Country,
  Criterion,
  CriterionKey,
  Route,
  baseline as Baseline,
  plan as Plan,
} from "@/private/escape-data";
import type { EEPhase, ScoreScenario, Sprint } from "@/private/canada-ee";
import type { EEDraws } from "@/lib/escape/ee-draws";
import type { EscapeUpdate, Impact } from "@/lib/escape/store";

// 数据由服务端页面在鉴权后以 props 传入（data.ts / store.ts 都是 server-only）
type HubRoute = Omit<Route, "scores"> & {
  scores: Partial<Record<CriterionKey, number>>;
  override: { note: string; updatedAt: number } | null;
};

interface Props {
  criteria: Criterion[];
  countries: Country[];
  baseline: typeof Baseline;
  plan: typeof Plan;
  routes: HubRoute[];
  updates: EscapeUpdate[];
  draws: EEDraws | null;
  excluded: { name: string; reason: string }[];
  ee: {
    subtitle: string;
    phases: EEPhase[];
    scenarios: ScoreScenario[];
    cutoffRange: { low: number; high: number; safe: number };
    reminders: string[];
    premise: string;
    sprint: Sprint;
  };
}

// 所有跑路相关内容在一个页面里按标签切换；标签记在网址 # 后面，刷新或分享链接能回到同一个标签
const TABS = [
  { id: "overview", label: "总览" },
  { id: "plan", label: "行动计划" },
  { id: "canada", label: "加拿大 EE" },
  { id: "passport", label: "护照与迁移" },
  { id: "news", label: "动态" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function tabFromHash(): TabId {
  const h = window.location.hash.slice(1);
  return TABS.some((t) => t.id === h) ? (h as TabId) : "overview";
}

// 只存手动改过的权重，这样以后调整默认值能生效；旧 key 存的是整份快照，弃用
const WEIGHTS_KEY = "projects-hub:escape-weights-v2";
const LEGACY_WEIGHTS_KEY = "projects-hub:escape-weights";
const REFRESH_MS = 5 * 60_000;

const IMPACT_STYLE: Record<Impact, { label: string; cls: string }> = {
  positive: { label: "利好", cls: "text-emerald-400 border-emerald-400/30" },
  negative: { label: "利空", cls: "text-rose-400 border-rose-400/30" },
  neutral: { label: "中性", cls: "text-zinc-300 border-white/15" },
};

function loadWeights(defaults: Record<string, number>): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(WEIGHTS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out = { ...defaults };
    for (const k of Object.keys(defaults)) {
      const v = parsed[k];
      if (typeof v === "number" && v >= 0 && v <= 3) out[k] = v;
    }
    return out;
  } catch {
    return defaults;
  }
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString("zh-CN", {
    month: "numeric",
    day: "numeric",
  });
}

export default function EscapeHub({
  criteria,
  countries,
  baseline,
  plan,
  routes,
  updates,
  draws,
  excluded,
  ee,
}: Props) {
  const router = useRouter();
  const defaults = Object.fromEntries(
    criteria.map((c) => [c.key, c.defaultWeight]),
  );
  const [weights, setWeights] = useState<Record<string, number>>(defaults);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showWeights, setShowWeights] = useState(false);
  const [tab, setTab] = useState<TabId>("overview");

  useEffect(() => {
    const sync = () => setTab(tabFromHash());
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const selectTab = (id: TabId) => {
    setTab(id);
    window.history.replaceState(
      null,
      "",
      id === "overview" ? window.location.pathname : `#${id}`,
    );
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 从本地缓存初始化的必要写法
    setWeights(
      loadWeights(
        Object.fromEntries(criteria.map((c) => [c.key, c.defaultWeight])),
      ),
    );
    setLoaded(true);
  }, [criteria]);

  useEffect(() => {
    if (!loaded) return;
    try {
      const changed = Object.fromEntries(
        criteria
          .filter((c) => weights[c.key] !== c.defaultWeight)
          .map((c) => [c.key, weights[c.key]]),
      );
      window.localStorage.removeItem(LEGACY_WEIGHTS_KEY);
      if (Object.keys(changed).length === 0) {
        window.localStorage.removeItem(WEIGHTS_KEY);
      } else {
        window.localStorage.setItem(WEIGHTS_KEY, JSON.stringify(changed));
      }
    } catch {
      /* 隐私模式等写入失败，忽略 */
    }
  }, [weights, loaded, criteria]);

  // 页面开着时定期拉服务端最新数据（调研任务写入后无需手动刷新）
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  const countryMap = new Map(countries.map((c) => [c.code, c]));
  const routeMap = new Map(routes.map((r) => [r.id, r]));

  const scoreOf = (r: HubRoute, key: CriterionKey): number =>
    r.scores[key] ??
    countryMap.get(r.country)?.scores[key as keyof Country["scores"]] ??
    0;

  const totalWeight = criteria.reduce((n, c) => n + (weights[c.key] ?? 0), 0);
  const ranked = routes
    .map((r) => {
      const sum = criteria.reduce(
        (n, c) => n + scoreOf(r, c.key) * (weights[c.key] ?? 0),
        0,
      );
      return { route: r, total: totalWeight ? sum / totalWeight : 0 };
    })
    .sort((a, b) => b.total - a.total);
  const baselineTotal = totalWeight
    ? criteria.reduce(
        (n, c) => n + baseline.scores[c.key] * (weights[c.key] ?? 0),
        0,
      ) / totalWeight
    : 0;
  // 对照行插在第一条低于它的路线之前；全部高于它就放最后
  const baselineAt = (() => {
    const i = ranked.findIndex((x) => x.total < baselineTotal);
    return i === -1 ? ranked.length : i;
  })();
  const baselineOpen = openId === "__baseline";
  const baselineRow = (
    <li
      key="__baseline"
      className="rounded-xl border border-dashed border-white/20 bg-transparent"
    >
      <button
        onClick={() => setOpenId(baselineOpen ? null : "__baseline")}
        className="flex w-full items-start gap-3 p-4 text-left"
      >
        <span className="mt-0.5 w-5 shrink-0 font-mono text-sm text-zinc-500">
          —
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-zinc-200">
              {baseline.flag} {baseline.name}
            </span>
            <span className="rounded-full border border-white/10 px-2 py-0.5 text-xs text-zinc-400">
              对照基准
            </span>
          </span>
          <span className="mt-1 block text-sm leading-6 text-zinc-300">
            {baselineAt === 0
              ? "所有出国路线都不如现状，按当前权重不值得走"
              : `这条线以上的 ${baselineAt} 条路线比现状好`}
          </span>
        </span>
        <span className="shrink-0 text-right font-mono text-lg text-zinc-300">
          {baselineTotal.toFixed(1)}
        </span>
      </button>
      {baselineOpen && (
        <div className="space-y-4 border-t border-white/10 px-4 pb-4 pt-3 text-sm">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
            {criteria.map((c) => (
              <div key={c.key} className="flex justify-between text-xs">
                <span className="text-zinc-400">{c.label}</span>
                <span className="font-mono text-zinc-200">
                  {baseline.scores[c.key]}
                </span>
              </div>
            ))}
          </div>
          <ul className="space-y-1 text-zinc-200">
            {baseline.notes.map((t) => (
              <li key={t} className="flex gap-2">
                <span className="text-zinc-400">·</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {baseline.sources.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="text-zinc-300 hover:text-zinc-200"
              >
                {src.label} ↗
              </a>
            ))}
          </div>
        </div>
      )}
    </li>
  );

  const digest = updates.find((u) => u.kind === "digest");
  const news = updates.filter((u) => u.kind === "news");

  return (
    <div className="mt-2">
      <p className="text-sm text-zinc-300">
        汇总所有可走的路线，按你的条件打分排序；每周自动调研最新政策，加拿大邀请轮次直接读官方数据。
      </p>

      <nav className="sticky top-0 z-10 -mx-6 mt-6 overflow-x-auto border-b border-white/10 bg-zinc-950/90 px-6 backdrop-blur sm:-mx-12 sm:px-12">
        <div className="flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => selectTab(t.id)}
              className={`shrink-0 border-b-2 px-3 py-3 text-sm transition ${
                tab === t.id
                  ? "border-sky-400 font-medium text-zinc-100"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <div className="mt-8 space-y-12">
        {tab === "overview" && (
          <>
            {/* 本周结论 */}
            <section className="rounded-2xl border border-white/10 bg-zinc-900 p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold tracking-tight">
                  本周结论
                </h2>
                {digest && (
                  <span className="font-mono text-xs text-zinc-400">
                    {formatDate(digest.createdAt)} 更新
                  </span>
                )}
              </div>
              {digest ? (
                <>
                  <p className="mt-2 text-sm font-medium text-zinc-200">
                    {digest.title}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-6 text-zinc-200">
                    {digest.summary}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-zinc-300">
                  还没有自动调研记录，第一次运行后会出现在这里。
                </p>
              )}
            </section>
          </>
        )}

        {tab === "plan" && <EscapePlan plan={plan} />}

        {/* 排名 */}
        {tab === "overview" && (
          <section>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-semibold tracking-tight">路线排名</h2>
              <button
                onClick={() => setShowWeights((v) => !v)}
                className="text-xs text-zinc-300 underline-offset-4 hover:text-zinc-200 hover:underline"
              >
                {showWeights ? "收起权重" : "调整权重"}
              </button>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              分数是 Claude
              的初评（1–5），自动调研发现新政策时会改分；权重按你的偏好调，只存在这台设备。
            </p>

            {showWeights && (
              <div className="mt-4 grid gap-3 rounded-xl border border-white/10 bg-zinc-900 p-4 sm:grid-cols-2">
                {criteria.map((c) => (
                  <label
                    key={c.key}
                    className="flex items-center gap-3 text-sm"
                  >
                    <span
                      className="w-24 shrink-0 text-zinc-200"
                      title={c.hint}
                    >
                      {c.label}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={0.5}
                      value={weights[c.key] ?? 0}
                      onChange={(e) =>
                        setWeights((w) => ({
                          ...w,
                          [c.key]: Number(e.target.value),
                        }))
                      }
                      className="flex-1 accent-sky-500"
                    />
                    <span className="w-9 text-right font-mono text-xs text-zinc-300">
                      ×{weights[c.key] ?? 0}
                    </span>
                  </label>
                ))}
                <button
                  onClick={() => setWeights(defaults)}
                  className="justify-self-start text-xs text-zinc-400 hover:text-zinc-200"
                >
                  恢复默认
                </button>
              </div>
            )}

            <ol className="mt-4 space-y-2">
              {ranked.map(({ route: r, total }, i) => {
                const country = countryMap.get(r.country);
                const open = openId === r.id;
                const related = news.filter((u) => u.routeId === r.id);
                return (
                  <Fragment key={r.id}>
                    {i === baselineAt && baselineRow}
                    <li
                      className={`rounded-xl border bg-zinc-900 transition ${
                        i === 0
                          ? "border-sky-400/40"
                          : "border-white/10 hover:border-white/15"
                      }`}
                    >
                      <button
                        onClick={() => setOpenId(open ? null : r.id)}
                        className="flex w-full items-start gap-3 p-4 text-left"
                      >
                        <span className="mt-0.5 w-5 shrink-0 font-mono text-sm text-zinc-400">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-zinc-100">
                              {country?.flag} {country?.name} · {r.name}
                            </span>
                            <span className="rounded-full border border-white/10 px-2 py-0.5 text-xs text-zinc-300">
                              {r.category}
                            </span>
                            {i === 0 && (
                              <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs text-sky-300">
                                当前最优
                              </span>
                            )}
                            {related.length > 0 && (
                              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">
                                {related.length} 条新消息
                              </span>
                            )}
                          </span>
                          <span className="mt-1 block text-sm leading-6 text-zinc-300">
                            {r.summary}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block font-mono text-lg text-zinc-100">
                            {total.toFixed(1)}
                          </span>
                          <span className="block h-1 w-14 overflow-hidden rounded-full bg-white/5">
                            <span
                              className="block h-full rounded-full bg-gradient-to-r from-rose-500 to-sky-500"
                              style={{ width: `${(total / 5) * 100}%` }}
                            />
                          </span>
                        </span>
                      </button>

                      {open && (
                        <div className="space-y-4 border-t border-white/10 px-4 pb-4 pt-3 text-sm">
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                            {criteria.map((c) => (
                              <div
                                key={c.key}
                                className="flex justify-between text-xs"
                              >
                                <span className="text-zinc-400">{c.label}</span>
                                <span className="font-mono text-zinc-200">
                                  {scoreOf(r, c.key)}
                                </span>
                              </div>
                            ))}
                          </div>
                          {r.override && (
                            <p className="text-xs text-amber-300/90">
                              {formatDate(r.override.updatedAt)} 调研改分：
                              {r.override.note}
                            </p>
                          )}
                          {country && (
                            <p className="text-xs text-zinc-400">
                              {country.name}：{country.note}
                            </p>
                          )}
                          {country && (
                            <p className="text-xs text-zinc-400">
                              护照与迁移：{country.onward}
                            </p>
                          )}
                          <ul className="space-y-1 text-zinc-200">
                            {r.thresholds.map((t) => (
                              <li key={t} className="flex gap-2">
                                <span className="text-zinc-400">·</span>
                                <span>{t}</span>
                              </li>
                            ))}
                          </ul>
                          <p className="text-zinc-200">
                            <span className="text-zinc-400">花费：</span>
                            {r.costNote}
                          </p>
                          <p className="text-zinc-200">
                            <span className="text-zinc-400">下一步：</span>
                            {r.nextStep}
                          </p>
                          {related.length > 0 && (
                            <ul className="space-y-1">
                              {related.map((u) => (
                                <li
                                  key={u.id}
                                  className="text-xs text-zinc-200"
                                >
                                  <span
                                    className={
                                      IMPACT_STYLE[u.impact].cls.split(" ")[0]
                                    }
                                  >
                                    [{IMPACT_STYLE[u.impact].label}]
                                  </span>{" "}
                                  {u.title}
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                            {r.detailHref && (
                              <a
                                href={r.detailHref}
                                className="text-sky-400 hover:text-sky-300"
                              >
                                进度清单 →
                              </a>
                            )}
                            {r.sources.map((s) => (
                              <a
                                key={s.url}
                                href={s.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-zinc-300 hover:text-zinc-200"
                              >
                                {s.label} ↗
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </li>
                  </Fragment>
                );
              })}
              {baselineAt === ranked.length && baselineRow}
            </ol>
          </section>
        )}

        {/* 护照与迁移 */}
        {tab === "passport" && (
          <section>
            <h2 className="text-xl font-semibold tracking-tight">
              护照与迁移：入籍后能去哪
            </h2>
            <p className="mt-1 text-sm text-zinc-300">
              目标是拿到一本不用到处求签证的护照，去不去另说。按「护照与迁移」分从高到低；中国护照免签{" "}
              {baseline.visaFree}{" "}
              个目的地作对照。这些权利都要入籍才有，入籍需要放弃中国国籍（中国不承认双重国籍），之后回国要办签证或走免签。
            </p>
            <ul className="mt-4 space-y-2">
              {[...countries]
                .sort(
                  (a, b) =>
                    b.scores.mobility - a.scores.mobility ||
                    b.visaFree - a.visaFree,
                )
                .map((c) => (
                  <li
                    key={c.code}
                    className="flex items-start gap-3 rounded-xl border border-white/10 bg-zinc-900 p-4"
                  >
                    <span className="w-24 shrink-0 text-sm font-medium text-zinc-100">
                      {c.flag} {c.name}
                    </span>
                    <span className="min-w-0 flex-1 text-sm leading-6 text-zinc-300">
                      {c.onward}
                    </span>
                    <span className="w-16 shrink-0 text-right text-xs text-zinc-400">
                      免签
                      <span className="block font-mono text-sm text-zinc-200">
                        {c.visaFree}
                      </span>
                    </span>
                    <span className="w-6 shrink-0 text-right font-mono text-lg text-zinc-100">
                      {c.scores.mobility}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        )}

        {tab === "canada" && (
          <>
            <p className="text-sm text-zinc-300">{ee.subtitle}</p>
            <SprintTasks sprint={ee.sprint} />
            {/* 加拿大邀请轮次（官方实时） */}
            <section>
              <h2 className="text-xl font-semibold tracking-tight">
                加拿大法语专场邀请（官方数据）
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                来自 IRCC 官网，每小时刷新一次
              </p>
              {draws ? (
                <>
                  <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full min-w-[420px] text-left text-sm">
                      <thead className="bg-white/5 text-xs text-zinc-300">
                        <tr>
                          <th className="px-4 py-2 font-medium">日期</th>
                          <th className="px-4 py-2 font-medium">轮次</th>
                          <th className="px-4 py-2 font-medium">邀请人数</th>
                          <th className="px-4 py-2 font-medium">分数线</th>
                        </tr>
                      </thead>
                      <tbody>
                        {draws.french.map((d) => (
                          <tr
                            key={d.number}
                            className="border-t border-white/10"
                          >
                            <td className="px-4 py-2 font-mono text-zinc-200">
                              {d.date}
                            </td>
                            <td className="px-4 py-2 font-mono text-zinc-300">
                              #{d.number}
                            </td>
                            <td className="px-4 py-2 font-mono">
                              {d.size.toLocaleString()}
                            </td>
                            <td className="px-4 py-2 font-mono text-zinc-100">
                              {d.crs}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {draws.latest && (
                    <p className="mt-2 text-xs text-zinc-400">
                      最近一轮（所有类别）：{draws.latest.date} ·{" "}
                      {draws.latest.name} · 分数线 {draws.latest.crs}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-3 text-sm text-zinc-300">
                  暂时拉不到官方数据，稍后再试。
                </p>
              )}
            </section>

            <CanadaEETracker
              phases={ee.phases}
              scenarios={ee.scenarios}
              cutoffRange={ee.cutoffRange}
              reminders={ee.reminders}
              premise={ee.premise}
            />
          </>
        )}

        {tab === "news" && (
          <>
            {/* 最新消息 */}
            <section>
              <h2 className="text-xl font-semibold tracking-tight">最新消息</h2>
              {news.length === 0 ? (
                <p className="mt-3 text-sm text-zinc-300">
                  暂无，每周自动调研后会出现在这里。
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {news.map((u) => {
                    const r = u.routeId ? routeMap.get(u.routeId) : null;
                    const country = r ? countryMap.get(r.country) : null;
                    const style = IMPACT_STYLE[u.impact];
                    return (
                      <li
                        key={u.id}
                        className="rounded-xl border border-white/10 bg-zinc-900 p-4"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`rounded-full border px-2 py-0.5 ${style.cls}`}
                          >
                            {style.label}
                          </span>
                          {r && (
                            <span className="text-zinc-300">
                              {country?.flag} {r.name}
                            </span>
                          )}
                          <span className="ml-auto font-mono text-zinc-400">
                            {u.publishedAt ?? formatDate(u.createdAt)}
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-medium text-zinc-100">
                          {u.title}
                        </p>
                        <p className="mt-1 text-sm leading-6 text-zinc-300">
                          {u.summary}
                        </p>
                        {u.sourceUrl && (
                          <a
                            href={u.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1 inline-block text-xs text-zinc-400 hover:text-zinc-200"
                          >
                            {u.sourceLabel ?? "来源"} ↗
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 已排除 */}
            <section>
              <h2 className="text-xl font-semibold tracking-tight">已排除</h2>
              <ul className="mt-3 space-y-1 text-sm text-zinc-300">
                {excluded.map((e) => (
                  <li key={e.name}>
                    <span className="text-zinc-200">{e.name}</span>：{e.reason}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
