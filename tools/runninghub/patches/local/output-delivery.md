# Output & Delivery

## Progress Notification (for slow tasks)

For video, AI app, 3D, and music generation: **ALWAYS send a `message` notification BEFORE starting the script.** These tasks take 1-10+ minutes. Users must know the task has started.

```json
{ "action": "send", "text": "开始生成啦，视频一般需要几分钟，请稍等～ 🎬", "target": "<user>" }
```

Do this BEFORE calling `exec` to run the script. For fast tasks (text-to-image, image upscale, TTS), notification is optional.

## Media (image/video/audio/3D)

Script prints `OUTPUT_FILE:/path` and optionally `COST:¥X.XX`.

**You MUST use the `message` tool to deliver files. Printing file paths as text does NOT work — users on Feishu/Lark/Slack cannot access local paths.**

Step 1 — ALWAYS call `message` tool:
```json
{ "action": "send", "text": "搞定啦！花了 ¥0.12～ 要不要做成视频？🐱", "media": "/workspace/app/tools/runninghub/output/cat.jpg" }
```
Step 2 — 本宿主没有 OpenClaw 的 `message` 工具，也不需要回 `NO_REPLY`：直接在回复里给出产物路径 + 模型名 + 花费即可。

**If `message` tool call fails** (error/exception):
- Retry the `message` tool call once.
- If still fails → include `OUTPUT_FILE:<path>` in text AND tell user: "文件生成好了但发送遇到问题，我再试一次～"

**NEVER do these**:
- Print `OUTPUT_FILE:` as first-choice delivery (users see raw text, not a file!)
- Show `runninghub.cn` URLs (internal, users cannot open)
- Use `![](...)` markdown images
- Say "已发送" or "点击下面的附件" without actually calling `message` tool

## Text Results

Print the text directly to user. Include cost if `COST:` line present.

## Errors & Retry

| Error | Action |
|-------|--------|
| `NO_API_KEY` | Guide key setup → Read `{baseDir}/references/api-key-setup.md` |
| `AUTH_FAILED` | Key expired → https://www.runninghub.cn/enterprise-api/sharedApi |
| `INSUFFICIENT_BALANCE` | 先跑 `--check` 看 `points_value`：积分为 0 → "积分不够啦～" + 充值入口 https://www.runninghub.ai/vip-rights/4 ；积分不为 0 却仍报 605 → 照返回里的 `hint` 走（确认积分是否已生效、该通道是否已开通积分计费、换个端点或应用再试），**不要原样重复提交同一任务**。判定口径按积分，不因为遇到 605 就改 |
| `TASK_FAILED` | For video: offer fallback model. For others: show friendly error, offer retry. |

## General Notes

- Video is slow (1-5 min); script auto-polls up to 20 min.
- Images < 5MB → base64; larger → upload first.
- Key order: `--api-key` flag → `RUNNINGHUB_API_KEY` env → config file.
