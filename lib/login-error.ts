// 登录接口的错误提示，今日任务和私人页的密码框共用
export function loginErrorText(res: Response): string {
  if (res.status === 401) return "密码不对";
  if (res.status === 429) {
    const sec = Number(res.headers.get("Retry-After")) || 0;
    return `试错太多次，请 ${Math.max(1, Math.ceil(sec / 60))} 分钟后再试`;
  }
  return "登录失败，稍后再试";
}
