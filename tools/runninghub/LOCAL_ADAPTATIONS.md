# 本项目适配记录（RHClaw / RunningHub Skill）

来源：<https://github.com/HM-RunningHub/OpenClaw_RH_Skills>
上游版本：`21ade9836e1e`（2026-08-18，*update: drop Sora from video menu and switch docs to runninghub.ai*）
安装位置：`/workspace/app/tools/runninghub/`
安装时间：2026-11-20

> 这是一份**直连 RunningHub 的独立命令行客户端**（Python + curl，420 个标准端点 + 任意 AI 应用），
> 用用户自己的 Key 计费，**不走本项目的 `pb_hooks` 代理、也不进前端构建产物**。
> 与项目原有的海外版通道（`src/lib/rhGlobal.ts` + `pb_hooks/rh_global.pb.js`）是两套并行链路。

---

## 一、为什么不能直接用上游原版

上游是给 OpenClaw / DeepSeek Harness 写的，直接搬过来会踩三个坑，其中两个表现就是
「账号明明有积分却一直报错」：

### 1. 额度判定：按积分（用户定稿），但上游实测撞过 605，排查记录留在这一节

`scripts/runninghub.py` 的 `cmd_check()` 原本只读上游返回的 `remainMoney`（美元钱包余额）：

```python
balance = data.get("remainMoney")
if balance_num <= 0:  →  status: "no_balance"
```

**最终口径（2026-11-20 用户明确要求：「不要管钱包，所有海外生成，就是扣积分」）**：

- 积分为 0 → `no_balance`，提前拦下，省掉一整轮等待
- 积分 > 0 → `ready`
- **读不到积分数字**（账号没回积分字段，或值不是数字）→ `ready` 放行，交给上游裁决，
  绝不因为「读不到」就拦用户；此时 `credit_kind` 标 `unknown`
- 积分按 `remainPoint` → `remainPoints` → `points` → `remainPointsStr` 顺序取，
  与本项目后端 `pb_hooks/rh_global.pb.js` 的取值顺序保持一致
- `balance` / `coins` / `currency` 仍原样留在返回体里，**只作排查用的原始数据、不参与判定**

#### 中途的一次判断反转（记下来，避免再犯）

第一版改成「积分优先、余额只作回退」，方向是对的。但随后实测撞到 605（见下一小节），
我一度改成「两笔都读、两笔都为 0 才拦、余额低于一美分就预警」的双口径版本，并在 `--check`
返回里加了 `submit_risk` / `warning` 两个字段。用户明确否掉了这个方向，于是回到纯积分口径，
那两个字段已删除。

**教训**：额度口径是产品决策，不是纯技术推断。实测数据要如实报告，但不能拿它去覆盖用户
明确给出的口径——正确做法是把证据摆出来、让用户决定，然后照办。

#### 实测记录：积分 43499 却两条通道都回 605（605 复现时先看这里）

2026-11-20，真实海外站账号：`remainPoint=43499.02`、`remainMoney=0.0098`、
`currency=USD`、`remainCoins=0`。企业级（`apiType=SHARED`）与消费级（`apiType=NORMAL`）
两把 Key 挂在同一账号上，四个额度字段完全一致 ⇒ 不是「两把 Key 两个钱包」。
账户接口一共只返回 6 个字段（`apiType` / `currency` / `currentTaskCounts` / `remainCoins` /
`remainMoney` / `remainPoint`），**没有第二种积分口径**。

| 通道 | 命令 | 上游返回 |
|------|------|----------|
| 标准端点 | `--endpoint rhart-image-n-g31-flash/text-to-image --param resolution=1k` | `errorCode 605`「Your balance is insufficient. Please top up your account.」 |
| AI 应用 | `runninghub_app.py --run 1873566699474571266`（一键抠图，**文件已上传成功**） | `code 605` `NOT_ENOUGH_BALANCE` |

上传成功 ⇒ Key 有效、鉴权通过、站点正确；两条通道都是卡在**扣费校验**这一步。

**判定口径不因此改变**（用户已定）。605 复现时按这个顺序排查，不要回头改判定：

1. 官网账单页的积分数字与 `--check` 的 `points_value` 对不对得上（积分是否真的已生效）
2. 该通道是否已开通积分计费（企业级共享 API 与 AI 应用可能是两个独立开关）
3. 换一个端点 / 换一个 AI 应用再试，判断是全局问题还是单端点问题
4. 以上都正常仍 605 → 属上游侧问题，带着 `errorCode`、端点名、时间点找 RunningHub 确认

