"""Occasional step - reference pages of each genus -> ../src/data/generated/references.json.

Run by hand (`uv run --project pipeline python pipeline/references.py`) when a genus is added. The number of the
genus in the Paleobiology Database, and its Wikipedia page, French if there is one, otherwise English.
"""
import json
import pathlib
import re

from pictures import DATA, api, fetch

TAXA = DATA.parent / "taxa.ts"


def main():
    genera = list(dict.fromkeys(re.findall(r"genus: '(\w+)'", TAXA.read_text(encoding="utf-8"))))
    pages = {}
    for lang in ("fr", "en"):
        left = [g for g in genera if g not in pages]
        for i in range(0, len(left), 40):
            q = api(f"{lang}.wikipedia.org", action="query", titles="|".join(left[i:i + 40]), redirects=1,
                    prop="pageprops", ppprop="disambiguation")["query"]
            to = {r["from"]: r["to"] for r in q.get("redirects", [])}
            there = {p["title"] for p in q["pages"] if not p.get("missing") and "pageprops" not in p}
            for g in left[i:i + 40]:
                # Pages that only list homonyms are left out above: Walchia is a conifer and a mite.
                # Some genera redirect to their only species, which is fine, others to their family, which is not.
                page = to.get(g, g)
                if page in there and page.split(" ")[0] == g:
                    pages[g] = {"lang": lang, "page": page}
    rows = {}
    for g in genera:
        found = json.loads(fetch(f"https://paleobiodb.org/data1.2/taxa/single.json?name={g}", {}))["records"][0]
        assert found["nam"] == g, (g, found["nam"])
        # "vid" is the entry of the name itself, when the database files it under another taxon.
        rows[g] = {"pbdb": int(re.sub(r"\D", "", found.get("vid", found["oid"]))), "wiki": pages.get(g)}
        print(g, rows[g])
    (DATA / "references.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
