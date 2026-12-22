# -*- coding: utf-8 -*-
"""--check 额度判定的回归测试（积分口径定稿版）。

判定口径（2026-11-20 用户明确要求）：海外生成一律按「积分」计，钱包余额不参与判定。
  积分为 0       → no_balance（提前拦下，省掉一整轮等待）
  积分 > 0       → ready
  读不到积分数字 → ready（无从判断就放行，交给上游裁决，绝不因读不到而误拦）
balance / coins / currency 仍留在返回体里，只作排查用的原始数据。

全部用 mock 响应，不联网、不花钱、不涉及真实凭证。
"""
import io
import json
import subprocess
import sys
from contextlib import redirect_stdout

sys.path.insert(0, "/workspace/app/tools/runninghub/scripts")
import runninghub as rh  # noqa: E402

FAKE_KEY = "test-fake-key-0000"


def run_check(data):
    """把 accountStatus 的 data 段喂给 cmd_check，拿回它打印的 JSON。"""
    payload = json.dumps({"code": 0, "msg": "success", "data": data})

    def fake_curl(url, payload_, headers, timeout=60):
        return subprocess.CompletedProcess(args=[], returncode=0, stdout=payload, stderr="")

    orig = rh.curl_post_json
    rh.curl_post_json = fake_curl
    buf = io.StringIO()
    try:
        with redirect_stdout(buf):
            rh.cmd_check(FAKE_KEY)
    finally:
        rh.curl_post_json = orig
    return json.loads(buf.getvalue())


# (说明, data, status, credit_kind, points_value)
CASES = [
    (
        "真实账号形态：积分 43499 + 余额 $0.0098 → 按积分判，ready",
        {"remainMoney": "0.0098", "remainCoins": "0", "remainPoint": "43499.02",
         "currency": "USD", "apiType": "SHARED"},
        "ready", "points", 43499.02,
    ),
    (
        "钱包 $0 但有积分 → ready（余额不参与判定）",
        {"remainMoney": "0", "remainCoins": "0", "remainPoint": "3298", "apiType": "SHARED"},
        "ready", "points", 3298.0,
    ),
    (
        "积分为 0 → no_balance（钱包有余额也拦，因为海外生成扣的是积分）",
        {"remainMoney": "5.5", "remainCoins": "0", "remainPoint": "0", "apiType": "NORMAL"},
        "no_balance", "points", 0.0,
    ),
    (
        "积分与钱包都为 0 → no_balance",
        {"remainMoney": "0", "remainCoins": "0", "remainPoint": "0", "apiType": "SHARED"},
        "no_balance", "points", 0.0,
    ),
    (
        "积分字段用复数别名 remainPoints → 照样读得到",
        {"remainMoney": "0", "remainPoints": "100.5", "apiType": "SHARED"},
        "ready", "points", 100.5,
    ),
    (
        "积分字段用 points 别名 → 照样读得到",
        {"remainMoney": "0", "points": "77", "apiType": "SHARED"},
        "ready", "points", 77.0,
    ),
    (
        "账号完全没有积分字段（老账单形态）→ 放行，不猜",
        {"remainMoney": "12.30", "remainCoins": "0", "apiType": "SHARED"},
        "ready", "unknown", None,
    ),
    (
        "没有积分字段、钱包也是 0 → 仍然放行交给上游（不误拦）",
        {"remainMoney": "0", "remainCoins": "0", "apiType": "SHARED"},
        "ready", "unknown", None,
    ),
    (
        "积分是非数字脏值 → 放行，不猜",
        {"remainMoney": "0", "remainPoint": "N/A", "apiType": "SHARED"},
        "ready", "unknown", None,
    ),
]

fails = 0
for desc, data, w_status, w_kind, w_points in CASES:
    got = run_check(data)
    checks = {
        "status": (got.get("status"), w_status),
        "credit_kind": (got.get("credit_kind"), w_kind),
        "points_value": (got.get("points_value"), w_points),
    }
    bad = {k: v for k, v in checks.items() if v[0] != v[1]}
    # 余额只作原始数据留档，不该再出现风险预警字段
    for stale in ("submit_risk", "warning"):
        if stale in got:
            bad[stale] = ("不应出现", got.get(stale))
    ok = not bad
    print(("PASS  " if ok else "FAIL  ") + desc)
    print("        -> status=%s credit_kind=%s points_value=%r balance=%s"
          % (got.get("status"), got.get("credit_kind"), got.get("points_value"),
             got.get("balance")))
    for k, (g, w) in bad.items():
        print("        ✗ %s 期望 %r 实得 %r" % (k, w, g))
    if not ok:
        fails += 1

src = open("/workspace/app/tools/runninghub/scripts/runninghub.py", encoding="utf-8").read()

# 额度不足的报错归一化：上游文案可能说「积分」也可能说「余额」，都要识别成同一类
kw_ok = src.count('["balance", "insufficient", "余额", "credit", "积分", "点数", "point"]') == 2
print(("PASS  " if kw_ok else "FAIL  ") + "额度不足关键词覆盖「积分/点数/point」（2 处）")
if not kw_ok:
    fails += 1

# 605 文案要带排查提示，且不能自相矛盾（不断言是哪笔钱的问题）
hint_ok = src.count('"hint": INSUFFICIENT_HINT,') == 2 and "INSUFFICIENT_HINT = (" in src
print(("PASS  " if hint_ok else "FAIL  ") + "605 报错带统一排查提示（2 处）")
if not hint_ok:
    fails += 1

# 站点必须仍是海外站（.site 文件），否则 Key 会被打到国内站报 invalid_key
site_ok = rh.resolve_site() == "ai" and rh.API_HOST == "https://www.runninghub.ai"
print(("PASS  " if site_ok else "FAIL  ") + "站点固化为海外站 ai -> %s" % rh.API_HOST)
if not site_ok:
    fails += 1

print("\n%s" % ("全部通过" if fails == 0 else "%d 项失败" % fails))
sys.exit(1 if fails else 0)