这套话术已写进脚本的 `INSUFFICIENT_HINT` 常量，605 时随 `hint` 字段一起返回，直接转达用户即可。

#### ✅ 根因已定位（2026-11-21）：605 是「企业级通道没有可用额度」，不是积分问题

次日换**消费级 Key**（`apiType=NORMAL`，同一账号、同样显示 43499.02 积分）重测，两条通道给出
完全不同的结果，605 的成因当场水落石出：

| Key 类型 | 标准模型端点 | AI 应用 |
|----------|--------------|---------|
| 企业级 `SHARED`（137f****） | ❌ `605` 额度不足 | ❌ `605` `NOT_ENOUGH_BALANCE` |
| 消费级 `NORMAL`（2c42****） | ❌ `1014`「标准模型API仅限企业级-共享API Key调用」 | ✅ **成功出图，5 秒** |

消费级 Key 那次成功生成的扣费实证（同一账号、生成前后各查一次）：

| | 生成前 | 生成后 |
|---|---|---|
| `remainPoint` 积分 | 43499.02 | **43498.17**（扣 0.85） |
| `remainMoney` 美元余额 | 0.0098 | 0.0098（**一分未动**） |

⇒ 三条结论，都已被实测钉死：

1. **账号积分是真实可用的**，「积分没生效」这个猜测排除；之前的 605 是**企业级共享 API
   那条通道自身没有可用额度**（未充值 / 未开通），与账号积分无关。上面四步排查的第 2 步
   （「该通道是否已开通积分计费」）就是命中点——两条通道各有独立额度池。
2. **消费级会员 Key 走 AI 应用 = 纯扣积分，钱包余额不参与**，与用户定的口径完全一致。
3. **标准模型端点是平台硬性限制**：`errorCode 1014`，只认企业级共享 Key，消费级 Key 无论
   额度多少都调不动。所以「全部改走消费级」必然意味着标准端点（万相 3.0 视频 /
   Seedream 5.5 图生图 / Seedance 视频）在本客户端不可用——这不是配置能绕过的。

复现命令（消费级 Key 已在 `.api-key`）：

```bash
cd /workspace/app/tools/runninghub
python3 patches/import_key_from_project.py --kind csm   # 取消费级 Key（--kind ent 取企业级）
python3 scripts/runninghub.py --check                   # api_type=NORMAL / points=43498.17
# 标准端点 → 1014；AI 应用 → 成功
python3 scripts/runninghub_app.py --run 1873566699474571266 \
  --file 3:image=/workspace/app/templates/fixtures/test-face.jpg -o output/csm_app_test.png
```

另外把额度不足的报错归一化关键词从 `["balance","insufficient","余额","credit"]` 扩到加上
`"积分","点数","point"`（2 处），这样无论上游用哪种措辞，都能归一成 `INSUFFICIENT_BALANCE`
并带上充值入口与排查提示，而不是掉进 `API_ERROR`。

### 2. 站点域名写死成国内站，海外 Key 必然鉴权失败

上游 README 让用户去 **`www.runninghub.ai`**（海外站）建 Key 和充值，脚本里却把域名写死成
**`www.runninghub.cn`**（国内站）。上游最新那次提交的标题就是 *switch docs to runninghub.ai*
——**文档切了，脚本没跟着切**，属于上游遗漏。

后果：拿海外站的 Key 去打国内站，上游直接返回 `APIKEY_USER_NOT_FOUND`，表现为
`status: "invalid_key"`「Key 不太对」，用户反复重建 Key 也没用。

**已改为可配置**，并且**本项目已配成海外站**（`RUNNINGHUB_SITE=ai` 写进了 `.site` 文件）。

站点必须落文件而不是靠环境变量：shell 环境变量不跨命令保留，靠 `RUNNINGHUB_SITE=ai` 每次手动带，
漏一次就打回国内站、报「Key 无效」，很难排查。生效优先级（高 → 低）：

```bash
RUNNINGHUB_API_HOST=https://...   # 完整覆盖域名
RUNNINGHUB_SITE=ai                # 临时切换，只对当前命令生效；也认 global / overseas / intl
.site 文件                        # 持久配置 ← 本项目用这个，当前内容 ai
.api-key 的 JSON site 字段        # {"apiKey": "...", "site": "ai"}，省一个文件
（都没有）                         # 默认国内站 www.runninghub.cn
```

