"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { loginErrorText } from "@/lib/login-error";

// 复用 /api/login（与今日任务同一个密码 / cookie），登录后刷新服务端组件
export default function PasswordGate({ title }: { title: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function login() {
    if (!password || pending) return;
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError(loginErrorText(res));
        return;
      }
      router.refresh();
    } catch {
      setError("网络错误");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-900/60 p-6">
      <h3 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <span className="text-sky-400">🔒</span> {title}
      </h3>
      <p className="mt-1 text-sm text-zinc-400">私人页面，输入密码查看</p>
      <form
        className="mt-5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          login();
        }}
      >
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="密码"
          autoFocus
          className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-sky-400/50 focus:bg-white/10"
        />
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-lg bg-white px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-50"
        >
          {pending ? "…" : "解锁"}
        </button>
      </form>
      {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
    </div>
  );
}
