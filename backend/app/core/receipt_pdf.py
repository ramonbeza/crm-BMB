"""PDF do recibo de pagamento (fpdf2, fontes built-in com acentuação latin-1)."""
from __future__ import annotations

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from fpdf import FPDF

FIRM_NAME = "Beza, Miranda & Bonetti Advogados"

# Texto padrão do Recebedor, SEM CPFs: o repositório é público. O texto completo
# (com CPFs dos sócios) vem da variável de ambiente RECEIPT_RECEBEDOR_TEXT.
_RECEBEDOR_DEFAULT = (
    "Beza, Miranda & Bonetti Advogados, pessoa jurídica de direito privado, inscrita no CNPJ sob o "
    "n. 57.005.634/0001-54, estabelecida na Avenida Getúlio Vargas, n. 676, Santa Augusta, Braço do "
    "Norte/SC, devidamente representada por seus sócios: Ramon Gracia Beza, brasileiro, casado, "
    "advogado, inscrito na OAB/SC 63.770; Arthur Uliano Miranda, brasileiro, solteiro, advogado, "
    "inscrito na OAB/SC 67.947; e Lenita Weber Bonetti de Freitas, brasileira, casada, advogada, "
    "inscrita na OAB/SC 72.244."
)


def recebedor_text() -> str:
    from app.core.config import settings
    return settings.RECEIPT_RECEBEDOR_TEXT.strip() or _RECEBEDOR_DEFAULT


CHEQUE_CLAUSE = (
    "O(s) pagamento(s) efetuado(s) por meio de cheque somente será(ão) considerado(s) quitado(s) após a "
    "regular compensação, sendo que o ônus decorrente de eventuais dificuldades na compensação será de "
    "inteira responsabilidade do(a) Pagador(a)."
)

SIGNATORIES = [
    "Ramon Gracia Beza - OAB/SC 63.770",
    "Arthur Uliano Miranda - OAB/SC 67.947",
    "Lenita Weber Bonetti de Freitas - OAB/SC 72.244",
]

_MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
          "agosto", "setembro", "outubro", "novembro", "dezembro"]

# ── Valor por extenso ─────────────────────────────────────────────────────────

_UNIDADES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
             "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"]
_DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"]
_CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos",
             "setecentos", "oitocentos", "novecentos"]


def _ate_999(n: int) -> str:
    if n == 0:
        return ""
    if n == 100:
        return "cem"
    partes: list[str] = []
    c, resto = divmod(n, 100)
    if c:
        partes.append(_CENTENAS[c])
    if resto:
        if resto < 20:
            partes.append(_UNIDADES[resto])
        else:
            d, u = divmod(resto, 10)
            partes.append(_DEZENAS[d] + (f" e {_UNIDADES[u]}" if u else ""))
    return " e ".join(partes)


def _inteiro_por_extenso(n: int) -> str:
    if n == 0:
        return "zero"
    escalas = [(10**9, "bilhão", "bilhões"), (10**6, "milhão", "milhões"), (10**3, "mil", "mil")]
    partes: list[str] = []
    for valor, sing, plur in escalas:
        q, n = divmod(n, valor)
        if q:
            txt = _ate_999(q)
            partes.append("mil" if valor == 1000 and q == 1 else f"{txt} {sing if q == 1 else plur}")
    if n:
        partes.append(_ate_999(n))
    # "e" antes do último bloco quando ele é < 100 ou múltiplo de 100
    if len(partes) > 1:
        ultimo_valor = n if n else None
        if ultimo_valor is not None and (ultimo_valor < 100 or ultimo_valor % 100 == 0):
            return ", ".join(partes[:-1]) + " e " + partes[-1]
        return ", ".join(partes)
    return partes[0]