`API_HOST` / `BASE_URL` / `ACCOUNT_STATUS_URL` / `MANAGE_URL` / `RECHARGE_URL` 全部由它派生；
`runninghub_app.py` 删掉了自己那份写死的 `API_HOST`，改为从 `runninghub.py` 导入，保证单一来源。

### 3. Key 存储依赖 OpenClaw 宿主

原版把 Key 写进 `~/.openclaw/openclaw.json` 的 `skills.entries.runninghub.apiKey`，靠 OpenClaw
的 `primaryEnv` 机制注入成环境变量。本项目没有那个宿主。

**已新增项目内 Key 文件**作为首选来源，读取顺序：

1. 命令行 `--api-key`
2. 环境变量 `RUNNINGHUB_API_KEY`
3. **`/workspace/app/tools/runninghub/.api-key`**（新增，`key_source` 显示 `file`）
4. `~/.runninghub/api_key`（新增）
5. `~/.openclaw/openclaw.json`（上游遗留兜底，`key_source` 显示 `config`）

`.api-key` 支持纯文本一行，也兼容 `{"apiKey": "..."}` 形态；已写进 `.gitignore`，权限建议 600。

### 4. 输出目录不存在（环境适配）

脚本里三处硬编码的默认落盘路径 `/tmp/openclaw/rh-output/` 在本项目不存在，用户不给 `-o` 时
会写文件失败。已改为 `tools/runninghub/output/`（模块级常量 `DEFAULT_OUTPUT_DIR`），并在写盘前
`mkdir(parents=True, exist_ok=True)`。参考文档里的示例路径也一并更新（8 + 1 处）。

### 5. 宿主交付规则不适用（环境适配）

上游 CRITICAL RULES 要求用 OpenClaw 的 `message` 工具发媒体、然后回 `NO_REPLY`。本宿主没有
这个工具。`SKILL.md` 与 `references/output-delivery.md` 已改为「直接在回复里给出产物路径 +
模型名 + 花费」。`SKILL.md` 顶部的 `{baseDir}` 占位符也已固化为绝对路径，并新增第 9 条规则
明确「额度只认积分，不要看 balance」。

---

## 二、怎么用

```bash
cd /workspace/app/tools/runninghub

# 账号状态（配 Key 前后都先跑这个）
# 站点已在 .site 里配成海外站，不用带环境变量
python3 scripts/runninghub.py --check

# 临时切站点验证（只对这一条命令生效）
RUNNINGHUB_SITE=cn python3 scripts/runninghub.py --check

# 浏览 / 查端点（读本地 capabilities.json，不联网、不花钱）
python3 scripts/runninghub.py --list --type image
python3 scripts/runninghub.py --info rhart-image-n-pro/text-to-image

# 生成（默认落 output/）
python3 scripts/runninghub.py --endpoint rhart-image-n-pro/text-to-image \
  --prompt "a cute puppy, 4K cinematic" --param resolution=2k \
  -o output/puppy_$(date +%s).png

# AI 应用
python3 scripts/runninghub_app.py --list --sort hot
python3 scripts/runninghub_app.py --info <webappId>
```

Key 配置流程见 `references/api-key-setup.md`（已改成本项目版）。

---

## 三、验证记录（2026-11-20）

### 3.1 真实链路实测（用真实海外站账号，最有分量的一组）

Key 从项目已存的海外版企业级 Key 复用（`prefs.rhGlobalEntKey`，经
`patches/import_key_from_project.py` 搬运，全程不打印明文，落盘权限 600）。

| 步骤 | 结果 |
|------|------|
| `--check` | `status=ready`、`credit_kind=points`、积分 43499.02（余额 $0.0098 USD 仅作原始数据留档、不参与判定）、`api_type=SHARED`、`key_source=file` ✅ |
| 账户接口完整字段 | 仅 6 个：`apiType` / `currency=USD` / `currentTaskCounts` / `remainCoins=0` / `remainMoney=0.0098` / `remainPoint=43499.02`。**没有第二种积分字段** |
| 企业级 vs 消费级 Key | 两把 Key（`SHARED` / `NORMAL`）挂同一账号，四个额度字段完全一致 ⇒ 不是「两把 Key 两个钱包」 |
| AI 应用只读接口 | `--list --sort HOTTEST` 正常返回 70412 个应用、封面成功落盘 ⇒ Key 与站点都没问题 |
| **标准端点提交** | ❌ `errorCode 605`「Your balance is insufficient. Please top up your account.」 |
| **AI 应用提交** | ❌ `code 605` `NOT_ENOUGH_BALANCE`（文件已上传成功，卡在扣费校验） |

