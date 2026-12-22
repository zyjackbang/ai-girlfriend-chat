# -*- coding: utf-8 -*-
"""纠正两处：与实测矛盾的注释，以及「积分为 0 就拦」的反向误拦。

实测既然证明上游提交时校验 remainMoney，那么「积分 0 但余额充足」的账号就不该被硬拦——
那正是上一版逻辑会犯的错（跟它想修的 bug 方向相反）。

改成稳健口径：两笔都为 0 才判 no_balance；任一笔有钱就 ready，同时按余额高低标 submit_risk，
把「上游到底认哪笔钱」这个尚未有定论的问题如实交给用户，而不是替他拍板。
"""
import sys

P = "/workspace/app/tools/runninghub/scripts/runninghub.py"
src = open(P, encoding="utf-8").read()

REPL = []

# 1) 头部注释：原文断言「已统一按积分计费」，与实测冲突
REPL.append((
    '''    # --- 额度口径：RunningHub 已统一按「积分」计费 ---
    # remainMoney / remainCoins 是旧账单遗留字段：账单切积分后 remainMoney 常年为 0，
    # 只按它判会把「账号里明明有积分」误判成 no_balance（本技能历史上就这么报错过）。
    # 所以积分优先；仅当积分字段完全读不到时才回退看钱包余额，兼容尚未切换的老账号。
''',
    '''    # --- 额度口径：积分与美元余额两笔都读，不武断认定哪笔才算数 ---
    # 官网口径宣称已统一按积分计费，但实测（见下方判定处）上游提交任务时校验的是
    # remainMoney。两边对不上，所以这里把两个字段都如实读出来交给判定逻辑。
    # 积分按 remainPoint → remainPoints → points → remainPointsStr 顺序取，
    # 与本项目后端 pb_hooks/rh_global.pb.js 的取值顺序保持一致。
''', 1))

# 2) 判定：credit_ok 从「积分优先」改成「两笔都为 0 才拦」
REPL.append((
    '''    # 双口径如实呈现，不替用户猜哪笔钱才算数。
    # 实测（2026-11-20，海外站）：积分 43499.02、美元余额 $0.0098 时，标准端点与 AI 应用
    # 两条通道提交都回 605 balance insufficient —— 上游校验的是 remainMoney。
    # 所以积分充足但余额极低时，必须把提交风险标出来，否则 --check 报 ready 等于骗人。
    if points_num is not None:
        credit_ok = points_num > 0
        credit_kind = "points"
    else:
        credit_ok = balance_num > 0
        credit_kind = "balance"
''',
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
''', 1))

# 3) no_balance 文案：只在两笔都为 0 时才走到这里
REPL.append((
    '''            "message": (
                "账户积分为 0，提交不了生成任务。"
                if credit_kind == "points"
                else "没读到积分、钱包余额也是 0，提交不了生成任务。"
            ),''',
    '''            "message": (
                f"账户积分与钱包余额都是 0（积分 {points_str or '未读到'}、"
                f"余额 {balance_str} {currency}），提交不了生成任务。"
            ),''', 1))

# 4) warning 文案：不再假定「积分一定有值」
REPL.append((
    '''        # 积分够但余额几乎为 0：Key 是好的，可提交大概率被 605 拒。如实说明，别报喜不报忧。
        result["warning"] = (
            f"积分有 {points_str}，但钱包余额只剩 {balance_str} {currency}。"
            "实测这种情况下标准端点与 AI 应用提交任务都会被上游以 605 "
            "(balance is insufficient / NOT_ENOUGH_BALANCE) 拒单——上游校验的是美元余额，"
            "积分目前没有被 API 通道接受。要先充值才能真的跑起来。"
        )''',
    '''        # Key 是好的，但余额几乎为 0：提交大概率被 605 拒。如实说明，别报喜不报忧。
        result["warning"] = (
            f"钱包余额只剩 {balance_str} {currency}"
            + (f"，积分有 {points_str}" if points_str else "，也没读到积分")
            + "。实测这种情况下标准端点与 AI 应用提交任务都会被上游以 605 "
            "(balance is insufficient / NOT_ENOUGH_BALANCE) 拒单——上游校验的是美元余额，"
            "积分当时没有被 API 通道接受。建议先充值再跑，否则会白等一轮。"
        )''', 1))

for old, new, expect in REPL:
    got = src.count(old)
    if got != expect:
        sys.stderr.write("HIT %d != %d :: %r\n" % (got, expect, old[:70]))
        sys.exit(1)
    src = src.replace(old, new)

open(P, "w", encoding="utf-8").write(src)
print("ok no-false-block")