def valor_por_extenso(valor: Decimal | float | int) -> str:
    v = Decimal(str(valor)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    reais = int(v)
    centavos = int((v - reais) * 100)
    out: list[str] = []
    if reais:
        sufixo = "real" if reais == 1 else "reais"
        if reais >= 1_000_000 and reais % 1_000_000 == 0:
            sufixo = "de " + sufixo
        out.append(f"{_inteiro_por_extenso(reais)} {sufixo}")
    if centavos:
        out.append(f"{_inteiro_por_extenso(centavos)} {'centavo' if centavos == 1 else 'centavos'}")
    return " e ".join(out) if out else "zero real"


# ── PDF ───────────────────────────────────────────────────────────────────────

def _l1(text: str | None) -> str:
    """Texto seguro para as fontes core do fpdf2 (latin-1)."""
    if not text:
        return ""
    t = (text.replace("—", "-").replace("–", "-").replace("‘", "'").replace("’", "'")
         .replace("“", '"').replace("”", '"').replace("…", "..."))
    return t.encode("latin-1", "replace").decode("latin-1")


def _brl(v: Decimal | float) -> str:
    return f"R$ {Decimal(str(v)):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _data_extenso(d: date) -> str:
    return f"{d.day} de {_MESES[d.month - 1]} de {d.year}"


class _ReceiptPDF(FPDF):
    def footer(self) -> None:
        self.set_y(-14)
        self.set_font("Helvetica", "", 7)
        self.set_text_color(120, 120, 120)
        self.cell(0, 5, _l1(FIRM_NAME), align="C")


def generate_receipt_pdf(
    *,
    formatted_number: str,
    payer_name: str,
    payer_document: str | None,
    payment_date: date,
    payment_method_label: str,
    is_cheque: bool,
    amount: Decimal | float,
    reference: str,
    issue_city: str,
    issue_date: date,
) -> bytes:
    pdf = _ReceiptPDF()
    margin = 20
    pdf.set_margins(margin, 18, margin)
    pdf.set_auto_page_break(auto=True, margin=22)
    pdf.add_page()

    # Cabeçalho
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_text_color(30, 80, 160)
    pdf.cell(0, 7, _l1(FIRM_NAME), align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.set_draw_color(30, 80, 160)
    pdf.set_line_width(0.5)
    pdf.line(margin, pdf.get_y() + 1, pdf.w - margin, pdf.get_y() + 1)
    pdf.ln(6)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_text_color(30, 30, 30)
    pdf.cell(0, 9, "RECIBO DE PAGAMENTO", align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(110, 110, 110)
    pdf.cell(0, 5, _l1(f"N. {formatted_number}"), align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(7)

    def bloco(label: str, texto: str, bold_text: bool = False) -> None:
        pdf.set_text_color(30, 30, 30)
        pdf.set_font("Helvetica", "", 10)
        corpo = _l1(texto).replace("**", "").replace("__", "")
        corpo = f"**{corpo}**" if bold_text else corpo
        pdf.multi_cell(0, 5.5, f"**{_l1(label)}** {corpo}", align="J", markdown=True,
                       new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)

    bloco("Recebedor:", recebedor_text())
    pagador = payer_name + (f" - CPF/CNPJ: {payer_document}" if payer_document else "")
    bloco("Pagador(a)/Cliente:", pagador)
    bloco("Data do pagamento:", payment_date.strftime("%d/%m/%Y"))
    bloco("Forma do pagamento:", payment_method_label)
    if is_cheque:
        pdf.set_font("Helvetica", "I", 9)
        pdf.set_text_color(70, 70, 70)
        pdf.multi_cell(0, 5, _l1(CHEQUE_CLAUSE), align="J", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)
    bloco("Valor:", f"{_brl(amount)} ({valor_por_extenso(amount)})", bold_text=True)
    bloco("Referência/Serviço:", reference)

    pdf.ln(4)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(30, 30, 30)
    pdf.cell(0, 6, _l1(f"{issue_city}, {_data_extenso(issue_date)}."), align="R", new_x="LMARGIN", new_y="NEXT")

    # Assinaturas
    if pdf.get_y() > pdf.h - 85:
        pdf.add_page()
    pdf.ln(12)
    for nome in SIGNATORIES:
        y = pdf.get_y()
        pdf.set_draw_color(120, 120, 120)
        pdf.set_line_width(0.3)
        pdf.line(pdf.w / 2 - 45, y + 8, pdf.w / 2 + 45, y + 8)
        pdf.set_xy(margin, y + 9)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(90, 90, 90)
        pdf.cell(0, 4, _l1(nome), align="C", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(6)

    return bytes(pdf.output())
