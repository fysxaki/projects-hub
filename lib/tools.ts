export interface Tool {
  slug: string;
  name: string;
  tagline: string;
  href: string;
  icon: string;
  accent: string;
  // 私人页：不进 sitemap、首页不展示卡片，页面自身 noindex + 密码保护
  private?: boolean;
}

export const tools: Tool[] = [
  {
    slug: "todo",
    name: "今日任务",
    tagline: "列出今天要做的事，一件件勾掉",
    href: "/tools/todo",
    icon: "✓",
    accent: "from-violet-500 to-fuchsia-500",
  },
  // 加拿大法语 EE（/tools/canada-ee）是专题下的一条路线，不单独登记
  {
    slug: "escape",
    name: "跑路专题",
    tagline: "汇总出国路线，按条件排出最优解",
    href: "/tools/escape",
    icon: "🧭",
    accent: "from-rose-500 to-sky-500",
    private: true,
  },
];
