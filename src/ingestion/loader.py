"""قارئ مستندات متعدد الصيغ.

كل قارئ يرجّع نصاً عادياً. الاستيراد كسول داخل كل دالة حتى ما نحمّل
مكتبات ثقيلة إلا وقت الحاجة، ونقدر نطلع رسالة واضحة إذا واحدة ناقصة.

الجداول والصفحات تنحفظ بعلامات نصية (--- Page N ---) لأن المقطّع يكسر
على حدود الجمل، فالعلامات تبقى داخل الـ chunk وتعطي النموذج سياقاً.
"""

import csv
import io
import json
import os
import re
import unicodedata
from html.parser import HTMLParser


class _TextExtractor(HTMLParser):
    _SKIP = {"script", "style", "head", "meta", "link"}

    def __init__(self):
        super().__init__()
        self.parts = []
        self._skip_depth = 0

    def handle_starttag(self, tag, attrs):
        if tag in self._SKIP:
            self._skip_depth += 1

    def handle_endtag(self, tag):
        if tag in self._SKIP and self._skip_depth:
            self._skip_depth -= 1

    def handle_data(self, data):
        if not self._skip_depth and data.strip():
            self.parts.append(data.strip())


def _missing(package, extension):
    return ImportError(
        f"قراءة ملفات {extension} تحتاج مكتبة '{package}'. نصّبها بـ: pip install {package}"
    )


def _read_text(path):
    """نص عادي مع تراجع عن الترميز — ملفات ويندوز أحياناً مو UTF-8."""
    for encoding in ("utf-8", "utf-8-sig", "cp1256", "cp1252", "latin-1"):
        try:
            with open(path, "r", encoding=encoding) as f:
                return f.read()
        except UnicodeDecodeError:
            continue
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        return f.read()


_PDF_NO_TEXT = (
    "ما انستخرج أي نص من الـ PDF — يمكن يكون صوراً ممسوحة ضوئياً ويحتاج OCR"
)


def _pdf_tables(page):
    """يستخرج جداول الصفحة كصفوف نصية. `get_text` لحاله يهرس بنية الجدول.

    `find_tables` عدّاء زيادة — يشوف تخطيط الشرائح جدولاً — فنمرّر بوابة صارمة:
    الجدول لازم يكون ممتلئ أكثر من نصّه وفيه تنوّع فعلي بالمحتوى، وإلا نطنّشه
    حتى ما يدخل ضجيج للفهرس."""
    try:
        found = page.find_tables()
    except Exception:
        return ""

    parts = []
    for table in getattr(found, "tables", []):
        try:
            rows = table.extract()
        except Exception:
            continue

        cells = [
            str(c).strip()
            for row in rows
            for c in row
            if c is not None and str(c).strip()
        ]
        slots = sum(len(row) for row in rows)
        if len(rows) < 2 or slots == 0:
            continue
        if len(cells) / slots < 0.6 or len(set(cells)) < 4:
            continue

        parts.append(
            "\n".join(
                " | ".join(str(c or "").strip() for c in row) for row in rows
            )
        )
    return "\n\n".join(parts)


def _read_pdf(path):
    """PyMuPDF أولاً: يستخرج العربي والنص ثنائي الاتجاه بترتيب منطقي صحيح.
    pypdf يبعثر العربي (يقرأ الـ glyphs بترتيب بصري معكوس)، فنخليه احتياطاً
    للحالات اللي PyMuPDF مو موجود بيها أو ما طلّع نص."""
    try:
        import fitz  # PyMuPDF
    except ImportError:
        return _read_pdf_pypdf(path)

    doc = fitz.open(path)
    try:
        if doc.needs_pass and not doc.authenticate(""):
            raise ValueError("ملف PDF محمي بكلمة سر")

        pages = []
        for i, page in enumerate(doc, 1):
            text = (page.get_text("text") or "").strip()
            tables = _pdf_tables(page)
            body = "\n\n".join(part for part in (text, tables) if part)
            if body:
                pages.append(f"--- Page {i} ---\n{body}")
    finally:
        doc.close()

    if pages:
        return "\n\n".join(pages)

    # لا نص من PyMuPDF — نجرب pypdf ثم نستسلم
    fallback = _read_pdf_pypdf(path, _strict=False)
    if fallback.strip():
        return fallback
    raise ValueError(_PDF_NO_TEXT)


def _read_pdf_pypdf(path, _strict=True):
    try:
        from pypdf import PdfReader
    except ImportError:
        raise _missing("pypdf", ".pdf")

    reader = PdfReader(path)
    if reader.is_encrypted:
        try:
            reader.decrypt("")
        except Exception:
            raise ValueError("ملف PDF محمي بكلمة سر")

    pages = []
    for i, page in enumerate(reader.pages, 1):
        text = (page.extract_text() or "").strip()
        if text:
            pages.append(f"--- Page {i} ---\n{text}")

    if not pages and _strict:
        raise ValueError(_PDF_NO_TEXT)
    return "\n\n".join(pages)


