# -*- coding: utf-8 -*-
"""按用户口径定稿：海外生成一律按「积分」计，钱包余额不参与判定、不做预警。

2026-11-20 用户明确要求：「不要管钱包，所有海外生成，就是扣积分」。

保留的事实记录（不改变判定，只留给日后排查）：同一天实测账号 remainPoint=43499.02、
remainMoney=$0.0098 USD 时，标准端点与 AI 应用两条通道提交都回 605。用户确认按积分口径
处理，因此余额只作为原始字段留在返回体里，既不拦截也不预警。

若日后 605 复现，排查顺序见 LOCAL_ADAPTATIONS.md 第一节，不要直接改判定。
"""
import sys

P = "/workspace/app/tools/runninghub/scripts/runninghub.py"
src = open(P, encoding="utf-8").read()

REPL = []

# 1) 去掉不再使用的余额风险阈值常量
REPL.append((
    '''# 钱包余额低于这个数就标记 submit_risk=high：实测 $0.0098 时两条通道都被 605 拒。
# 只用于「提前预警」，不作为硬拦截——上游真实的最低预授权门槛未知，不替它拍板。
MONEY_RISK_FLOOR = 0.01

API_HOST = _resolve_api_host()''',
    '''API_HOST = _resolve_api_host()''', 1))

# 2) 判定改为纯积分口径
REPL.append((
    '''    # 实测（2026-11-20，海外站，账号 remainPoint=43499.02 / remainMoney=$0.0098 USD）：
    #   标准端点 rhart-image-n-g31-flash/text-to-image
    #       → errorCode 605 "Your balance is insufficient. Please top up your account."
    #   AI 应用 1873566699474571266（一键抠图，文件已上传成功、鉴权通过）
    #       → code 605 NOT_ENOUGH_BALANCE
    # 两条通道都拒单 ⇒ 上游提交时校验的是 remainMoney，那 43499 积分没被 API 通道接受。
    # 但这跟官网「统一积分计费」的口径冲突，可能是账号侧还没切、也可能积分需另行开通，
    # 单凭一次实测下不了定论。所以判定取最稳健的口径：
    #   两笔都为 0 → no_balance（那肯定跑不了）
    #   任一笔有钱 → ready，再按余额高低标 submit_risk，把风险如实交给用户判断
    # 这样无论上游最终认哪笔钱，都不会出现「明明能跑却被前置拦死」。
    points_ok = points_num is not None and points_num > 0
    money_ok = balance_num > 0
    credit_ok = points_ok or money_ok

    if points_num is None:
        credit_kind = "balance"       # 账号没有积分字段：老账单形态
    elif points_ok and money_ok:
        credit_kind = "both"
    elif points_ok:
        credit_kind = "points"
    else:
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
                f"账户积分与钱包余额都是 0（积分 {points_str or '未读到'}、"
                f"余额 {balance_str} {currency}），提交不了生成任务。"
            ),
            "recharge_url": RECHARGE_URL,
        }, ensure_ascii=False))
        return

    result = {"status": "ready", **account}
    if money_risky:
        # Key 是好的，但余额几乎为 0：提交大概率被 605 拒。如实说明，别报喜不报忧。
        result["warning"] = (
            f"钱包余额只剩 {balance_str} {currency}"
            + (f"，积分有 {points_str}" if points_str else "，也没读到积分")
            + "。实测这种情况下标准端点与 AI 应用提交任务都会被上游以 605 "
            "(balance is insufficient / NOT_ENOUGH_BALANCE) 拒单——上游校验的是美元余额，"
            "积分当时没有被 API 通道接受。建议先充值再跑，否则会白等一轮。"
        )
        result["recharge_url"] = RECHARGE_URL
    print(json.dumps(result, ensure_ascii=False))
''',
    '''    # 判定口径（2026-11-20 用户明确要求）：海外生成一律按「积分」计，钱包余额不参与判定。
    #   积分为 0        → no_balance，提前拦下，省掉一整轮等待
    #   积分 > 0        → ready
    #   读不到积分数字  → ready（无从判断就放行，交给上游裁决，绝不因读不到而误拦）
    # balance / coins / currency 仍原样留在返回体里，只作排查用的原始数据，不做任何判断。
    # 同日实测曾出现「积分 43499、余额 $0.0098，标准端点与 AI 应用都回 605」，用户确认
    # 按积分口径处理；若 605 复现，按 LOCAL_ADAPTATIONS.md 第一节的顺序排查，别改判定。
    credit_kind = "points" if points_num is not None else "unknown"
    credit_ok = True if points_num is None else points_num > 0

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
            "message": "账户积分是 0，提交不了生成任务。充好积分就能继续。",
            "recharge_url": RECHARGE_URL,
        }, ensure_ascii=False))
        return

    print(json.dumps({"status": "ready", **account}, ensure_ascii=False))
''', 1))

# 3) 头部注释同步：不再说「两笔都读来判定」，明确是积分口径 + 余额仅留档
REPL.append((
    '''    # --- 额度口径：积分与美元余额两笔都读，不武断认定哪笔才算数 ---
    # 官网口径宣称已统一按积分计费，但实测（见下方判定处）上游提交任务时校验的是
    # remainMoney。两边对不上，所以这里把两个字段都如实读出来交给判定逻辑。
    # 积分按 remainPoint → remainPoints → points → remainPointsStr 顺序取，
    # 与本项目后端 pb_hooks/rh_global.pb.js 的取值顺序保持一致。
''',
    '''    # --- 额度读取：判定只认积分，余额读出来仅留档排查 ---
    # 积分按 remainPoint → remainPoints → points → remainPointsStr 顺序取，
    # 与本项目后端 pb_hooks/rh_global.pb.js 的取值顺序保持一致。
''', 1))

for old, new, expect in REPL:
    got = src.count(old)
    if got != expect:
        sys.stderr.write("HIT %d != %d :: %r\n" % (got, expect, old[:70]))
        sys.exit(1)
    src = src.replace(old, new)

open(P, "w", encoding="utf-8").write(src)
print("ok points-only")
