"""Auditoria em lote de 100% do catálogo RigorAtlas via API oficial do DOAJ.
Elimina falsos positivos de Acesso Aberto Diamante (Frontiers, MDPI, PLOS, Elsevier, Springer, Wiley, etc.),
registra valores reais de APC + elegibilidade CAPES PADICT e marca registros sem confirmação como 'Custos a confirmar'.
"""
import concurrent.futures
import datetime as dt
import json
import os
import re
import shutil
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
REVISTAS_PATH = os.path.join(ROOT, "assets", "data", "revistas.json")
REPORT_PATH = os.path.join(ROOT, "relatorio_auditoria_apc.md")
CTX = ssl.create_default_context()
HEADERS = {"User-Agent": "RigorAtlas-APCAuditor/1.0 (mailto:mdqmichael@gmail.com)"}

CAPES_PADICT_RE = re.compile(
    r"(springer|elsevier|wiley|ieee|acm\b|association for computing machinery|"
    r"american chemical society|\bacs\b|royal society)",
    re.I,
)


def extract_issns(raw):
    found = []
    for m in re.findall(r"(\d{4})-?(\d{3}[\dXx])", str(raw or "")):
        norm = f"{m[0]}-{m[1].upper()}"
        if norm not in found:
            found.append(norm)
    return found


def fetch_doaj_by_issn(issn):
    url = f"https://doaj.org/api/search/journals/issn:{urllib.parse.quote(issn)}"
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=12, context=CTX) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                results = data.get("results") or []
                return results[0].get("bibjson") if results else None
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < 2:
                time.sleep(0.5)
                continue
            return None
    return None


def was_marked_diamante(r):
    m = str(r.get("modeloCusto") or "").lower()
    c = str(r.get("custo") or "").lower()
    return (
        r.get("apcBRL") == 0
        or m in ("diamante", "sem_apc", "gratuito")
        or "diamante" in m
        or "sem apc" in c
        or "gratuit" in m
    )


def format_apc_from_doaj(bib):
    apc = bib.get("apc") or {}
    prices = apc.get("max") or []
    if prices and isinstance(prices, list):
        p = prices[0]
        val = p.get("price")
        cur = p.get("currency") or "USD"
        if val is not None:
            return f"{val} {cur}", val, cur
    return "Valor informado no portal da revista", None, None


def is_capes_padict_publisher(publisher, title):
    return bool(CAPES_PADICT_RE.search(f"{publisher or ''} {title or ''}"))


def audit_one(idx, r):
    issns = extract_issns(r.get("issn"))
    bib = None
    matched_issn = None
    for issn in issns:
        bib = fetch_doaj_by_issn(issn)
        if bib:
            matched_issn = issn
            break
    return idx, issns, matched_issn, bib


