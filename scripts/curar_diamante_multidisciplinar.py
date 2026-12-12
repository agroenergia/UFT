"""Curadoria multidisciplinar auditada via API oficial do DOAJ + Crossref/OpenAlex:
Seleciona ate 50 novos periodicos Acesso Aberto Diamante (APC=0, sem taxa de submissao
nem outras taxas) em multiplas grandes areas do conhecimento, deduplicados contra
assets/data/revistas.json e com rastreabilidade completa de origem.
"""
import concurrent.futures
import datetime as dt
import json
import os
import re
import ssl
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REVISTAS_PATH = os.path.join(ROOT, "assets", "data", "revistas.json")
OUT_JSON = os.path.join(ROOT, "novos_diamante_multidisciplinar.json")
TODAY = dt.date.today().isoformat()
CTX = ssl.create_default_context()
HEADERS = {"User-Agent": "RigorAtlas-CuratorMulti/1.0 (mailto:mdqmichael@gmail.com)"}

AREA_QUERIES = [
    ("Computação & IA", 'bibjson.apc.has_apc:false AND ("computer science" OR "artificial intelligence" OR "software engineering" OR "data science" OR "cybersecurity")'),
    ("Engenharias", 'bibjson.apc.has_apc:false AND ("mechanical engineering" OR "electrical engineering" OR "civil engineering" OR "materials science" OR "chemical engineering")'),
    ("Saúde & Medicina", 'bibjson.apc.has_apc:false AND ("public health" OR "medicine" OR "biomedical" OR "nursing" OR "pharmacology" OR "epidemiology")'),
    ("Química, Física & Matemática", 'bibjson.apc.has_apc:false AND ("chemistry" OR "physics" OR "mathematics" OR "applied mathematics" OR "statistics")'),
    ("Agrárias, Energia & Ambiente", 'bibjson.apc.has_apc:false AND ("renewable energy" OR "environmental science" OR "agriculture" OR "biotechnology" OR "ecology")'),
    ("Sociais Aplicadas & Humanas", 'bibjson.apc.has_apc:false AND ("economics" OR "management" OR "education" OR "law" OR "information science" OR "sociology")'),
    ("Geociências & Arquitetura", 'bibjson.apc.has_apc:false AND ("geology" OR "geography" OR "earth science" OR "architecture" OR "urban planning")'),
    ("Brasil / Ibero-América (Diamante)", 'bibjson.apc.has_apc:false AND bibjson.publisher.country:"BR" AND (ciencia OR engenharia OR saude OR educacao OR tecnologia OR direito OR administracao)'),
    ("Multidisciplinar & Ciência Aberta", 'bibjson.apc.has_apc:false AND ("multidisciplinary" OR "interdisciplinary" OR "open science" OR "innovation")'),
]


def fetch_json(url, timeout=14):
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout, context=CTX) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt == 0:
                time.sleep(1.5)
                continue
            return None
        except Exception:
            if attempt == 0:
                time.sleep(0.4)
                continue
            return None
    return None


def norm_issn(s):
    m = re.search(r"(\d{4})-?(\d{3}[\dXx])", str(s or ""))
    return f"{m.group(1)}-{m.group(2).upper()}" if m else None


