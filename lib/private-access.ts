import "server-only";

import { connection } from "next/server";
import { isAuthed, isPasswordConfigured } from "@/lib/todo-auth";

export type PrivateAccess = "ok" | "locked" | "misconfigured";

/**
 * 私人页的访问判断（复用今日任务的密码 / cookie）。
 * 与 todo 不同：线上没配 TODO_PASSWORD 时锁死而不是开放；本地 dev 不拦。
 */
export async function getPrivateAccess(): Promise<PrivateAccess> {
  // 必须按请求渲染：构建期没有 TODO_PASSWORD 时不会碰 cookies()，页面会被预渲染成静态
  await connection();
  if (process.env.NODE_ENV === "production" && !isPasswordConfigured()) {
    return "misconfigured";
  }
  return (await isAuthed()) ? "ok" : "locked";
}
