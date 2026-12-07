"use client";

import { useEffect, useState } from "react";
import type { Sprint } from "@/private/canada-ee";

// 「当前任务」：一次只亮下一个任务，做完勾掉；进度按 sprint.id 存在浏览器里，换一轮就自然重置
// 数据同样由服务端鉴权后以 props 传入
const STORAGE_PREFIX = "projects-hub:sprint:";

function loadDone(sprintId: string): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + sprintId);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export default function SprintTasks({ sprint }: { sprint: Sprint }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 从本地缓存初始化的必要写法
    setDone(loadDone(sprint.id));
    setLoaded(true);
  }, [sprint.id]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_PREFIX + sprint.id, JSON.stringify(done));
    } catch {
      /* 隐私模式等写入失败，忽略 */
    }
  }, [done, loaded, sprint.id]);

  const finished = sprint.tasks.filter((t) => done[t.id]).length;
  const nextId = sprint.tasks.find((t) => !done[t.id])?.id;
  const allDone = finished === sprint.tasks.length;

  return (
    <section className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">
          当前任务 · {sprint.title}
        </h2>
        <span className="font-mono text-xs text-zinc-400">
          {finished}/{sprint.tasks.length}
        </span>
      </div>
      <p className="mt-1 text-sm leading-6 text-zinc-400">{sprint.intro}</p>
      <p className="mt-2 text-sm text-amber-300/90">{sprint.habit}</p>

      <ol className="mt-4 space-y-2">
        {sprint.tasks.map((task, i) => {
          const checked = !!done[task.id];
          const isNext = task.id === nextId;
          return (
            <li key={task.id}>
              <label
                className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition ${
                  isNext
                    ? "border-sky-400/60 bg-sky-500/10"
                    : "border-white/5 bg-zinc-900/40 hover:border-white/15"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => setDone((d) => ({ ...d, [task.id]: !d[task.id] }))}
                  className="mt-1 size-4 shrink-0 accent-sky-500"
                />
                <span>
                  <span
                    className={`text-sm leading-6 ${
                      checked ? "text-zinc-500 line-through" : "text-zinc-200"
                    }`}
                  >
                    <span className="mr-2 font-mono text-xs text-zinc-500">{i + 1}</span>
                    {task.text}
                    {isNext && (
                      <span className="ml-2 rounded bg-sky-500/20 px-1.5 py-0.5 text-xs text-sky-300">
                        下一个
                      </span>
                    )}
                  </span>
                  {task.note && !checked && (
                    <span className="mt-0.5 block text-xs leading-5 text-zinc-500">
                      {task.note}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ol>

      {allDone && (
        <p className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">
          🎉 {sprint.finish}
        </p>
      )}
    </section>
  );
}
