import type { Metadata } from "next";
import Link from "next/link";
import CanadaEETracker from "@/components/CanadaEETracker";
import PrivateGateView from "@/components/PrivateGateView";
import {
  cutoffRange,
  pageSubtitle,
  phases,
  reminders,
  scenarioPremise,
  scenarios,
} from "@/private/canada-ee";
import { getPrivateAccess } from "@/lib/private-access";

export const metadata: Metadata = {
  title: "加拿大法语 EE · Projects Hub",
  description: "加拿大法语 Express Entry 通道的分阶段跟进清单。",
  // 个人规划页，不希望被搜索引擎收录
  robots: { index: false, follow: false },
};

export default async function CanadaEEPage() {
  const access = await getPrivateAccess();

  return (
    <main className="flex-1 px-6 py-16 sm:px-12">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/tools/escape"
          className="inline-flex items-center gap-1.5 text-sm text-zinc-400 transition hover:text-zinc-200"
        >
          ← 返回跑路专题
        </Link>

        <h1 className="mt-6 text-3xl font-bold tracking-tight">加拿大法语 EE</h1>

        {access === "ok" ? (
          <>
            <p className="mt-2 text-sm text-zinc-400">
              {pageSubtitle}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              资料整理于 2026-11 · 政策和分数线会变，动手前以 IRCC / WES 官网为准
            </p>
            <div className="mt-10">
              <CanadaEETracker
                phases={phases}
                scenarios={scenarios}
                cutoffRange={cutoffRange}
                reminders={reminders}
                premise={scenarioPremise}
              />
            </div>
          </>
        ) : (
          <PrivateGateView access={access} title="加拿大法语 EE" />
        )}
      </div>
    </main>
  );
}
