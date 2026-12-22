# -*- coding: utf-8 -*-
"""把脚本内硬编码的默认输出目录改到项目内，并确保目录存在（上游那个目录这里没有）。"""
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


patch("/scripts/runninghub.py", [
    (
        'ACCOUNT_STATUS_URL = "https://www.runninghub.cn/uc/openapi/accountStatus"',
        'ACCOUNT_STATUS_URL = "https://www.runninghub.cn/uc/openapi/accountStatus"\n'
        '# 用户没给 -o 时的默认落盘目录（上游是 /tmp/openclaw/rh-output，本项目不存在）\n'
        'DEFAULT_OUTPUT_DIR = str(Path(__file__).resolve().parent.parent / "output")',
        1,
    ),
    (
        '        output_path = f"/tmp/openclaw/rh-output/result.{ext}"\n',
        '        output_path = f"{DEFAULT_OUTPUT_DIR}/result.{ext}"\n'
        '    Path(output_path).parent.mkdir(parents=True, exist_ok=True)\n',
        1,
    ),
])

patch("/scripts/runninghub_app.py", [
    (
        'API_HOST = "https://www.runninghub.cn"',
        'API_HOST = "https://www.runninghub.cn"\n'
        '# 默认落盘目录（上游是 /tmp/openclaw/rh-output，本项目不存在）\n'
        'DEFAULT_OUTPUT_DIR = str(Path(__file__).resolve().parent.parent / "output")',
        1,
    ),
    (
        '    cover_dir = Path("/tmp/openclaw/rh-output/app_covers")',
        '    cover_dir = Path(DEFAULT_OUTPUT_DIR) / "app_covers"',
        1,
    ),
    (
        '            out_path = f"/tmp/openclaw/rh-output/app_result_{i+1}.{ext}"\n',
        '            out_path = f"{DEFAULT_OUTPUT_DIR}/app_result_{i+1}.{ext}"\n'
        '        Path(out_path).parent.mkdir(parents=True, exist_ok=True)\n',
        1,
    ),
])
