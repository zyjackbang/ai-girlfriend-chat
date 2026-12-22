# -*- coding: utf-8 -*-
"""把写死的站点域名改成可配置：国内站 .cn（默认）/ 海外站 .ai。

上游 README 让用户去 www.runninghub.ai 建 Key，脚本却把域名写死成 www.runninghub.cn。
海外账号的 Key 打到国内站会直接鉴权失败（APIKEY_USER_NOT_FOUND），这是「配了 Key 还报错」
的另一个根因。改成 RUNNINGHUB_SITE / RUNNINGHUB_API_HOST 可切换。
"""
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


OLD_CONST = '''BASE_URL = "https://www.runninghub.cn/openapi/v2"
ACCOUNT_STATUS_URL = "https://www.runninghub.cn/uc/openapi/accountStatus"
'''

NEW_CONST = '''# --- 站点可切换 ---
# 国内站 www.runninghub.cn（默认）/ 海外站 www.runninghub.ai。
# 上游把域名写死成 .cn，但它的 README 又让用户去 .ai 建 Key —— 海外账号的 Key 打到
# 国内站会直接鉴权失败（APIKEY_USER_NOT_FOUND）。两种环境变量都能切，后者优先级更高：
#   RUNNINGHUB_SITE=ai                 简写，也认 global / overseas / intl
#   RUNNINGHUB_API_HOST=https://...    完整覆盖（不带协议时自动补 https://）
def _resolve_api_host() -> str:
    explicit = os.environ.get("RUNNINGHUB_API_HOST", "").strip().rstrip("/")
    if explicit:
        return explicit if explicit.startswith("http") else "https://" + explicit
    site = os.environ.get("RUNNINGHUB_SITE", "cn").strip().lower()
    if site in ("ai", "global", "overseas", "intl", "international"):
        return "https://www.runninghub.ai"
    return "https://www.runninghub.cn"


API_HOST = _resolve_api_host()
BASE_URL = API_HOST + "/openapi/v2"
ACCOUNT_STATUS_URL = API_HOST + "/uc/openapi/accountStatus"
MANAGE_URL = API_HOST + "/enterprise-api/sharedApi"
RECHARGE_URL = API_HOST + "/vip-rights/4"
'''

patch("/scripts/runninghub.py", [
    (OLD_CONST, NEW_CONST, 1),
    # 两处 steps 块缩进不同（require_api_key 12 空格 / cmd_check 16 空格），
    # 所以按不含行首缩进的字面量逐条替换，各命中 2 次
    ('"1. Register/login at https://www.runninghub.cn",',
     "f\"1. Register/login at {API_HOST.replace('https://www.', '')}\",", 2),
    ('"2. Create API Key at https://www.runninghub.cn/enterprise-api/sharedApi",',
     'f"2. Create API Key at {MANAGE_URL}",', 2),
    ('"3. Recharge POINTS (账户积分) at https://www.runninghub.cn/vip-rights/4",',
     'f"3. Recharge POINTS (账户积分) at {RECHARGE_URL}",', 2),
    ('"manage_url": "https://www.runninghub.cn/enterprise-api/sharedApi",',
     '"manage_url": MANAGE_URL,', 3),
    ('"recharge_url": "https://www.runninghub.cn/vip-rights/4",',
     '"recharge_url": RECHARGE_URL,', 3),
    ('"manage_url": "https://www.runninghub.cn/enterprise-api/sharedApi",\n',
     '"manage_url": MANAGE_URL,\n', 0),  # 断言：上一步已吃完，不该再有残留
])

# app.py：删掉自己那份写死的 API_HOST，改为从 runninghub 复用，保证单一来源
patch("/scripts/runninghub_app.py", [
    ('API_HOST = "https://www.runninghub.cn"\n', '', 1),
    ('from runninghub import resolve_api_key, require_api_key, cmd_check, poll_task, fix_mov_to_mp4  # noqa: E402',
     'from runninghub import (  # noqa: E402\n'
     '    API_HOST,\n'
     '    resolve_api_key,\n'
     '    require_api_key,\n'
     '    cmd_check,\n'
     '    poll_task,\n'
     '    fix_mov_to_mp4,\n'
     ')', 1),
])
