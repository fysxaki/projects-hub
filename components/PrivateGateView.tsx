import PasswordGate from "@/components/PasswordGate";
import type { PrivateAccess } from "@/lib/private-access";

// 未通过鉴权时的占位：锁定 → 密码框；线上未配密码 → 不可用
export default function PrivateGateView({
  access,
  title,
}: {
  access: Exclude<PrivateAccess, "ok">;
  title: string;
}) {
  if (access === "misconfigured") {
    return <p className="mt-6 text-sm text-zinc-400">页面暂不可用。</p>;
  }
  return (
    <div className="mt-8">
      <PasswordGate title={title} />
    </div>
  );
}
