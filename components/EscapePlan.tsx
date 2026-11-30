"use client";

import { useEffect, useState } from "react";
import type { PlanTrack, plan as Plan } from "@/private/escape-data";

// 勾选状态只存在这台设备的浏览器里
const DONE_KEY = "projects-hub:escape-plan-done";
const DAY_MS = 24 * 60 * 60 * 1000;

function loadDone(): string[] {
  try {
    const raw = window.localStorage.getItem(DONE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

// 按本地日期算剩余天数，避免时区让「今天」差一天
function daysUntil(date: string, now: Date): number {
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  return Math.round((target - today) / DAY_MS);
}

export default function EscapePlan({ plan }: { plan: typeof Plan }) {
  const [done, setDone] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  // 日期在客户端挂载后再算，避免服务端和浏览器渲染不一致
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 从本地缓存初始化的必要写法
    setDone(loadDone());
    setNow(new Date());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(DONE_KEY, JSON.stringify(done));
    } catch {
      /* 隐私模式等写入失败，忽略 */
    }
  }, [done, loaded]);

  const toggle = (id: string) =>
    setDone((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));

  const next = now
    ? plan.checkpoints.find((c) => daysUntil(c.date, now) >= 0)
    : undefined;
  const tracks = Object.keys(plan.tracks) as PlanTrack[];

  return (
    <section className="rounded-2xl border border-sky-400/30 bg-zinc-900 p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight">
          行动计划 · {plan.title}
        </h2>
        <span className="text-sm text-zinc-300">
          {now &&
            (next
              ? `下个检查点 ${next.date}，还剩 ${daysUntil(next.date, now)} 天`
              : "所有检查点已过，按止损规则决定去向")}
        </span>
      </div>
      <p className="mt-1 text-xs text-zinc-400">
        {plan.startedAt} 开始 · 已完成 {done.length}/{plan.tasks.length}{" "}
        项起步任务
      </p>

      <div className="mt-5 space-y-4">
        {tracks.map((t) => (
          <div key={t}>
            <h3 className="text-sm font-medium text-zinc-100">
              {plan.tracks[t]}
            </h3>
            <ul className="mt-2 space-y-1.5">
              {plan.tasks
                .filter((task) => task.track === t)
                .map((task) => {
                  const checked = done.includes(task.id);
                  return (
                    <li key={task.id}>
                      <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-6">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(task.id)}
                          className="mt-1.5 shrink-0 accent-sky-500"
                        />
                        <span
                          className={
                            checked
                              ? "text-zinc-500 line-through"
                              : "text-zinc-200"
                          }
                        >
                          {task.text}
                        </span>
                      </label>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>

      <h3 className="mt-6 text-sm font-medium text-zinc-100">止损检查点</h3>
      <ol className="mt-2 space-y-2">
        {plan.checkpoints.map((c) => {
          const left = now ? daysUntil(c.date, now) : null;
          const isNext = next?.date === c.date;
          const passed = left !== null && left < 0;
          return (
            <li
              key={c.date}
              className={`rounded-xl border p-3 text-sm ${
                isNext ? "border-sky-400/40 bg-sky-500/5" : "border-white/10"
              } ${passed ? "opacity-60" : ""}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-zinc-100">{c.date}</span>
                {left !== null && (
                  <span className="text-xs text-zinc-400">
                    {passed
                      ? "已过"
                      : left === 0
                        ? "就是今天"
                        : `还剩 ${left} 天`}
                  </span>
                )}
              </div>
              <p className="mt-1 leading-6 text-zinc-200">
                <span className="text-zinc-400">线 1：</span>
                {c.direct}
              </p>
              <p className="leading-6 text-zinc-200">
                <span className="text-zinc-400">线 2：</span>
                {c.transfer}
              </p>
              <p className="leading-6 text-zinc-200">
                <span className="text-zinc-400">英语：</span>
                {c.english}
              </p>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 rounded-xl bg-amber-500/10 p-3 text-sm leading-6 text-amber-200">
        退路：{plan.fallback}
      </p>

      <h3 className="mt-6 text-sm font-medium text-zinc-100">坚持下去的办法</h3>
      <ul className="mt-2 space-y-1 text-sm leading-6 text-zinc-200">
        {plan.habits.map((h) => (
          <li key={h} className="flex gap-2">
            <span className="text-zinc-400">·</span>
            <span>{h}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