结论：链路（Key / 站点 / 鉴权 / 上传 / 端点目录）全部打通，**唯一的失败点是上游的扣费校验**。
这一次上游没有接受那 43499 积分。判定口径仍按用户要求以积分为准（见第一节）；
605 复现时按第一节的四步排查，不要回头改判定。

### 3.2 额度判定回归（`patches/test_rhclaw_check.py`，mock 响应，不联网不花钱）

12 项全部 PASS（积分口径定稿版）：

| 场景 | 期望 |
|------|------|
| 真实账号形态：积分 43499 + 余额 $0.0098 | `ready` / `points` / `points_value=43499.02` |
| 钱包 $0 + 积分 3298 | `ready` / `points`（余额不参与判定） |
| 积分为 0、钱包还有 $5.5 | `no_balance`（海外生成扣积分，积分为 0 就拦） |
| 积分与钱包都为 0 | `no_balance` |
| 积分字段用复数别名 `remainPoints` | `ready` / `points_value=100.5` |
| 积分字段用 `points` 别名 | `ready` / `points_value=77` |
| 账号无积分字段（老账单形态） | `ready` / `unknown`（放行不猜） |
| 无积分字段且钱包为 0 | `ready` / `unknown`（仍放行，不误拦） |
| 积分是脏值 `N/A` | `ready` / `unknown`（放行不猜） |
| 返回体不再含 `submit_risk` / `warning` | 每条用例都断言 |
| 额度不足关键词 + 605 带 `hint` | 各 2 处 |
| 站点固化为海外站 | `resolve_site()=ai` → `www.runninghub.ai` |

### 3.3 其它

`py_compile` 两个脚本通过；假 Key 走 `--check` 返回 `invalid_key` + `key_source=file`
（证明 Key 文件读取链路通、请求真的打到了上游）；`--list` / `--info` 正常读出 420 个端点
（video 230 / image 102 / string 52 / audio 20 / 3d 16）。

站点配置（本项目 `.site` = `ai`）实测：

| 检查 | 结果 |
|------|------|
| 不带任何环境变量时 `API_HOST` | `https://www.runninghub.ai` ✅ 文件配置生效 |
| `runninghub_app.py` 的 `API_HOST` | 同上 ✅ 单一来源，两个客户端一致 |
| `RUNNINGHUB_SITE=cn` 覆盖文件配置 | 切回 `https://www.runninghub.cn` ✅ 优先级正确 |
| 假 Key 实跑 `--check` | 上游返回 `APIKEY_USER_NOT_FOUND`，`manage_url` 为 `.ai` 域名 ✅ 出站确实打到海外站 |

### 3.4 「更新上游」流程已实跑验证（跑了两遍，第一遍抓出一个真问题）

不是纸上流程——真的执行了：用上游原版覆盖 `scripts/` + `data/` + `references/`
（覆盖后确认 `points_value` 已消失、回到上游旧口径），再按顺序重放全部 **10 个**补丁，
从 `patches/local/` 取回 4 个整文件重写的文档。

**第一遍重放抓出的问题**：`patches/local/` 里的 `SKILL.md` / `api-key-setup.md` /
`output-delivery.md` 存档还是**旧的双口径版本**——我在把文档改成积分口径之后忘了重新同步
存档，于是重放时旧存档把新文档覆盖了回去，`diff` 直接暴出三处口径倒退。
已从备份恢复正确文档、重新同步存档。

> ⚠️ **教训**：`patches/local/` 是「整文件重写」类改动的唯一真相来源。每次手改
> `SKILL.md` 或 `references/*.md` 之后，**必须立刻 `cp` 回 `patches/local/`**，
> 否则下次更新上游会静默把手改内容退回旧版。改完文档就同步存档，别攒着。

**第二遍重放（存档同步后）结果**：

- 10 个补丁全部 `ok`，无一断言失败
- `py_compile` 通过，回归测试 **12 项全 PASS**
- `diff -r` 与重放前的备份**逐字节一致**（排除 `__pycache__` 与下载的封面图）⇒ 补丁链收敛
- 真实账号 `--check` 返回 `ready` / `credit_kind=points` / `points_value=43499.02`

所以日后更新上游照第四节那段脚本跑即可，收敛性已经验证过。

