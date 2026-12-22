# -*- coding: utf-8 -*-
"""605 报错措辞改成积分口径，且不自相矛盾。

判定按积分（用户口径）。2026-11-21 实测已定位 605 根因：不是账号积分不够，而是
「企业级共享 Key 那条通道自身没额度」——换消费级会员 Key 走 AI 应用立刻成功并扣积分。
所以报错文案如实说清这一点并给出下一步动作，避免用户重复提交白烧一轮。
"""
import sys

P = "/workspace/app/tools/runninghub/scripts/runninghub.py"
src = open(P, encoding="utf-8").read()

REPL = [
    # 统一提示常量
    (
        'RECHARGE_URL = API_HOST + "/vip-rights/4"',
        'RECHARGE_URL = API_HOST + "/vip-rights/4"\n\n'
        '# 上游 605 的统一排查提示。2026-11-21 实测定位：605 多半是「这条通道自身没额度」，\n'
        '# 不是账号积分不够——企业级共享 Key 与消费级会员 Key 各有独立额度池。\n'
        'INSUFFICIENT_HINT = (\n'
        '    "海外生成按积分计费。605 多半不是账号积分不够，而是这条通道自身没额度——"\n'
        '    "企业级共享 Key 与消费级会员 Key 各有独立额度池（2026-11-21 实测：企业级 Key 两条通道都 605，"\n'
        '    "换消费级 Key 走 AI 应用立刻成功、扣的正是积分）。"\n'
        '    "排查顺序：① 先确认用的是哪把 Key ② 官网账单页积分与 --check 的 points_value 是否对得上 "\n'
        '    "③ 换个端点或换个 AI 应用再试。注意标准模型端点只认企业级 Key，消费级会报 1014。"\n'
        '    "不要原样重复提交同一任务。"\n'
        ')',
        1,
    ),
    # 提交阶段
    (
        '''            error_result = {
                "error": "INSUFFICIENT_BALANCE",
                "message": f"Insufficient balance: {msg}",
                "recharge_url": RECHARGE_URL,
            }''',
        '''            error_result = {
                "error": "INSUFFICIENT_BALANCE",
                "message": f"提交被拒（上游 605 额度不足）：{msg}",
                "hint": INSUFFICIENT_HINT,
                "recharge_url": RECHARGE_URL,
            }''',
        1,
    ),
    # 任务失败阶段
    (
        '''                print(json.dumps({
                    "error": "INSUFFICIENT_BALANCE",
                    "message": f"Task failed: {error_msg}",
                    "recharge_url": RECHARGE_URL,
                }, ensure_ascii=False), file=sys.stderr)''',
        '''                print(json.dumps({
                    "error": "INSUFFICIENT_BALANCE",
                    "message": f"任务失败，上游报额度不足（605）：{error_msg}",
                    "hint": INSUFFICIENT_HINT,
                    "recharge_url": RECHARGE_URL,
                }, ensure_ascii=False), file=sys.stderr)''',
        1,
    ),
]

for old, new, expect in REPL:
    got = src.count(old)
    if got != expect:
        sys.stderr.write("HIT %d != %d :: %r\n" % (got, expect, old[:70]))
        sys.exit(1)
    src = src.replace(old, new)

open(P, "w", encoding="utf-8").write(src)
print("ok 605-wording")
