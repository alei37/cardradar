# 部署笔记（阿里云 ECS）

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
