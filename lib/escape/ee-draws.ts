import "server-only";

// 加拿大快速通道邀请轮次：IRCC 官网自己用的 JSON，接口结构不是公开承诺的，解析失败就返回 null
const ROUNDS_URL =
  "https://www.canada.ca/content/dam/ircc/documents/json/ee_rounds_123_en.json";

export interface EEDraw {
  number: string;
  date: string;
  name: string;
  size: number;
  crs: number;
}

export interface EEDraws {
  french: EEDraw[];
  latest: EEDraw | null;
}

interface RawRound {
  drawNumber?: string;
  drawDate?: string;
  drawName?: string;
  drawSize?: string;
  drawCRS?: string;
}

export async function getEEDraws(): Promise<EEDraws | null> {
  try {
    // 一小时缓存：轮次一般一周几次，没必要每次请求都打 IRCC
    const res = await fetch(ROUNDS_URL, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const data = (await res.json()) as { rounds?: RawRound[] };
    const draws: EEDraw[] = (data.rounds ?? [])
      .map((r) => ({
        number: r.drawNumber ?? "",
        date: r.drawDate ?? "",
        name: r.drawName ?? "",
        size: Number((r.drawSize ?? "").replace(/,/g, "")),
        crs: Number(r.drawCRS),
      }))
      .filter((d) => d.date && Number.isFinite(d.crs));
    return {
      french: draws.filter((d) => /french/i.test(d.name)).slice(0, 6),
      latest: draws[0] ?? null,
    };
  } catch {
    return null;
  }
}
