# -*- coding: utf-8 -*-
"""站点配置落文件。

shell 环境变量在多次命令之间不保留，所以海外站账号必须把站点写进项目内配置文件，
否则每次调用都得手动带 RUNNINGHUB_SITE=ai，漏一次就打回国内站、报「Key 无效」。
优先级：RUNNINGHUB_API_HOST > RUNNINGHUB_SITE > .site 文件 / .api-key 的 site 字段 > 默认 cn
"""
import sys

P = "/workspace/app/tools/runninghub/scripts/runninghub.py"
src = open(P, encoding="utf-8").read()

OLD = '''def _resolve_api_host() -> str:
    explicit = os.environ.get("RUNNINGHUB_API_HOST", "").strip().rstrip("/")
    if explicit:
        return explicit if explicit.startswith("http") else "https://" + explicit
    site = os.environ.get("RUNNINGHUB_SITE", "cn").strip().lower()
    if site in ("ai", "global", "overseas", "intl", "international"):
        return "https://www.runninghub.ai"
    return "https://www.runninghub.cn"
'''

NEW = '''_SKILL_DIR = Path(__file__).resolve().parent.parent
SITE_FILE = _SKILL_DIR / ".site"
KEY_FILE = _SKILL_DIR / ".api-key"

# 认作「海外站」的写法
_OVERSEAS_SITES = ("ai", "global", "overseas", "intl", "international")


def _read_site_from_file() -> str:
    """从项目内配置文件读站点；shell 环境变量不跨命令保留，所以必须落文件。"""
    try:
        if SITE_FILE.exists():
            raw = SITE_FILE.read_text(encoding="utf-8").strip().lower()
            if raw:
                return raw.splitlines()[0].strip()
    except Exception:
        pass
    # .api-key 若是 JSON 形态，允许顺带带一个 site 字段，省一个文件
    try:
        if KEY_FILE.exists():
            raw = KEY_FILE.read_text(encoding="utf-8").strip()
            if raw.startswith("{"):
                site = json.loads(raw).get("site")
                if isinstance(site, str) and site.strip():
                    return site.strip().lower()
    except Exception:
        pass
    return ""


def resolve_site() -> str:
    """当前生效的站点标识：env 优先，其次项目内配置文件，都没有则空串（按国内站走）。"""
    return os.environ.get("RUNNINGHUB_SITE", "").strip().lower() or _read_site_from_file()


def _resolve_api_host() -> str:
    explicit = os.environ.get("RUNNINGHUB_API_HOST", "").strip().rstrip("/")
    if explicit:
        return explicit if explicit.startswith("http") else "https://" + explicit
    if resolve_site() in _OVERSEAS_SITES:
        return "https://www.runninghub.ai"
    return "https://www.runninghub.cn"
'''

# PROJECT_KEY_FILE 与新的 KEY_FILE 是同一个路径，复用避免两处各算一遍
OLD_KEYFILE = '''PROJECT_KEY_FILE = Path(__file__).resolve().parent.parent / ".api-key"'''
NEW_KEYFILE = '''PROJECT_KEY_FILE = KEY_FILE'''

for old, new, expect in [(OLD, NEW, 1), (OLD_KEYFILE, NEW_KEYFILE, 1)]:
    got = src.count(old)
    if got != expect:
        sys.stderr.write("HIT %d != %d :: %r\n" % (got, expect, old[:70]))
        sys.exit(1)
    src = src.replace(old, new)

open(P, "w", encoding="utf-8").write(src)
print("ok site-file")
