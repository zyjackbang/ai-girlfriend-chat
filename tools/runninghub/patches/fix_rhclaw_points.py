# -*- coding: utf-8 -*-
"""把 RHClaw 技能的额度判定从「只看美元钱包余额」改成「积分优先」。

RunningHub 已统一按积分计费，remainMoney 是旧账单遗留字段（常年为 0）。
原实现只读 remainMoney，导致有积分的账号被 --check 判成 no_balance。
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


OLD_TAIL = '''    data = resp.get("data", {})
    balance = data.get("remainMoney")
    balance_str = str(balance) if balance is not None else "0"
    currency = data.get("currency", "CNY")

    try:
        balance_num = float(balance_str)
    except (ValueError, TypeError):
        balance_num = 0.0

    if balance_num <= 0:
        print(json.dumps({
            "status": "no_balance",
            "key_prefix": key_prefix,
            "key_source": key_source,
            "balance": balance_str,
            "currency": currency,
            "coins": data.get("remainCoins", "0"),
            "running_tasks": data.get("currentTaskCounts", "0"),
            "api_type": data.get("apiType", ""),
            "message": "Wallet balance is zero. Recharge required.",
            "recharge_url": "https://www.runninghub.cn/vip-rights/4",
        }, ensure_ascii=False))
        return

    print(json.dumps({
        "status": "ready",
        "key_prefix": key_prefix,
        "key_source": key_source,
        "balance": balance_str,
        "currency": currency,
        "coins": data.get("remainCoins", "0"),
        "running_tasks": data.get("currentTaskCounts", "0"),
        "api_type": data.get("apiType", ""),
    }, ensure_ascii=False))
'''

NEW_TAIL = '''    data = resp.get("data", {})

    # --- 额度口径：RunningHub 已统一按「积分」计费 ---
    # remainMoney / remainCoins 是旧账单遗留字段：账单切积分后 remainMoney 常年为 0，
    # 只按它判会把「账号里明明有积分」误判成 no_balance（本技能历史上就这么报错过）。
    # 所以积分优先；仅当积分字段完全读不到时才回退看钱包余额，兼容尚未切换的老账号。
    points_raw = None
    for field in ("remainPoint", "remainPoints", "points", "remainPointsStr"):
        if data.get(field) is not None:
            points_raw = data.get(field)
            break
    points_str = str(points_raw).strip() if points_raw is not None else ""

    try:
        points_num = float(points_str) if points_str else None
    except (ValueError, TypeError):
        points_num = None

    balance = data.get("remainMoney")
    balance_str = str(balance) if balance is not None else "0"
    currency = data.get("currency", "CNY")

    try:
        balance_num = float(balance_str)
    except (ValueError, TypeError):
        balance_num = 0.0

    # credit_kind 告诉调用方这次是按哪笔额度判的：points=积分（当前主流），balance=回退
    if points_num is not None:
        credit_ok = points_num > 0
        credit_kind = "points"
    else:
        credit_ok = balance_num > 0
        credit_kind = "balance"

    account = {
        "key_prefix": key_prefix,
        "key_source": key_source,
        "points": points_str,
        "points_value": points_num,
        "credit_kind": credit_kind,
        "balance": balance_str,
        "currency": currency,
        "coins": data.get("remainCoins", "0"),
        "running_tasks": data.get("currentTaskCounts", "0"),
        "api_type": data.get("apiType", ""),
    }

    if not credit_ok:
        print(json.dumps({
            "status": "no_balance",
            **account,
            "message": (
                "账户积分为 0，提交不了生成任务（RunningHub 已统一按积分计费，"
                "钱包里的美元余额不再参与扣费）。"
                if credit_kind == "points"
                else "没读到积分、钱包余额也是 0，提交不了生成任务。"
            ),
            "recharge_url": "https://www.runninghub.cn/vip-rights/4",
        }, ensure_ascii=False))
        return

    print(json.dumps({"status": "ready", **account}, ensure_ascii=False))
'''

# 额度不足的归一化关键词：上游账单切积分后，报错文案里是「积分/点数」而不是「余额」，
# 不加进去会被归成 API_ERROR，丢掉充值引导。
OLD_KW = '["balance", "insufficient", "余额", "credit"]'
NEW_KW = '["balance", "insufficient", "余额", "credit", "积分", "点数", "point"]'

OLD_STEP = '"3. Recharge wallet at https://www.runninghub.cn/vip-rights/4",'
NEW_STEP = '"3. Recharge POINTS (账户积分) at https://www.runninghub.cn/vip-rights/4",'

patch("/scripts/runninghub.py", [
    (OLD_TAIL, NEW_TAIL, 1),
    (OLD_KW, NEW_KW, 2),
    (OLD_STEP, NEW_STEP, 2),
])
