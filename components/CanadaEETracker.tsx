"use client";

import { useEffect, useState } from "react";
import type { EEPhase, ScoreScenario } from "@/private/canada-ee";

// 数据由服务端页面在鉴权后以 props 传入，不 import 进客户端 bundle（否则未登录也能从 JS 里读到）
interface Props {
  phases: EEPhase[];
  scenarios: ScoreScenario[];
  cutoffRange: { low: number; high: number; safe: number };
  reminders: string[];
  premise: string;
}

const STORAGE_KEY = "projects-hub:canada-ee";

interface TrackerState {
  done: Record<string, boolean>;
  notes: string;
}

const EMPTY: TrackerState = { done: {}, notes: "" };

function loadState(): TrackerState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<TrackerState>;
    return {
      done: typeof parsed.done === "object" && parsed.done ? parsed.done : {},
      notes: typeof parsed.notes === "string" ? parsed.notes : "",
    };
  } catch {
    return EMPTY;
  }
}

function scoreClass(crs: number, cutoff: Props["cutoffRange"]): string {
  if (crs >= cutoff.safe) return "text-emerald-400";
  if (crs >= cutoff.low) return "text-amber-400";
  return "text-rose-400";
}

export default function CanadaEETracker({
  phases,
  scenarios,
  cutoffRange,
  reminders,
  premise,
}: Props) {
  const [state, setState] = useState<TrackerState>(EMPTY);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 从本地缓存初始化的必要写法
    setState(loadState());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* 隐私模式等写入失败，忽略 */
    }
  }, [state, loaded]);

  const toggle = (id: string) =>
    setState((s) => ({ ...s, done: { ...s.done, [id]: !s.done[id] } }));

  const total = phases.reduce((n, p) => n + p.items.length, 0);
  const finished = phases.reduce(
    (n, p) => n + p.items.filter((i) => state.done[i.id]).length,
    0,
  );
  const percent = total ? Math.round((finished / total) * 100) : 0;

  return (
    <div className="space-y-10">
      {/* 总进度 */}
      <section className="rounded-2xl border border-white/10 bg-zinc-900/60 p-6">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-zinc-400">总进度</span>
          <span className="font-mono text-sm text-zinc-300">
            {finished} / {total} · {percent}%
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-rose-500 to-sky-500 transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </section>

      {/* 分阶段清单 */}
      {phases.map((phase) => {
        const doneCount = phase.items.filter((i) => state.done[i.id]).length;
        return (
          <section key={phase.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-semibold tracking-tight">
                {phase.title}
              </h2>
              <span className="font-mono text-xs text-zinc-500">
                {doneCount}/{phase.items.length} · {phase.eta}
              </span>
            </div>
            <p className="mt-1 text-sm text-zinc-400">{phase.goal}</p>

            <ul className="mt-4 space-y-2">
              {phase.items.map((item) => {
                const checked = !!state.done[item.id];
                return (
                  <li key={item.id}>
                    <label className="flex cursor-pointer gap-3 rounded-xl border border-white/5 bg-zinc-900/40 p-3 transition hover:border-white/15">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(item.id)}
                        className="mt-1 size-4 shrink-0 accent-sky-500"
                      />
                      <span>
                        <span
                          className={`text-sm leading-6 ${
                            checked ? "text-zinc-500 line-through" : "text-zinc-200"
                          }`}
                        >
                          {item.text}
                        </span>
                        {item.note && (
                          <span className="mt-0.5 block text-xs leading-5 text-zinc-500">
                            {item.note}
                          </span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {/* 分数情景 */}
      <section>
        <h2 className="text-xl font-semibold tracking-tight">CRS 情景估算</h2>
        <p className="mt-1 text-sm text-zinc-400">
          2026 法语专场分数线约 {cutoffRange.low}–{cutoffRange.high}，求稳看{" "}
          {cutoffRange.safe}+ · 前提：{premise}
        </p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="bg-white/5 text-xs text-zinc-400">
              <tr>
                <th className="px-4 py-2 font-medium">情景</th>
                <th className="px-4 py-2 font-medium">法语</th>
                <th className="px-4 py-2 font-medium">英语</th>
                <th className="px-4 py-2 font-medium">工作年限</th>
                <th className="px-4 py-2 font-medium">CRS</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map((s) => (
                <tr key={s.label} className="border-t border-white/5">
                  <td className="px-4 py-2 font-mono text-zinc-400">{s.label}</td>
                  <td className="px-4 py-2">{s.french}</td>
                  <td className="px-4 py-2">{s.english}</td>
                  <td className="px-4 py-2">{s.experience}</td>
                  <td className={`px-4 py-2 font-mono ${scoreClass(s.crs, cutoffRange)}`}>
                    ≈{s.crs}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 提醒 */}
      <section>
        <h2 className="text-xl font-semibold tracking-tight">注意事项</h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-zinc-300">
          {reminders.map((r) => (
            <li key={r} className="flex gap-2">
              <span className="text-zinc-500">·</span>
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 笔记 */}
      <section>
        <h2 className="text-xl font-semibold tracking-tight">随手笔记</h2>
        <textarea
          value={state.notes}
          onChange={(e) => setState((s) => ({ ...s, notes: e.target.value }))}
          placeholder="WES 参考号、考试日期、模考成绩……（只存在这台设备的浏览器里）"
          rows={5}
          className="mt-3 w-full rounded-xl border border-white/10 bg-zinc-900/60 p-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
        />
      </section>
    </div>
  );
}
