# -*- coding: utf-8 -*-
"""纠正：--check 不能只报积分就说 ready。

2026-11-20 实测（海外站，账号 remainPoint=43499.02 / remainMoney=0.0098 USD）：
  - 标准端点 rhart-image-n-g31-flash/text-to-image
      → errorCode 605 "Your balance is insufficient. Please top up your account."
  - AI 应用 1873566699474571266（一键抠图，文件已上传成功）
      → code 605 NOT_ENOUGH_BALANCE
两条通道都拒单，说明上游在提交任务时校验的是 remainMoney（美元余额），
43499 积分在 API 通道上没有被接受。

所以「积分优先」的判定会对用户说谎：报 ready，实际一提交就 605。
改成双口径如实呈现 —— 两个数字都给，并在余额过低时明确标出提交风险，
由用户自己决定要不要试，而不是替他猜哪笔钱才算数。
"""
import sys

P = "/workspace/app/tools/runninghub/scripts/runninghub.py"
src = open(P, encoding="utf-8").read()

OLD = '''    # credit_kind 告诉调用方这次是按哪笔额度判的：points=积分（当前主流），balance=回退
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
            "recharge_url": RECHARGE_URL,
        }, ensure_ascii=False))
        return

    print(json.dumps({"status": "ready", **account}, ensure_ascii=False))
'''

NEW = '''    # 双口径如实呈现，不替用户猜哪笔钱才算数。
    # 实测（2026-11-20，海外站）：积分 43499.02、美元余额 $0.0098 时，标准端点与 AI 应用
    # 两条通道提交都回 605 balance insufficient —— 上游校验的是 remainMoney。
    # 所以积分充足但余额极低时，必须把提交风险标出来，否则 --check 报 ready 等于骗人。
    if points_num is not None:
        credit_ok = points_num > 0
        credit_kind = "points"
    else:
        credit_ok = balance_num > 0
        credit_kind = "balance"

    # 余额低于一美分：实测这个水平提交任何任务都会被 605 拒
    money_risky = balance_num < MONEY_RISK_FLOOR
    submit_risk = "high" if money_risky else "low"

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
        "submit_risk": submit_risk,
    }

    if not credit_ok:
        print(json.dumps({
            "status": "no_balance",
            **account,
            "message": (
                "账户积分为 0，提交不了生成任务。"
                if credit_kind == "points"
                else "没读到积分、钱包余额也是 0，提交不了生成任务。"
            ),
            "recharge_url": RECHARGE_URL,
        }, ensure_ascii=False))
        return

    result = {"status": "ready", **account}
    if money_risky:
        # 积分够但余额几乎为 0：Key 是好的，可提交大概率被 605 拒。如实说明，别报喜不报忧。
        result["warning"] = (
            f"积分有 {points_str}，但钱包余额只剩 {balance_str} {currency}。"
            "实测这种情况下标准端点与 AI 应用提交任务都会被上游以 605 "
            "(balance is insufficient / NOT_ENOUGH_BALANCE) 拒单——上游校验的是美元余额，"
            "积分目前没有被 API 通道接受。要先充值才能真的跑起来。"
        )
        result["recharge_url"] = RECHARGE_URL
    print(json.dumps(result, ensure_ascii=False))
'''

OLD_CONST = '''API_HOST = _resolve_api_host()'''
NEW_CONST = '''# 钱包余额低于这个数就标记 submit_risk=high：实测 $0.0098 时两条通道都被 605 拒。
# 只用于「提前预警」，不作为硬拦截——上游真实的最低预授权门槛未知，不替它拍板。
MONEY_RISK_FLOOR = 0.01

API_HOST = _resolve_api_host()'''

for old, new, expect in [(OLD_CONST, NEW_CONST, 1), (OLD, NEW, 1)]:
    got = src.count(old)
    if got != expect:
        sys.stderr.write("HIT %d != %d :: %r\n" % (got, expect, old[:70]))
        sys.exit(1)
    src = src.replace(old, new)

open(P, "w", encoding="utf-8").write(src)
print("ok dual-credit")
