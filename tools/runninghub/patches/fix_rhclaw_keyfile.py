# -*- coding: utf-8 -*-
"""适配本项目的 Key 存储与输出路径。

上游默认把 Key 写进 ~/.openclaw/openclaw.json（OpenClaw 专属），本项目没有这个宿主。
这里补一个项目内的明文 Key 文件作为首选来源，并保留上游两条旧来源作兜底。
"""
import sys

P = "/workspace/app/tools/runninghub/scripts/runninghub.py"
src = open(P, encoding="utf-8").read()

OLD = '''def read_key_from_openclaw_config() -> str | None:'''

NEW = '''# 本项目内的 Key 文件（纯文本一行）。放在 tools/ 下而不是 src/，不会被前端打包，
# 也不会出现在构建产物里；已在 tools/runninghub/.gitignore 中忽略，禁止提交。
PROJECT_KEY_FILE = Path(__file__).resolve().parent.parent / ".api-key"


def read_key_from_project_file() -> str | None:
    """首选来源：项目内 tools/runninghub/.api-key（纯文本，允许整行就是一把 Key）。"""
    for path in (PROJECT_KEY_FILE, Path.home() / ".runninghub" / "api_key"):
        try:
            if not path.exists():
                continue
            raw = path.read_text(encoding="utf-8").strip()
        except Exception:
            continue
        if not raw:
            continue
        # 兼容 JSON 形态 {"apiKey": "..."}，便于和别的工具共用一份配置
        if raw.startswith("{"):
            try:
                val = json.loads(raw).get("apiKey") or json.loads(raw).get("api_key")
            except Exception:
                val = None
            if isinstance(val, str) and val.strip():
                return val.strip()
            continue
        return raw.splitlines()[0].strip()
    return None


def read_key_from_openclaw_config() -> str | None:'''

OLD_RESOLVE = '''    env_key = os.environ.get("RUNNINGHUB_API_KEY", "").strip()
    if env_key:
        return env_key

    return read_key_from_openclaw_config()'''

NEW_RESOLVE = '''    env_key = os.environ.get("RUNNINGHUB_API_KEY", "").strip()
    if env_key:
        return env_key

    # 本项目：先看项目内 Key 文件，再回退到上游的 OpenClaw 配置
    return read_key_from_project_file() or read_key_from_openclaw_config()'''

OLD_SOURCE = '''    cfg_key = read_key_from_openclaw_config()
    if cfg_key:
        return "config"
    return "none"'''

NEW_SOURCE = '''    file_key = read_key_from_project_file()
    if file_key:
        return "file"
    cfg_key = read_key_from_openclaw_config()
    if cfg_key:
        return "config"
    return "none"'''

for old, new, expect in [
    (OLD, NEW, 1),
    (OLD_RESOLVE, NEW_RESOLVE, 1),
    (OLD_SOURCE, NEW_SOURCE, 1),
]:
    got = src.count(old)
    if got != expect:
        sys.stderr.write("HIT %d != %d :: %r\n" % (got, expect, old[:70]))
        sys.exit(1)
    src = src.replace(old, new)

open(P, "w", encoding="utf-8").write(src)
print("ok key-resolution")