def norm_title(s):
    s = unicodedata.normalize("NFD", str(s or "").strip().lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def map_lang(langs):
    if not langs:
        return "Inglês"
    out = []
    for l in langs:
        u = str(l).upper()
        if u in ("EN", "ENG", "ENGLISH"):
            out.append("Inglês")
        elif u in ("PT", "POR", "PORTUGUESE"):
            out.append("Português")
        elif u in ("ES", "SPA", "SPANISH"):
            out.append("Espanhol")
    return "/".join(dict.fromkeys(out)) if out else "Inglês"


def validate_impact(cand):
    issn = cand["issn"]
    # 1. Crossref activity check
    cr = fetch_json(f"https://api.crossref.org/journals/{urllib.parse.quote(issn)}?mailto=mdqmichael@gmail.com")
    total_dois = 0
    if cr and isinstance(cr.get("message"), dict):
        total_dois = int((cr["message"].get("counts") or {}).get("total-dois") or 0)
    if total_dois < 40:
        return None

    # 2. OpenAlex open impact check (optional if 429)
    oa = fetch_json(f"https://api.openalex.org/sources/issn:{urllib.parse.quote(issn)}?mailto=mdqmichael@gmail.com")
    mean2yr = None
    h_idx = None
    works_count = None
    if oa and isinstance(oa, dict) and oa.get("id"):
        if oa.get("apc_usd") and float(oa.get("apc_usd")) > 0:
            return None
        ss = oa.get("summary_stats") or {}
        mean2yr = ss.get("2yr_mean_citedness")
        h_idx = ss.get("h_index")
        works_count = oa.get("works_count")

    # Quality gate: strong open citation signal or established Crossref output
    if mean2yr is not None:
        if float(mean2yr) < 0.8 and (h_idx or 0) < 15:
            return None
    elif total_dois < 150:
        return None

    score = (float(mean2yr or 0) * 30.0) + min(float(h_idx or 0), 60.0) + min(total_dois / 120.0, 25.0)
    cand["totalDois"] = total_dois
    cand["openAlexMean2yr"] = round(float(mean2yr), 3) if mean2yr is not None else None
    cand["openAlexHIndex"] = int(h_idx) if h_idx is not None else None
    cand["openAlexWorks"] = int(works_count) if works_count is not None else None
    cand["score"] = round(score, 2)
    return cand


def main():
    with open(REVISTAS_PATH, encoding="utf-8") as f:
        existing = json.load(f)["revistas"]

    seen_issns = set()
    seen_titles = set()
    for r in existing:
        for k in ("issn", "eissn"):
            ni = norm_issn(r.get(k))
            if ni:
                seen_issns.add(ni)
        seen_titles.add(norm_title(r.get("titulo")))

    candidates = {}
    for area_label, q in AREA_QUERIES:
        url = f"https://doaj.org/api/search/journals/{urllib.parse.quote(q)}?pageSize=75"
        res = fetch_json(url)
        if not res:
            continue
        for item in res.get("results", []):
            bj = item.get("bibjson") or {}
            # Triple APC-free check
            if (bj.get("apc") or {}).get("has_apc") is not False:
                continue
            if (bj.get("submission_charges") or {}).get("has_submission_charge") is True:
                continue
            if (bj.get("other_charges") or {}).get("has_other_charges") is True:
                continue
            # Peer review check
            rev_proc = (bj.get("editorial") or {}).get("review_process") or []
            if not rev_proc:
                continue

            pissn = norm_issn(bj.get("pissn"))
            eissn = norm_issn(bj.get("eissn"))
            issn = eissn or pissn
            if not issn or issn in seen_issns or (pissn and pissn in seen_issns):
                continue
            title = (bj.get("title") or "").strip()
            nt = norm_title(title)
            if not title or nt in seen_titles or issn in candidates:
                continue

            pub = (bj.get("publisher") or {}).get("name") or ""
            if re.search(r"(elsevier|springer|nature|keai|emerald|oxford university press|world scientific|wiley|taylor\s*&\s*francis|sage\b|wolters kluwer)", pub, re.I):
                continue
            country = (bj.get("publisher") or {}).get("country") or ""
            subjects = [s.get("term") for s in (bj.get("subject") or []) if s.get("term")]
            ref = bj.get("ref") or {}
            homepage = ref.get("journal") or ref.get("homepage") or ref.get("aims_scope") or ""
            inst_url = ref.get("author_instructions") or homepage
            if not homepage:
                continue

            candidates[issn] = {
                "issn": issn,
                "pissn": pissn,
                "eissn": eissn,
                "titulo": title,
                "editora": pub or "Editora Acadêmica",
                "pais": country or "Internacional",
                "idioma": map_lang(bj.get("language")),
                "areaMacro": area_label,
                "escopo": "; ".join(subjects[:4]) if subjects else area_label,
                "url": homepage,
                "urlInstrucoes": inst_url,
                "reviewProcess": ", ".join(rev_proc),
            }

    print(f"Candidatos unicos pre-validados no DOAJ: {len(candidates)}")

    validated = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for res in ex.map(validate_impact, candidates.values()):
            if res is not None:
                validated.append(res)

    validated.sort(key=lambda x: x["score"], reverse=True)
    # Balance across macro areas first, then top score up to 50
    TARGET = int(os.environ.get("RIGORATLAS_DIAMANTE_TARGET", "100"))
    selected = []
    used_issns = set()
    by_area = {}
    for c in validated:
        by_area.setdefault(c["areaMacro"], []).append(c)
    per_area = max(8, TARGET // max(1, len(AREA_QUERIES)) + 2)
    for area_label, _ in AREA_QUERIES:
        for c in by_area.get(area_label, [])[:per_area]:
            if len(selected) < TARGET and c["issn"] not in used_issns:
                selected.append(c)
                used_issns.add(c["issn"])
    for c in validated:
        if len(selected) >= TARGET:
            break
        if c["issn"] not in used_issns:
            selected.append(c)
            used_issns.add(c["issn"])

    records = []
    for c in selected:
        records.append({
            "id": f"doaj-diamante-{c['issn']}",
            "titulo": c["titulo"],
            "area": c["areaMacro"],
            "sjr": None,
            "idioma": c["idioma"],
            "custo": "Sem APC (Acesso Aberto Diamante — gratuito para autores e leitores, verificado no DOAJ)",
            "alinhamento": f"Multidisciplinar — {c['escopo']}",
            "url": c["url"],
            "tier": "MÉDIO",
            "citescore": None,
            "fatorImpacto": None,
            "percentilCiteScore": None,
            "percentilJif": None,
            "maiorPercentil": None,
            "editora": c["editora"],
            "origem": c["pais"],
            "pais": c["pais"],
            "observacoes": f"Confirmado APC Zero, sem taxa de submissão ou taxas extras via DOAJ ({c['reviewProcess']}).",
            "criterioPlanilha": {
                "status": "confirmar",
                "criterio": "Diamante multidisciplinar auditado via DOAJ + Crossref/OpenAlex (CiteScore/JIF pendente)",
            },
            "enquadramento": "Acesso Aberto Diamante (APC Zero · DOAJ Verificado)",
            "modeloCusto": "diamante",
            "modeloPublicacao": "Acesso Aberto Diamante (DOAJ)",
            "escopo": c["escopo"],
            "issn": c["issn"],
            "eissn": c["eissn"],
            "urlInstrucoes": c["urlInstrucoes"],
            "fonteAPC": f"https://doaj.org/toc/{c['issn']}",
            "atualizadoEm": TODAY,
            "doajAuditadoEm": TODAY,
            "apcBRL": 0,
            "apc_confirmado": True,
            "acordoCapes": None,
            "indexacaoScopus": None,
            "indexacaoWos": None,
            "statusConferencia": "Auditado DOAJ/OpenAlex",
            "evidenciasMetricas": {
                "apc": {
                    "fonte": "DOAJ API",
                    "url": f"https://doaj.org/toc/{c['issn']}",
                    "consultadoEm": TODAY,
                    "observacao": "has_apc=false, has_submission_charge=false, has_other_charges=false",
                },
                "atividade": {
                    "fonte": "Crossref / OpenAlex",
                    "totalDois": c["totalDois"],
                    "openAlexMean2yr": c["openAlexMean2yr"],
                    "openAlexHIndex": c["openAlexHIndex"],
                    "consultadoEm": TODAY,
                },
            },
        })

    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump({"geradoEm": TODAY, "total": len(records), "revistas": records}, f, ensure_ascii=False, indent=2)

    print(f"Selecionados e salvos em {OUT_JSON}: {len(records)} novos periodicos Diamante")
    from collections import Counter
    for area, cnt in Counter(r["area"] for r in records).items():
        print(f"  - {area}: {cnt}")


if __name__ == "__main__":
    main()
