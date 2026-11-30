import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { criteria, routes } from "@/private/escape-data";
import {
  addUpdates,
  listOverrides,
  listUpdates,
  setOverrides,
  type Impact,
  type NewUpdate,
  type UpdateKind,
} from "@/lib/escape/store";

export const dynamic = "force-dynamic";

// 每周自动调研任务用：Authorization: Bearer <ESCAPE_UPDATE_TOKEN>
// 没配令牌时一律拒绝（不像 todo 那样退化为开放）
function authorized(request: Request): boolean {
  const expected = process.env.ESCAPE_UPDATE_TOKEN;
  if (!expected) return false;
  const got = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ROUTE_IDS = new Set(routes.map((r) => r.id));
const CRITERION_KEYS = new Set<string>(criteria.map((c) => c.key));
const KINDS = new Set<UpdateKind>(["news", "digest"]);
const IMPACTS = new Set<Impact>(["positive", "negative", "neutral"]);

function str(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null;
}

function optStr(v: unknown, max: number): string | null {
  return v == null || v === "" ? null : str(v, max);
}

function parseUpdate(raw: unknown): NewUpdate | string {
  const u = raw as Record<string, unknown>;
  const title = str(u?.title, 200);
  const summary = str(u?.summary, 2000);
  if (!title || !summary) return "title/summary 必填且长度受限";
  const kind = (u.kind ?? "news") as UpdateKind;
  if (!KINDS.has(kind)) return `kind 无效：${String(u.kind)}`;
  const impact = (u.impact ?? "neutral") as Impact;
  if (!IMPACTS.has(impact)) return `impact 无效：${String(u.impact)}`;
  const routeId = optStr(u.routeId, 64);
  if (routeId && !ROUTE_IDS.has(routeId)) return `routeId 不存在：${routeId}`;
  const sourceUrl = optStr(u.sourceUrl, 1000);
  if (sourceUrl && !/^https:\/\//.test(sourceUrl)) return "sourceUrl 必须是 https";
  return {
    kind,
    routeId,
    title,
    summary,
    impact,
    sourceUrl,
    sourceLabel: optStr(u.sourceLabel, 200),
    publishedAt: optStr(u.publishedAt, 40),
  };
}

function parseOverride(raw: unknown): { routeId: string; scores: Record<string, number>; note: string } | string {
  const o = raw as Record<string, unknown>;
  const routeId = str(o?.routeId, 64);
  if (!routeId || !ROUTE_IDS.has(routeId)) return `routeId 不存在：${String(o?.routeId)}`;
  const note = str(o.note, 500);
  if (!note) return "override 需要 note 说明为什么改分";
  const scores: Record<string, number> = {};
  for (const [k, v] of Object.entries((o.scores ?? {}) as Record<string, unknown>)) {
    if (!CRITERION_KEYS.has(k)) return `未知打分项：${k}`;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > 5) return `${k} 分数须为 1–5 整数`;
    scores[k] = v;
  }
  return { routeId, scores, note };
}

// 调研任务先读已有内容，避免重复写入
export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({
    routes: routes.map((r) => ({ id: r.id, name: r.name, country: r.country, category: r.category })),
    criteria: criteria.map((c) => c.key),
    updates: listUpdates(100),
    overrides: listOverrides(),
  });
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid-json" }, { status: 400 });
  }

  const rawUpdates = Array.isArray(body.updates) ? body.updates : [];
  const rawOverrides = Array.isArray(body.overrides) ? body.overrides : [];
  if (rawUpdates.length > 50 || rawOverrides.length > routes.length) {
    return NextResponse.json({ error: "too-many-items" }, { status: 400 });
  }

  const updates: NewUpdate[] = [];
  for (const [i, raw] of rawUpdates.entries()) {
    const parsed = parseUpdate(raw);
    if (typeof parsed === "string") return NextResponse.json({ error: `updates[${i}]: ${parsed}` }, { status: 400 });
    updates.push(parsed);
  }
  const overrides = [];
  for (const [i, raw] of rawOverrides.entries()) {
    const parsed = parseOverride(raw);
    if (typeof parsed === "string") return NextResponse.json({ error: `overrides[${i}]: ${parsed}` }, { status: 400 });
    overrides.push(parsed);
  }

  const added = addUpdates(updates);
  setOverrides(overrides);
  return NextResponse.json({ ok: true, added, overrides: overrides.length });
}
