# 前端部署到线上 Nginx

在项目根目录的 PowerShell 中执行：

```powershell
.\deploy-nginx.ps1
```

默认行为：

1. `npm ci` 按 lockfile 安装依赖。
2. 执行 `npm run build:prod`。
3. 将 `dist` 打成带 SHA-256 校验的压缩包。
4. 通过生产 API 地址检查后端是否已完成启动和租户迁移。
5. 通过 SSH 上传至 `root@134.175.104.101`。
6. 解压为 `/usr/local/nginx/releases/<UTC时间>`，校验 Nginx 和首页后，将 `/usr/local/nginx/html` 原子切换到新版本。
7. 若切换后的本机 HTTP 健康检查失败，自动恢复到上一版本。

第一次运行会把现有 `/usr/local/nginx/html` 移入 `releases/bootstrap-*` 作为回滚版本。脚本不会自动删除历史发布，也不会重启 Nginx 或后端。服务器密码由 SSH 交互输入，不会写入脚本。

常用参数：

```powershell
# node_modules 已可信且不需要重装
.\deploy-nginx.ps1 -SkipInstall

# 只构建并生成压缩包，不上传
.\deploy-nginx.ps1 -BuildOnly

# 使用已有 SSH 私钥
.\deploy-nginx.ps1 -IdentityFile 'C:\path\to\key'
```

如需人工回滚，在服务器先确认目标目录，然后原子替换软链接：

```bash
ls -la /usr/local/nginx/releases
ln -s /usr/local/nginx/releases/目标版本 /usr/local/nginx/.html-rollback
mv -Tf /usr/local/nginx/.html-rollback /usr/local/nginx/html
curl -f http://127.0.0.1/ >/dev/null
```

不要把账号密码、私钥或平台密钥写进此脚本。生产接口地址由 `.env.production` 管理。

