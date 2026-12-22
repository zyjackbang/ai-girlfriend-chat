# -*- coding: utf-8 -*-
"""收尾适配：引导路径改项目内 .api-key，参考文档去掉 OpenClaw 专属规则与旧输出目录。"""
import sys

BASE = "/workspace/app/tools/runninghub"


def patch(path, repl):
    p = BASE + path
    src = open(p, encoding="utf-8").read()
    for old, new, expect in repl:
        got = src.count(old)
        if got != expect:
            sys.stderr.write("%s HIT %d != %d :: %r\n" % (path, got, expect, old[:70]))
            sys.exit(1)
        src = src.replace(old, new)
    open(p, "w", encoding="utf-8").write(src)
    print("ok", path)


OLD_STEP4 = '"4. Send the key in chat or add to ~/.openclaw/openclaw.json: skills.entries.runninghub.apiKey",'
NEW_STEP4 = '"4. Send the key in chat, or put it in /workspace/app/tools/runninghub/.api-key",'

patch("/scripts/runninghub.py", [(OLD_STEP4, NEW_STEP4, 2)])

# 输出目录：上游的 /tmp/openclaw/rh-output/ 在本项目不存在，统一到 tools/runninghub/output/
OUT_OLD = "/tmp/openclaw/rh-output/"
OUT_NEW = "/workspace/app/tools/runninghub/output/"

patch("/references/ai-application.md", [
    (OUT_OLD, OUT_NEW, 8),
    (
        "  1. Call message tool: { \"action\": \"send\", \"text\": \"1. 全能图片2.0 — 多功能图片生成\", \"media\": \""
        + OUT_NEW + "app_covers/cover_xxx.png\" }",
        "  1. 把封面图交给用户看，并配上一句中文说明，例如「1. 全能图片2.0 — 多功能图片生成」"
        "（封面位于 " + OUT_NEW + "app_covers/cover_xxx.png）",
        1,
    ),
])

patch("/references/output-delivery.md", [
    (OUT_OLD, OUT_NEW, 1),
    (
        "Step 2 — Then respond with `NO_REPLY` (prevents duplicate message).",
        "Step 2 — 本宿主没有 OpenClaw 的 `message` 工具，也不需要回 `NO_REPLY`："
        "直接在回复里给出产物路径 + 模型名 + 花费即可。",
        1,
    ),
    (
        "| `INSUFFICIENT_BALANCE` | \"余额不够啦～\" → https://www.runninghub.cn/vip-rights/4 |",
        "| `INSUFFICIENT_BALANCE` | 先跑 `--check` 看 `points_value`：积分确实为 0 才说\"积分不够啦～\" "
        "并给充值入口 https://www.runninghub.cn/vip-rights/4 ；积分够却报这个错，说明是该端点的其它限制，"
        "不要让用户白充钱。**注意 `balance`（美元钱包余额）已不参与扣费，不要拿它判断** |",
        1,
    ),
])
