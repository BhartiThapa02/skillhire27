"""Turn an uploaded PDF or DOCX into plain text, treating the file as untrusted."""
import io
import zipfile

MAX_BYTES = 2 * 1024 * 1024
MAX_UNZIPPED = 20 * 1024 * 1024
MAX_PAGES = 10
MAX_CHARS = 30_000


class ResumeError(ValueError):
    pass


def _pdf_text(data):
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted and not reader.decrypt(""):
        raise ResumeError("This PDF has a password. Upload a copy without one.")
    return "\n".join(page.extract_text() or "" for page in reader.pages[:MAX_PAGES])


def _docx_text(data):
    from docx import Document

    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        if sum(item.file_size for item in archive.infolist()) > MAX_UNZIPPED:
            raise ResumeError("This document is too large to read.")
    document = Document(io.BytesIO(data))
    lines = [p.text for p in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            lines.extend(cell.text for cell in row.cells)
    return "\n".join(lines)


def read_resume(upload):
    if upload.size > MAX_BYTES:
        raise ResumeError("The file is over 2 MB. Upload a smaller one.")
    data = upload.read()
    try:
        if data.startswith(b"%PDF"):  # check the content, not the file name
            text = _pdf_text(data)
        elif data.startswith(b"PK\x03\x04"):
            text = _docx_text(data)
        else:
            raise ResumeError("Upload a PDF or DOCX file.")
    except ResumeError:
        raise
    except Exception as error:
        raise ResumeError("This file couldn't be read. Export it again as a PDF.") from error
    text = text.replace("\x00", "").strip()[:MAX_CHARS]  # PostgreSQL rejects NUL
    if len(text) < 40:
        raise ResumeError("No text found. If this is a scan, upload a text-based PDF.")
    return data, text