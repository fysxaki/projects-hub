import type { Metadata } from "next";
import Link from "next/link";
import EscapeHub from "@/components/EscapeHub";
import PrivateGateView from "@/components/PrivateGateView";
import {
  baseline,
  countries,
  plan,
  criteria,
  excluded,
  routes,
} from "@/private/escape-data";
import {
  cutoffRange,
  pageSubtitle,
  phases,
  reminders,
  scenarioPremise,
  scenarios,
  sprint,
} from "@/private/canada-ee";
import { getEEDraws } from "@/lib/escape/ee-draws";
import { listOverrides, listUpdates } from "@/lib/escape/store";
import { getPrivateAccess } from "@/lib/private-access";

export const metadata: Metadata = {
  title: "跑路专题 · Projects Hub",
  description: "出国路线汇总与比较。",
  robots: { index: false, follow: false },
};

export default async function EscapePage() {
  const access = await getPrivateAccess();

  return (
    <main className="flex-1 px-6 py-16 sm:px-12">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-zinc-400 transition hover:text-zinc-200"
        >
          ← 返回首页
        </Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight">跑路专题</h1>

        {access === "ok" ? (
          <Content />
        ) : (
          <PrivateGateView access={access} title="跑路专题" />
        )}
      </div>
    </main>
  );
}

async function Content() {
  const [draws, updates, overrides] = await Promise.all([
    getEEDraws(),
    Promise.resolve(listUpdates(60)),
    Promise.resolve(listOverrides()),
  ]);

  // 调研任务的改分覆盖静态初评
  const overrideMap = new Map(overrides.map((o) => [o.routeId, o]));
  const merged = routes.map((r) => {
    const o = overrideMap.get(r.id);
    return o
      ? {
          ...r,
          scores: { ...r.scores, ...o.scores },
          override: { note: o.note, updatedAt: o.updatedAt },
        }
      : { ...r, override: null };
  });

  return (
    <EscapeHub
      criteria={criteria}
      countries={countries}
      baseline={baseline}
      plan={plan}
      routes={merged}
      updates={updates}
      draws={draws}
      excluded={excluded}
      ee={{
        subtitle: pageSubtitle,
        phases,
        scenarios,
        cutoffRange,
        reminders,
        premise: scenarioPremise,
        sprint,
      }}
    />
  );
}