---

## 四、更新上游

```bash
# 拉新版
cd /tmp && rm -rf rhskills && mkdir rhskills
curl -sSL https://github.com/HM-RunningHub/OpenClaw_RH_Skills/archive/refs/heads/main.tar.gz \
  | tar xz -C rhskills --strip-components=1

cd /workspace/app/tools/runninghub

# 1) 只覆盖上游真正拥有的文件：脚本 + 能力目录 + 会被补丁改回去的参考文档
#    注意不要覆盖 SKILL.md（第 3 步从存档取回）
cp /tmp/rhskills/runninghub/scripts/*.py           scripts/
cp /tmp/rhskills/runninghub/data/capabilities.json data/
cp /tmp/rhskills/runninghub/references/*.md        references/

# 2) 按顺序重打补丁（后面的补丁改的是前面补丁产出的代码，顺序不能乱）
#    注意 dualcredit / nofalseblock 是中途的双口径版本，已被 pointsonly 覆盖回积分口径；
#    但 pointsonly 匹配的正是 nofalseblock 产出的代码，所以这三个必须按序全跑，不能跳。
for f in patches/fix_rhclaw_points.py        patches/fix_rhclaw_keyfile.py \
         patches/fix_rhclaw_docs.py          patches/fix_rhclaw_outdir.py \
         patches/fix_rhclaw_host.py          patches/fix_rhclaw_sitefile.py \
         patches/fix_rhclaw_dualcredit.py    patches/fix_rhclaw_nofalseblock.py \
         patches/fix_rhclaw_pointsonly.py    patches/fix_rhclaw_605wording.py; do
  python3 "$f" || echo "!! $f 断言失败：上游改过这段，需人工对照"
done

# 3) 整文件重写 / 手动改过的文件，补丁恢复不了 → 从存档取回
cp patches/local/SKILL.md             SKILL.md
cp patches/local/api-key-setup.md     references/api-key-setup.md
cp patches/local/output-delivery.md   references/output-delivery.md
cp patches/local/ai-application.md    references/ai-application.md

# 4) 跑回归
python3 patches/test_rhclaw_check.py
python3 scripts/runninghub.py --check
```

**必须保留、不要被覆盖的文件**：`.api-key`（Key 明文）、`.site`（站点=ai）、`.gitignore`、
`output/`、`patches/`（含 `patches/local/` 存档）、本文件。存档里也各留了一份
（`patches/local/gitignore`、`patches/local/site`），误删可直接取回。

`.api-key` 若丢失，用 `python3 patches/import_key_from_project.py` 从项目已存的海外版
企业级 Key 重新搬运即可（读 PocketBase `user_settings.prefs.rhGlobalEntKey`，只打印脱敏摘要）。

补丁脚本每条替换都带命中次数断言，**已经应用过就会断言失败并中止、不会重复改写**——
所以它们只在「用上游覆盖之后」重跑才有意义。断言失败说明上游改了那段代码，需要人工对照，
不要直接放宽断言。

若上游后续自己修好了积分口径或站点配置，对应补丁会因断言失败而报出来，届时删掉那个补丁即可。

---

## 五、红线

- Key 明文只进 `tools/runninghub/.api-key`（已 gitignore）。**禁止**写进 `src/`、`pb_hooks/`、
  前端环境变量或任何构建产物；回复用户时不复述 Key 明文，只说「已收到并配置好」。
- 这套客户端是 Bash 侧工具，**不得**被前端代码 import / fetch；项目页面的 AI 调用仍走
  `pb_hooks` 代理（`__pb`），不要把 Key 暴露到浏览器。
- 生成产物落 `tools/runninghub/output/`，不要散落到源码目录。
- 判断账号能不能生成**只看积分**（`--check` 的 `points_value`）：积分为 0 才拦，积分 > 0 放行，
  读不到积分数字也放行（不猜、不误拦）。`balance`（美元钱包余额）**不参与判定**，只是留档的
  原始数据。这是用户明确定下的口径（「不要管钱包，所有海外生成就是扣积分」），
  **不要因为遇到 605 就自行改回双口径或余额口径**——要改先跟用户确认。
- 遇到 605 时照返回里 `hint` 字段的四步排查（积分是否已生效 → 该通道是否已开通积分计费 →
  换端点/换应用再试 → 带着 errorCode 找上游确认），**不要原样重复提交同一任务**，
  也不要改判定口径。完整实测记录见第一节。
