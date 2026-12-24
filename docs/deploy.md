# 部署笔记（阿里云 ECS）

## 生产现状（2026-12-24 上线）

| 项 | 值 |
| --- | --- |
| 主机 | 阿里云 ECS，2C2G，40G 系统盘（已用 4.1G） |
| 入口 | nginx 1.18 → `127.0.0.1:8790` |
| 进程 | systemd `cardradar.service`，用户 `cardradar`，工作目录 `/srv/cardradar` |
| Node | `/opt/node/bin/node`（v26.15.0，`node:sqlite` 无需实验开关） |
| 数据 | `/srv/cardradar/data`（SQLite + WebP 媒体） |
| 域名 | `card.hebeijiantan.com`（A 记录待添加；添加后 `certbot --nginx -d card.hebeijiantan.com --redirect`） |
| 采集写入 | `POST /api/ingest/observations`，需 `Authorization: Bearer <INGEST_TOKEN>` |

坑位记录：

1. 服务器在国内，**未备案的域名走 80 端口会被阿里云拦截**（返回 `403 Non-compliance ICP Filing`），所以 `nip.io` 之类的临时域名无法做 HTTP-01 证书验证；子域名必须挂在自己已备案的主域下。
2. 打包时**不要直接拷运行中的 `cardradar.db`**：WAL 未 checkpoint 会丢掉最近写入的报价，需要在本地 `PRAGMA wal_checkpoint(TRUNCATE)`，或者到服务器上重新 ingest。
3. 不要把 `HOST` 当环境变量名：conda 环境自带 `HOST`，会覆盖绑定地址；本项目用 `CARD_RADAR_HOST`。

---

## 准备

- 域名已备案，解析 A 记录到 ECS 公网 IP。
- 安全组开放 22、80、443；不要暴露 8787。
- 安装 Docker Engine 与 Docker Compose v2。

## 上传

```bash
# 在本地项目根目录
rsync -az --delete data/media/ user@server:/opt/cardradar/data/media/
rsync -az data/catalog.json user@server:/opt/cardradar/data/
# 应用文件按需 rsync 或 git clone
```

注意：不要上传 `data/.cache/`、临时截图或本机 `cardradar.db`（除非确实要迁移历史）。

## 启动

```bash
cd /opt/cardradar
cp .env.example .env
# 编辑 DOMAIN 与 INGEST_TOKEN
docker compose up -d --build
docker compose ps
curl http://127.0.0.1:8787/api/health
```

## 采集器推送

若采集器跑在另一台机器：

```bash
CARD_INGEST_URL=https://cardradar.example.com/api/ingest/observations \
INGEST_TOKEN=... node tools/collect-brand-feed.mjs --game=super-mario-odyssey
```

如果采集器也放在 ECS 上，建议使用 `--profile` 或单独容器运行，避免与公网 Web 进程混在一起。

## 回滚

```bash
docker compose down
docker image prune -f
# 恢复上一版本代码后重新 build/up
```