def main():
    with open(REVISTAS_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)
    revistas = catalog.get("revistas", [])
    total = len(revistas)
    print(f"Iniciando auditoria APC via DOAJ para {total} periódicos...")

    ts = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_path = f"{REVISTAS_PATH}.bak_apc_audit_{ts}"
    shutil.copy2(REVISTAS_PATH, backup_path)
    print(f"Backup criado: {backup_path}")

    results = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        futs = [pool.submit(audit_one, idx, r) for idx, r in enumerate(revistas)]
        for fut in concurrent.futures.as_completed(futs):
            idx, issns, matched_issn, bib = fut.result()
            results[idx] = (issns, matched_issn, bib)

    reclassified_gold = []
    confirmed_diamond = []
    marked_to_confirm = []
    kept_paid_non_doaj = []

    today_iso = dt.date.today().isoformat()

    for idx, r in enumerate(revistas):
        issns, matched_issn, bib = results[idx]
        prev_diam = was_marked_diamante(r)
        pub = (bib or {}).get("publisher", {}).get("name") or r.get("editora") or ""
        title = r.get("titulo") or (bib or {}).get("title") or ""
        capes_padict = is_capes_padict_publisher(pub, title)

        if bib:
            apc = bib.get("apc") or {}
            sub = bib.get("submission_charge")
            other = bib.get("other_charges")
            has_apc = apc.get("has_apc") is True
            has_sub = isinstance(sub, dict) and sub.get("has_submission_charge") is True
            has_other = isinstance(other, dict) and other.get("has_other_charges") is True

            if has_apc or has_sub or has_other:
                apc_str, apc_val, apc_cur = format_apc_from_doaj(bib)
                r["modeloCusto"] = "com_apc"
                r["modeloPublicacao"] = "Acesso Aberto (Com APC)"
                r["apc_confirmado"] = False
                r["apcOriginal"] = apc_str
                if apc_cur == "BRL" and isinstance(apc_val, (int, float)):
                    r["apcBRL"] = apc_val
                else:
                    r["apcBRL"] = None

                padict_note = " · Elegível Acordo CAPES PADICT (conferir cobertura)" if capes_padict else ""
                if capes_padict and not r.get("acordoCapes"):
                    r["acordoCapes"] = True
                r["custo"] = f"Acesso Aberto (Com APC): {apc_str} (verificado no DOAJ){padict_note}"
                r["atualizadoEm"] = today_iso
                r["doajAuditadoEm"] = today_iso
                if prev_diam:
                    reclassified_gold.append({
                        "titulo": title,
                        "issn": matched_issn or r.get("issn") or "—",
                        "editora": pub or "—",
                        "apc": apc_str,
                        "padict": "Sim" if capes_padict else "Não",
                    })
                else:
                    reclassified_gold.append({
                        "titulo": title,
                        "issn": matched_issn or r.get("issn") or "—",
                        "editora": pub or "—",
                        "apc": apc_str,
                        "padict": "Sim" if capes_padict else "Não",
                        "jaEraPago": True,
                    })
                continue

            if apc.get("has_apc") is False and not has_sub and not has_other:
                r["modeloCusto"] = "diamante"
                r["modeloPublicacao"] = "Acesso Aberto Diamante (DOAJ)"
                r["apcBRL"] = 0
                r["apc_confirmado"] = True
                r["custo"] = "Sem APC (Acesso Aberto Diamante — gratuito para autores e leitores, verificado no DOAJ)"
                r["atualizadoEm"] = today_iso
                r["doajAuditadoEm"] = today_iso
                confirmed_diamond.append({
                    "titulo": title,
                    "issn": matched_issn or r.get("issn") or "—",
                    "editora": pub or "—",
                })
                continue

        # Não encontrado no DOAJ (ou sem confirmação explícita)
        custo_txt = str(r.get("custo") or "")
        explicit_paid = (
            str(r.get("modeloCusto") or "").lower() in ("apc", "com_apc")
            or (isinstance(r.get("apcBRL"), (int, float)) and r.get("apcBRL") > 0)
            or bool(re.search(r"\b(USD|EUR|CHF|GBP|BRL|R\$)\s*\d|\d[\d.,]*\s*(USD|EUR|CHF|GBP)", custo_txt, re.I))
        )
        if explicit_paid:
            r["modeloCusto"] = "com_apc"
            r["apc_confirmado"] = False
            if capes_padict and not r.get("acordoCapes"):
                r["acordoCapes"] = True
            kept_paid_non_doaj.append(title)
        else:
            r["modeloCusto"] = "a_confirmar"
            r["apcBRL"] = None
            r["apc_confirmado"] = False
            if not custo_txt or prev_diam or "confirmar" in custo_txt.lower():
                r["custo"] = "Custos a confirmar"
            r["atualizadoEm"] = today_iso
            marked_to_confirm.append({
                "titulo": title,
                "issn": r.get("issn") or "Sem ISSN",
                "eraDiamante": prev_diam,
            })

    catalog["atualizadoEm"] = today_iso
    with open(REVISTAS_PATH, "w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)

    false_diam_only = [x for x in reclassified_gold if not x.get("jaEraPago")]
    already_paid_updated = [x for x in reclassified_gold if x.get("jaEraPago")]

    lines = [
        "# Relatório de Auditoria APC — Base Completa RigorAtlas (DOAJ API)",
        "",
        f"- **Data da auditoria:** {today_iso}",
        f"- **Total de periódicos auditados:** {total}",
        f"- **Falsos positivos removidos de Diamante → Acesso Aberto (Com APC):** {len(false_diam_only)}",
        f"- **Periódicos Gold OA (Com APC) já pagos e atualizados com valor oficial DOAJ:** {len(already_paid_updated)}",
        f"- **Periódicos Diamante legítimos confirmados (`apcBRL: 0` e `apc_confirmado: true`):** {len(confirmed_diamond)}",
        f"- **Periódicos marcados como `Custos a confirmar` (fora do DOAJ e sem APC explícito):** {len(marked_to_confirm)}",
        f"- **Periódicos pagos fora do DOAJ mantidos como `com_apc`:** {len(kept_paid_non_doaj)}",
        f"- **Backup gerado:** `{os.path.basename(backup_path)}`",
        "",
        "## Periódicos Reclassificados / Atualizados para Acesso Aberto (Com APC) via DOAJ",
        "",
        "| # | Revista | ISSN | Editora | APC Oficial (DOAJ) | CAPES PADICT | Origem Anterior |",
        "|---:|---|---|---|---|---|---|",
    ]
    for i, item in enumerate(reclassified_gold, 1):
        orig = "Já constava pago (APC atualizado)" if item.get("jaEraPago") else "Falso-Diamante corrigido"
        lines.append(
            f"| {i} | {item['titulo']} | `{item['issn']}` | {item['editora']} | {item['apc']} | {item['padict']} | {orig} |"
        )

    lines.extend([
        "",
        "## Periódicos Diamante Legítimos Confirmados (`APC = 0` no DOAJ)",
        "",
        "| # | Revista | ISSN | Editora |",
        "|---:|---|---|---|",
    ])
    for i, item in enumerate(confirmed_diamond, 1):
        lines.append(f"| {i} | {item['titulo']} | `{item['issn']}` | {item['editora']} |")

    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print(
        f"Concluído: {len(false_diam_only)} falsos-Diamante corrigidos | "
        f"{len(already_paid_updated)} Gold OA atualizados | "
        f"{len(confirmed_diamond)} Diamante legítimos | "
        f"{len(marked_to_confirm)} Custos a confirmar."
    )


if __name__ == "__main__":
    main()