def _read_docx(path):
    try:
        import docx
    except ImportError:
        raise _missing("python-docx", ".docx")

    document = docx.Document(path)
    parts = [p.text.strip() for p in document.paragraphs if p.text.strip()]

    for table in document.tables:
        rows = []
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells]
            if any(cells):
                rows.append(" | ".join(cells))
        if rows:
            parts.append("\n".join(rows))

    return "\n\n".join(parts)


def _read_pptx(path):
    try:
        from pptx import Presentation
    except ImportError:
        raise _missing("python-pptx", ".pptx")

    slides = []
    for i, slide in enumerate(Presentation(path).slides, 1):
        lines = []
        for shape in slide.shapes:
            if shape.has_text_frame and shape.text_frame.text.strip():
                lines.append(shape.text_frame.text.strip())
            if getattr(shape, "has_table", False):
                for row in shape.table.rows:
                    cells = [c.text.strip() for c in row.cells]
                    if any(cells):
                        lines.append(" | ".join(cells))
        if lines:
            slides.append(f"--- Slide {i} ---\n" + "\n".join(lines))
    return "\n\n".join(slides)


def _read_xlsx(path):
    try:
        from openpyxl import load_workbook
    except ImportError:
        raise _missing("openpyxl", ".xlsx")

    workbook = load_workbook(path, read_only=True, data_only=True)
    sheets = []
    for sheet in workbook.worksheets:
        rows = []
        for row in sheet.iter_rows(values_only=True):
            cells = [str(c).strip() for c in row if c is not None and str(c).strip()]
            if cells:
                rows.append(" | ".join(cells))
        if rows:
            sheets.append(f"--- Sheet: {sheet.title} ---\n" + "\n".join(rows))
    workbook.close()
    return "\n\n".join(sheets)


def _read_csv(path):
    text = _read_text(path)
    try:
        dialect = csv.Sniffer().sniff(text[:4096])
    except csv.Error:
        dialect = csv.excel

    rows = []
    for row in csv.reader(io.StringIO(text), dialect):
        cells = [c.strip() for c in row if c.strip()]
        if cells:
            rows.append(" | ".join(cells))
    return "\n".join(rows)


def _read_html(path):
    parser = _TextExtractor()
    parser.feed(_read_text(path))
    return "\n".join(parser.parts)


def _read_json(path):
    data = json.loads(_read_text(path))
    return json.dumps(data, ensure_ascii=False, indent=2)


READERS = {
    ".txt": _read_text,
    ".md": _read_text,
    ".markdown": _read_text,
    ".rst": _read_text,
    ".log": _read_text,
    ".pdf": _read_pdf,
    ".docx": _read_docx,
    ".pptx": _read_pptx,
    ".xlsx": _read_xlsx,
    ".xlsm": _read_xlsx,
    ".csv": _read_csv,
    ".tsv": _read_csv,
    ".html": _read_html,
    ".htm": _read_html,
    ".json": _read_json,
}

SUPPORTED_EXTENSIONS = sorted(READERS)

# الصيغ القديمة تحتاج تحويل — نطلع رسالة مفيدة بدل خطأ غامض
_LEGACY = {
    ".doc": "احفظه كـ .docx من Word",
    ".ppt": "احفظه كـ .pptx من PowerPoint",
    ".xls": "احفظه كـ .xlsx من Excel",
}


def fr_schunks(filename):
    """يقرأ أي صيغة مدعومة ويرجّع نصاً موحّد المسافات."""
    extension = os.path.splitext(filename)[1].lower()

    if extension in _LEGACY:
        raise ValueError(f"صيغة {extension} غير مدعومة — {_LEGACY[extension]}")

    reader = READERS.get(extension)
    if reader is None:
        raise ValueError(
            f"صيغة غير مدعومة: {extension or '(بلا امتداد)'}. "
            f"المدعوم: {', '.join(SUPPORTED_EXTENSIONS)}"
        )

    text = reader(filename)

    # NFKC يرجّع الحروف العربية بصيغة العرض (ﻣ ﺮ ﻫ ﻦ) لأصلها (م ر ه ن) حتى
    # تطابق كتابة المستخدم بالـ embedding والـ BM25، ويوحّد الأرقام والليغاتشر.
    text = unicodedata.normalize("NFKC", text)

    # توحيد نهايات الأسطر وتقليص الفراغات الزائدة اللي تطلع من PDF و Word
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = text.strip()

    if not text:
        raise ValueError(f"الملف فارغ أو ما انستخرج منه نص: {os.path.basename(filename)}")

    return text
