# API Key 配置（本项目适配版）

> 上游原版把 Key 存进 `~/.openclaw/openclaw.json`，本项目没有那个宿主，已改为
> **项目内 Key 文件**：`/workspace/app/tools/runninghub/.api-key`（已被 `.gitignore` 忽略）。
> 额度口径按**积分**判定（2026-11-20 用户明确要求：海外生成一律扣积分，不管钱包）——
> 积分为 0 才拦，积分 > 0 放行，读不到积分数字也放行（不猜、不误拦）。`balance`（美元钱包
> 余额）只作为原始数据留在返回体里供排查，不参与判定。同日实测出现过「积分 43499.02 却
> 两条通道都回 605」的情况，排查记录见 `../LOCAL_ADAPTATIONS.md` 第一节——**遇到 605 先按
> 那里走，不要因此改判定口径**。

## 〇、站点（本项目已配好，一般不用动）

本项目用的是**海外站**，已固化在 `/workspace/app/tools/runninghub/.site`（内容一行 `ai`）。
所以直接跑脚本就会打 `www.runninghub.ai`，**不需要每次带环境变量**（shell 环境变量不跨命令
保留，靠环境变量配站点迟早会漏一次、然后报「Key 无效」）。

```bash
cat /workspace/app/tools/runninghub/.site      # 查看当前站点
printf 'ai\n' > /workspace/app/tools/runninghub/.site   # 切海外站
printf 'cn\n' > /workspace/app/tools/runninghub/.site   # 切国内站
```

生效优先级（高 → 低）：

1. `RUNNINGHUB_API_HOST=https://...` —— 完整覆盖域名
2. `RUNNINGHUB_SITE=ai|cn` —— 临时切换，只对当前这条命令生效
3. `.site` 文件 —— **持久配置，本项目用这个**
4. `.api-key` 若是 JSON 形态，可带 `{"apiKey": "...", "site": "ai"}`
5. 都没有 → 国内站 `www.runninghub.cn`

⚠️ Key 与站点必须匹配：海外站的 Key 打国内站会返回 `APIKEY_USER_NOT_FOUND`，
`--check` 报 `invalid_key`「Key 不太对」——这时先确认站点，别急着重建 Key。

## 一、先看账号状态

```bash
python3 /workspace/app/tools/runninghub/scripts/runninghub.py --check
```

按返回的 `status` 回应用户（**判定只看积分**）：

| status | 含义 | 对用户怎么说 |
|--------|------|--------------|
| `ready` | Key 有效、积分不为 0 | 「账号就绪！当前积分 {points}，想做点什么？生图、视频、配音都可以找我～」 |
| `no_key` | 没配 Key | 走下面「二、引导配置」 |
| `no_balance` | 积分为 0 | 「积分是 0，充一下就能继续」+ 充值入口 https://www.runninghub.ai/vip-rights/4 |
| `invalid_key` | Key 无效/过期 | **先确认站点是否匹配**（见上一节：海外 Key 打国内站就是这个报错），再说「Key 不太对，去这里看看：https://www.runninghub.ai/enterprise-api/sharedApi」 |

返回字段说明：

- `points` / `points_value` —— 积分余额，**判定只看这个**
- `credit_kind` —— `points` = 读到积分并按它判；`unknown` = 账号没回积分字段、或值不是数字，
  这时无从判断，**一律放行交给上游**（绝不因为读不到就拦用户）
- `balance` / `currency` / `coins` —— 美元钱包余额与旧账单字段，**只是原始数据、不参与判定**。
  排查 605 时可以看一眼，但不要拿它当额度结论
- `api_type` —— Key 类型：`SHARED`（企业级共享 API）/ `NORMAL`（消费级）

⚠️ **遇到 605 先看这里**：2026-11-20 用真实账号实测过一次（积分 43499.02、余额 $0.0098 USD，
企业级与消费级两把 Key 同账号同额度），标准端点与 AI 应用**两条通道**提交都被上游拒绝：

- 标准端点 → `errorCode 605`「Your balance is insufficient. Please top up your account.」
- AI 应用 → `code 605` `NOT_ENOUGH_BALANCE`（文件已上传成功、鉴权通过，卡在扣费校验）

**✅ 次日（2026-11-21）换消费级 Key 重测，根因已定位**：

| Key 类型 | 标准模型端点 | AI 应用 |
|----------|--------------|---------|
| 企业级 `SHARED` | ❌ `605` 额度不足 | ❌ `605` `NOT_ENOUGH_BALANCE` |
| 消费级 `NORMAL` | ❌ `1014`「标准模型API仅限企业级-共享API Key调用」 | ✅ **成功**，积分 43499.02 → 43498.17，美元余额一分未动 |

⇒ 605 不是「积分没生效」，而是**企业级共享 API 那条通道自身没有可用额度**（两条通道各有
独立额度池）。账号积分本身是好的，消费级会员 Key 走 AI 应用能正常扣积分。
另：`1014` 是平台硬限制，消费级 Key 调不动标准模型端点，与额度无关、配置也绕不过。

**判定口径仍按积分不变**（用户明确要求：海外生成就是扣积分，不管钱包）。605 复现时按这个
顺序排查，不要回头改判定：

1. 先看用的是哪把 Key：企业级 Key 报 605 → 大概率是该通道没额度，换消费级 Key 走 AI 应用
2. 确认积分是否真的到账/生效——官网账单页的数字与 `--check` 的 `points_value` 对不对得上
3. 换一个端点或换一个 AI 应用再试，判断是全局问题还是单端点问题
4. 以上都正常仍 605 → 属上游侧问题，带着 `errorCode`、端点名、时间点找 RunningHub 确认

脚本返回的 `hint` 字段已经把这套话术写好了，直接转达用户即可。完整实测证据（含扣费前后
数字）与中途的判断反转过程见 `../LOCAL_ADAPTATIONS.md` 第一节。

## 二、引导配置

用户没有 Key 时，按这四步引导：

1. 注册 / 登录 https://www.runninghub.cn
2. 在「企业级 → 共享 API」页新建 Key：https://www.runninghub.cn/enterprise-api/sharedApi
3. 给账号**充积分**：https://www.runninghub.ai/vip-rights/4
4. 把 Key 发给我

## 三、保存 Key

用户发来 Key 后，先验证再落盘：

```bash
# 1) 验证（不会写入任何文件）
python3 /workspace/app/tools/runninghub/scripts/runninghub.py --check --api-key THE_KEY

# 2) status=ready 才保存：写进项目内 Key 文件，权限收紧到 600
printf '%s\n' 'THE_KEY' > /workspace/app/tools/runninghub/.api-key
chmod 600 /workspace/app/tools/runninghub/.api-key
```

把 `THE_KEY` 换成用户实际给的 Key。之后所有调用都不用再带 `--api-key`。

### Key 的读取顺序（脚本内置）

1. 命令行 `--api-key`
2. 环境变量 `RUNNINGHUB_API_KEY`
3. **项目内 `/workspace/app/tools/runninghub/.api-key`**（本适配新增，`key_source` 显示 `file`）
4. `~/.runninghub/api_key`
5. `~/.openclaw/openclaw.json`（上游遗留兜底，`key_source` 显示 `config`）

### 红线

- Key 明文只能进 `.api-key`，**禁止**写进 `src/`、`pb_hooks/`、前端环境变量或任何构建产物
- 回复用户时不要复述 Key 明文，只说「已收到并配置好」；脚本自身输出的是 `key_prefix`（前 4 位 + `****`）
- `.api-key` 已在 `.gitignore` 中，禁止提交
