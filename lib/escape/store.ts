import "server-only";

import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

// 跑路专题的动态数据：每周自动调研写入的消息 + 对路线打分的覆盖
// 生产默认 /opt/projects-hub/data/escape.db，和今日任务的库分开
const DB_PATH =
  process.env.ESCAPE_DB_PATH ?? path.join(process.cwd(), "data", "escape.db");

export type UpdateKind = "news" | "digest";
export type Impact = "positive" | "negative" | "neutral";

export interface EscapeUpdate {
  id: string;
  kind: UpdateKind;
  routeId: string | null;
  title: string;
  summary: string;
  impact: Impact;
  sourceUrl: string | null;
  sourceLabel: string | null;
  publishedAt: string | null;
  createdAt: number;
}

export interface RouteOverride {
  routeId: string;
  scores: Record<string, number>;
  note: string;
  updatedAt: number;
}

const globalForDb = globalThis as unknown as { __escapeDb?: DatabaseSync };

function getDb(): DatabaseSync {
  if (globalForDb.__escapeDb) return globalForDb.__escapeDb;
  mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    CREATE TABLE IF NOT EXISTS updates (
      id           TEXT PRIMARY KEY,
      kind         TEXT NOT NULL,
      route_id     TEXT,
      title        TEXT NOT NULL,
      summary      TEXT NOT NULL,
      impact       TEXT NOT NULL,
      source_url   TEXT,
      source_label TEXT,
      published_at TEXT,
      created_at   INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS route_overrides (
      route_id    TEXT PRIMARY KEY,
      scores_json TEXT NOT NULL,
      note        TEXT NOT NULL,
      updated_at  INTEGER NOT NULL
    );
  `);
  globalForDb.__escapeDb = db;
  return db;
}

interface UpdateRow {
  id: string;
  kind: string;
  route_id: string | null;
  title: string;
  summary: string;
  impact: string;
  source_url: string | null;
  source_label: string | null;
  published_at: string | null;
  created_at: number;
}

function toUpdate(r: UpdateRow): EscapeUpdate {
  return {
    id: r.id,
    kind: r.kind as UpdateKind,
    routeId: r.route_id,
    title: r.title,
    summary: r.summary,
    impact: r.impact as Impact,
    sourceUrl: r.source_url,
    sourceLabel: r.source_label,
    publishedAt: r.published_at,
    createdAt: r.created_at,
  };
}

export function listUpdates(limit = 50): EscapeUpdate[] {
  const rows = getDb()
    .prepare("SELECT * FROM updates ORDER BY created_at DESC LIMIT ?")
    .all(limit) as unknown as UpdateRow[];
  return rows.map(toUpdate);
}

export function listOverrides(): RouteOverride[] {
  const rows = getDb()
    .prepare("SELECT * FROM route_overrides")
    .all() as unknown as { route_id: string; scores_json: string; note: string; updated_at: number }[];
  return rows.map((r) => ({
    routeId: r.route_id,
    scores: JSON.parse(r.scores_json) as Record<string, number>,
    note: r.note,
    updatedAt: r.updated_at,
  }));
}

export type NewUpdate = Omit<EscapeUpdate, "id" | "createdAt">;

/** 写入消息；同一来源 + 标题重复提交会被忽略（调研任务重跑不会刷屏）。返回实际新增条数 */
export function addUpdates(items: NewUpdate[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO updates
      (id, kind, route_id, title, summary, impact, source_url, source_label, published_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = Date.now();
  let added = 0;
  for (const u of items) {
    const id = createHash("sha256")
      .update(`${u.kind}|${u.sourceUrl ?? ""}|${u.title}`)
      .digest("hex")
      .slice(0, 24);
    const res = stmt.run(
      id, u.kind, u.routeId, u.title, u.summary, u.impact,
      u.sourceUrl, u.sourceLabel, u.publishedAt, now,
    );
    added += Number(res.changes);
  }
  return added;
}

export function setOverrides(items: Omit<RouteOverride, "updatedAt">[]): void {
  const stmt = getDb().prepare(`
    INSERT INTO route_overrides (route_id, scores_json, note, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(route_id) DO UPDATE SET
      scores_json = excluded.scores_json, note = excluded.note, updated_at = excluded.updated_at
  `);
  const now = Date.now();
  for (const o of items) {
    stmt.run(o.routeId, JSON.stringify(o.scores), o.note, now);
  }
}
