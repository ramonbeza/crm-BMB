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


def _receipt_parts(
    *, payer_name: str, payer_document: str | None, payment_date: date, payment_method_label: str,
    is_cheque: bool, amount: Decimal | float, reference: str, issue_city: str, issue_date: date,
) -> dict:
    """Conteúdo textual do recibo, compartilhado entre PDF e Word."""
    return {
        "blocks": [
            ("Recebedor:", recebedor_text(), False),
            ("Pagador(a)/Cliente:", payer_name + (f" - CPF/CNPJ: {payer_document}" if payer_document else ""), False),
            ("Data do pagamento:", payment_date.strftime("%d/%m/%Y"), False),
            ("Forma do pagamento:", payment_method_label, False),
        ],
        "cheque_clause": CHEQUE_CLAUSE if is_cheque else None,
        "after_cheque": [
            ("Valor:", f"{_brl(amount)} ({valor_por_extenso(amount)})", True),
            ("Referência/Serviço:", reference, False),
        ],
        "place_date": f"{issue_city}, {_data_extenso(issue_date)}.",
    }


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

    parts = _receipt_parts(
        payer_name=payer_name, payer_document=payer_document, payment_date=payment_date,
        payment_method_label=payment_method_label, is_cheque=is_cheque, amount=amount,
        reference=reference, issue_city=issue_city, issue_date=issue_date,
    )
    for label, texto, bold in parts["blocks"]:
        bloco(label, texto, bold)
    if parts["cheque_clause"]:
        pdf.set_font("Helvetica", "I", 9)
        pdf.set_text_color(70, 70, 70)
        pdf.multi_cell(0, 5, _l1(parts["cheque_clause"]), align="J", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)
    for label, texto, bold in parts["after_cheque"]:
        bloco(label, texto, bold)

    pdf.ln(4)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(30, 30, 30)
    pdf.cell(0, 6, _l1(parts["place_date"]), align="R", new_x="LMARGIN", new_y="NEXT")

    # Assinatura única do escritório
    if pdf.get_y() > pdf.h - 60:
        pdf.add_page()
    pdf.ln(22)
    y = pdf.get_y()
    pdf.set_draw_color(120, 120, 120)
    pdf.set_line_width(0.3)
    pdf.line(pdf.w / 2 - 55, y, pdf.w / 2 + 55, y)
    pdf.set_xy(margin, y + 1.5)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(60, 60, 60)
    pdf.cell(0, 5, _l1(FIRM_NAME), align="C", new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())


def generate_receipt_docx(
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
    """Recibo em Word (.docx) editável, com o mesmo conteúdo do PDF."""
    from io import BytesIO

    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Cm, Pt, RGBColor

    parts = _receipt_parts(
        payer_name=payer_name, payer_document=payer_document, payment_date=payment_date,
        payment_method_label=payment_method_label, is_cheque=is_cheque, amount=amount,
        reference=reference, issue_city=issue_city, issue_date=issue_date,
    )

    doc = Document()
    sec = doc.sections[0]
    sec.left_margin = sec.right_margin = Cm(2.5)
    sec.top_margin = sec.bottom_margin = Cm(2.2)
    normal = doc.styles["Normal"]
    normal.font.name = "Arial"
    normal.font.size = Pt(11)

    def centered(text: str, size: int, bold: bool = False, color: tuple[int, int, int] | None = None, after: int = 4):
        para = doc.add_paragraph()
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        para.paragraph_format.space_after = Pt(after)
        run = para.add_run(text)
        run.bold = bold
        run.font.size = Pt(size)
        if color:
            run.font.color.rgb = RGBColor(*color)
        return para

    centered(FIRM_NAME, 14, bold=True, color=(30, 80, 160), after=14)
    centered("RECIBO DE PAGAMENTO", 17, bold=True, after=2)
    centered(f"Nº {formatted_number}", 9, color=(110, 110, 110), after=16)

    def block(label: str, texto: str, bold_text: bool) -> None:
        para = doc.add_paragraph()
        para.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        para.paragraph_format.space_after = Pt(8)
        para.add_run(label + " ").bold = True
        para.add_run(texto).bold = bold_text

    for label, texto, bold in parts["blocks"]:
        block(label, texto, bold)
    if parts["cheque_clause"]:
        para = doc.add_paragraph()
        para.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        para.paragraph_format.space_after = Pt(8)
        run = para.add_run(parts["cheque_clause"])
        run.italic = True
        run.font.size = Pt(10)
    for label, texto, bold in parts["after_cheque"]:
        block(label, texto, bold)

    place = doc.add_paragraph()
    place.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    place.paragraph_format.space_before = Pt(14)
    place.add_run(parts["place_date"])

    for _ in range(2):
        doc.add_paragraph()
    line = doc.add_paragraph("_" * 46)
    line.alignment = WD_ALIGN_PARAGRAPH.CENTER
    line.paragraph_format.space_after = Pt(0)
    sig = doc.add_paragraph(FIRM_NAME)
    sig.alignment = WD_ALIGN_PARAGRAPH.CENTER

    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()
