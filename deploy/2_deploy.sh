#!/bin/bash
# ============================================================
# Projects Hub 部署/更新脚本
# 用法：cd /opt/projects-hub && bash deploy/2_deploy.sh
# 每次代码更新后运行此脚本即可
# ============================================================
set -e

APP_DIR=/opt/projects-hub
cd "$APP_DIR"

# bash 是边执行边读脚本文件的：git pull 改了本脚本后，后半段会按旧的字节位置读新文件，
# 新加的步骤可能被跳过或错位执行。所以拉完代码后用新版脚本重新执行一遍（只拉一次）。
if [ "${PH_DEPLOY_PULLED:-}" != "1" ]; then
  echo "📥 拉取最新代码..."
  git pull
  PH_DEPLOY_PULLED=1 exec bash "$APP_DIR/deploy/2_deploy.sh" "$@"
fi
# 私人数据在私有子模块 private/，服务器需要有读这个私有仓库的权限（部署密钥）
git submodule update --init

echo "📦 安装依赖（生产模式）..."
pnpm install --frozen-lockfile

echo "🔨 构建 Next.js..."
pnpm build
echo "✅ 构建完成 → .next/"

# ── 配置 Nginx ──────────────────────────────────────────────
echo "⚙️  更新 Nginx 配置..."
cp "$APP_DIR/deploy/nginx.conf" /etc/nginx/sites-available/projects-hub
ln -sf /etc/nginx/sites-available/projects-hub /etc/nginx/sites-enabled/projects-hub
nginx -t
# reload 失败（比如和 stream SNI 分流抢 443）时 systemctl 也返回成功，nginx 继续跑旧配置，
# 问题会藏到下次 nginx 重启（比如系统自动更新）才爆发，整机网站和中转一起断。
# 所以 reload 后检查错误日志里新增的 [emerg]，有就立刻失败。
NGINX_ERR=/var/log/nginx/error.log
ERR_LINES_BEFORE=$(wc -l < "$NGINX_ERR" 2>/dev/null || echo 0)
systemctl reload nginx
sleep 1
if tail -n +"$((ERR_LINES_BEFORE + 1))" "$NGINX_ERR" 2>/dev/null | grep -q '\[emerg\]'; then
  echo "❌ Nginx 新配置没有生效（仍在跑旧配置），错误："
  tail -n +"$((ERR_LINES_BEFORE + 1))" "$NGINX_ERR" | grep '\[emerg\]' | tail -5
  exit 1
fi
echo "✅ Nginx 已更新"

# ── 配置并重启 systemd 服务 ────────────────────────────────
echo "⚙️  更新服务..."
cp "$APP_DIR/deploy/projects-hub.service" /etc/systemd/system/projects-hub.service
systemctl daemon-reload
systemctl enable projects-hub
systemctl restart projects-hub
sleep 2

if systemctl is-active --quiet projects-hub; then
  echo "✅ 服务运行中"
else
  echo "❌ 服务启动失败，查看日志："
  journalctl -u projects-hub -n 30
  exit 1
fi

echo ""
echo "🎉 部署完成！"
echo "   访问地址：https://fysxq.lat"
echo ""
echo "💡 如果是第一次部署，还需要申请 SSL 证书："
echo "   certbot --nginx -d fysxq.lat -d www.fysxq.lat"
