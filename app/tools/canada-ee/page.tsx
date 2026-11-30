import { redirect } from "next/navigation";

// 加拿大 EE 已并入跑路专题的标签页，旧地址跳过去
export default function CanadaEEPage() {
  redirect("/tools/escape#canada");
}
