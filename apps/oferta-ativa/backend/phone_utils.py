"""Normalização e parse de listas de contatos (CSV/TXT)."""

import csv
import io

from openpyxl import load_workbook

_PHONE_HEADERS = {"telefone", "phone", "fone", "celular", "numero", "número", "whatsapp", "tel"}
_NAME_HEADERS = {"nome", "name", "cliente", "empresa", "razao social", "razão social"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024


def normalize_phone(value: str) -> str | None:
    """Valida telefone brasileiro sem inventar DDD.

    Aceita fixo/celular com DDD (10/11 dígitos) e a mesma numeração com
    código 55. Números locais são recusados: não é seguro supor a cidade.
    """
    if isinstance(value, float) and value.is_integer():
        value = str(int(value))
    digits = "".join(filter(str.isdigit, str(value or "")))
    national = digits[2:] if digits.startswith("55") and len(digits) in (12, 13) else digits
    if len(national) not in (10, 11):
        return None
    ddd, local = national[:2], national[2:]
    if not (11 <= int(ddd) <= 99):
        return None
    # Fixo: 8 dígitos; celular: 9 dígitos começando em 9.
    if len(local) == 8 and local[0] not in "2345":
        return None
    if len(local) == 9 and local[0] != "9":
        return None
    return digits


def looks_like_phone(s: str) -> bool:
    return len("".join(filter(str.isdigit, s))) >= 8


def _parse_rows(rows: list[list[str]]) -> list[tuple]:
    contacts = []
    if not rows:
        return contacts
    header = [str(c or "").strip().lower() for c in rows[0]]
    has_header = any(h in _PHONE_HEADERS or h in _NAME_HEADERS for h in header)
    data_rows = rows[1:] if has_header else rows
    name_idx = phone_idx = None
    if has_header:
        for i, h in enumerate(header):
            if phone_idx is None and h in _PHONE_HEADERS:
                phone_idx = i
            if name_idx is None and h in _NAME_HEADERS:
                name_idx = i
    for row in data_rows:
        cols = [str(c or "").strip() for c in row]
        if not any(cols):
            continue
        if phone_idx is not None and phone_idx < len(cols):
            telefone = cols[phone_idx]
            nome = cols[name_idx] if name_idx is not None and name_idx < len(cols) else ""
        elif len(cols) == 1:
            telefone, nome = cols[0], ""
        else:
            telefone = next((c for c in cols if looks_like_phone(c)), cols[-1])
            nome = next((c for c in cols if c and c != telefone), "")
        if telefone:
            contacts.append((nome, telefone))
    return contacts


def parse_contacts(text: str, filename: str) -> list[tuple]:
    """Aceita CSV/TXT com ou sem cabeçalho, em qualquer ordem de colunas.

    A maioria das listas só tem telefone, mas listas de negócios locais
    trazem nome do dono junto — puxa o nome sempre que a linha tiver mais
    de uma coluna, detectando qual coluna é o telefone (por dígitos) em
    vez de assumir uma ordem fixa.
    """
    contacts = []
    is_txt = filename.lower().endswith(".txt")

    if is_txt:
        for line in text.splitlines():
            line = line.strip()
            if not line:
                continue
            # Suporta: "João;11999990001", "11999990001;João", "11999990001" etc.
            sep = ";" if ";" in line else ("," if "," in line else None)
            if sep:
                parts = [p.strip() for p in line.split(sep, 1)]
                a, b = parts[0], (parts[1] if len(parts) > 1 else "")
                if looks_like_phone(a) and not looks_like_phone(b):
                    nome, telefone = b, a
                else:
                    nome, telefone = a, b
            else:
                nome, telefone = "", line
            if telefone:
                contacts.append((nome, telefone))
    else:
        rows = [r for r in csv.reader(io.StringIO(text)) if any(c.strip() for c in r)]
        contacts = _parse_rows(rows)

    return contacts


def parse_contacts_file(content: bytes, filename: str) -> list[tuple]:
    if filename.lower().endswith(".xlsx"):
        workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        sheet = workbook.active
        rows = [list(row) for row in sheet.iter_rows(values_only=True)]
        workbook.close()
        return _parse_rows(rows)
    try:
        return parse_contacts(content.decode("utf-8-sig"), filename)
    except UnicodeDecodeError:
        raise ValueError("Arquivo deve estar codificado em UTF-8")


def clean_contacts(contacts: list[tuple]) -> tuple[list[tuple], dict]:
    """Normaliza e deduplica sem alterar/inventar o DDD informado."""
    clean, seen = [], set()
    invalid = duplicates = 0
    for nome, raw_phone in contacts:
        phone = normalize_phone(raw_phone)
        if not phone:
            invalid += 1
            continue
        # +55 e nacional com o mesmo DDD/número representam o mesmo contato.
        dedupe_key = phone[2:] if phone.startswith("55") and len(phone) in (12, 13) else phone
        if dedupe_key in seen:
            duplicates += 1
            continue
        seen.add(dedupe_key)
        clean.append(((nome or "")[:200], phone))
    return clean, {"lidos": len(contacts), "validos": len(clean), "invalidos": invalid, "duplicados": duplicates}
