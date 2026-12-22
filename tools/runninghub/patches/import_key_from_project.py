#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把项目里已配的海外版 Key 搬到 RHClaw 技能的本地配置文件。

安全约束：全程不打印 Key 明文，只输出脱敏摘要（前 4 位 + 长度）。
来源：PocketBase user_settings.prefs.rhGlobal{Ent,Csm}Key（本机 127.0.0.1:7000）
去向：tools/runninghub/.api-key（权限 600，已 gitignore）

用法：
  python3 import_key_from_project.py            # auto：优先企业级，没有才用消费级
  python3 import_key_from_project.py --kind csm # 只取消费级 Key（本项目当前口径）
  python3 import_key_from_project.py --kind ent # 只取企业级 Key
"""
import argparse
import json
import os
import stat
import sys
import urllib.request

PB = "http://127.0.0.1:7000/api/user_settings?perPage=200&sort=-updated"
DEST = "/workspace/app/tools/runninghub/.api-key"


def mask(k):
    # 与上游 --check 的 key_prefix 保持一致：只露前 4 位，不露尾号
    return (k[:4] + "****") if len(k) > 4 else "****"


try:
    with urllib.request.urlopen(PB, timeout=15) as r:
        data = json.loads(r.read().decode("utf-8"))
except Exception as e:
    print(json.dumps({"ok": False, "error": "read_failed", "detail": str(e)[:200]},
                     ensure_ascii=False))
    sys.exit(1)

items = data.get("items", [])
found = []
for it in items:
    prefs = it.get("prefs") or {}
    if isinstance(prefs, str):
        try:
            prefs = json.loads(prefs)
        except Exception:
            prefs = {}
    ent = (prefs.get("rhGlobalEntKey") or "").strip()
    csm = (prefs.get("rhGlobalCsmKey") or "").strip()
    if ent or csm:
        found.append({
            "id": it.get("id"),
            "rh_user_id": it.get("rh_user_id"),
            "updated": it.get("updated"),
            "ent": ent,
            "csm": csm,
        })

summary = {
    "ok": True,
    "records_total": len(items),
    "records_with_key": len(found),
    "candidates": [
        {
            "rh_user_id": (f["rh_user_id"] or "")[:6] + "****",
            "updated": f["updated"],
            "ent_key": mask(f["ent"]) if f["ent"] else None,
            "csm_key": mask(f["csm"]) if f["csm"] else None,
        }
        for f in found
    ],
}

if not found:
    summary["ok"] = False
    summary["error"] = "no_key_found"
    summary["hint"] = "项目里没有已保存的海外版 Key，需要用户重新提供"
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    sys.exit(1)

# 列表已按 -updated 排序，取最近更新且带目标类型 Key 的那条
ap = argparse.ArgumentParser()
ap.add_argument("--kind", choices=("auto", "ent", "csm"), default="auto",
                help="auto=优先企业级；ent=只要企业级；csm=只要消费级")
args = ap.parse_args()

if args.kind == "auto":
    pick = next((f for f in found if f["ent"]), None)
    kind = "ent"
    if not pick:
        pick = found[0]
        kind = "csm"
else:
    kind = args.kind
    pick = next((f for f in found if f[kind]), None)
    if not pick:
        summary["ok"] = False
        summary["error"] = "kind_not_found"
        summary["hint"] = ("项目里没有已保存的%s Key，需要用户先在设置里填这一项"
                           % ("企业级" if kind == "ent" else "消费级"))
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        sys.exit(1)
key = pick[kind]

os.makedirs(os.path.dirname(DEST), exist_ok=True)
with open(DEST, "w", encoding="utf-8") as f:
    f.write(key + "\n")
os.chmod(DEST, stat.S_IRUSR | stat.S_IWUSR)  # 600

summary["written"] = {
    "dest": DEST,
    "key_kind": kind,
    "key_masked": mask(key),
    "key_length": len(key),
    "mode": oct(os.stat(DEST).st_mode)[-3:],
    "from_record": (pick["rh_user_id"] or "")[:6] + "****",
}
print(json.dumps(summary, ensure_ascii=False, indent=2))
