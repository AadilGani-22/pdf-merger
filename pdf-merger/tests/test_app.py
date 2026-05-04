import io
import json
import pytest
from pypdf import PdfWriter
from app import app


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as c:
        yield c


def make_pdf(pages=1):
    """Return a minimal in-memory PDF with the given number of blank pages."""
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=612, height=792)
    buf = io.BytesIO()
    writer.write(buf)
    buf.seek(0)
    return buf


# ── Index ────────────────────────────────────────────────────
def test_index(client):
    res = client.get("/")
    assert res.status_code == 200
    assert b"PDF" in res.data


# ── Merge ────────────────────────────────────────────────────
def test_merge_returns_pdf(client):
    pdf_a = make_pdf(2)
    pdf_b = make_pdf(1)
    pages = json.dumps([
        {"fileIndex": 0, "pageIndex": 0, "rotation": 0},
        {"fileIndex": 1, "pageIndex": 0, "rotation": 0},
    ])
    res = client.post("/merge", data={
        "count": "2",
        "pages": pages,
        "pdf_0": (pdf_a, "a.pdf"),
        "pdf_1": (pdf_b, "b.pdf"),
    }, content_type="multipart/form-data")
    assert res.status_code == 200
    assert res.content_type == "application/pdf"


def test_merge_no_pages_selected(client):
    pdf = make_pdf(1)
    res = client.post("/merge", data={
        "count": "1",
        "pages": "[]",
        "pdf_0": (pdf, "a.pdf"),
    }, content_type="multipart/form-data")
    assert res.status_code == 400
    assert b"No pages selected" in res.data


def test_merge_missing_file(client):
    pages = json.dumps([{"fileIndex": 0, "pageIndex": 0, "rotation": 0}])
    res = client.post("/merge", data={
        "count": "1",
        "pages": pages,
    }, content_type="multipart/form-data")
    assert res.status_code == 400


def test_merge_with_rotation(client):
    pdf = make_pdf(1)
    pages = json.dumps([{"fileIndex": 0, "pageIndex": 0, "rotation": 90}])
    res = client.post("/merge", data={
        "count": "1",
        "pages": pages,
        "pdf_0": (pdf, "a.pdf"),
    }, content_type="multipart/form-data")
    assert res.status_code == 200
    assert res.content_type == "application/pdf"


# ── Split ────────────────────────────────────────────────────
def test_split_returns_zip(client):
    pdf = make_pdf(3)
    res = client.post("/split", data={
        "pdf": (pdf, "test.pdf"),
    }, content_type="multipart/form-data")
    assert res.status_code == 200
    assert res.content_type == "application/zip"


def test_split_no_file(client):
    res = client.post("/split", data={}, content_type="multipart/form-data")
    assert res.status_code == 400
    assert b"No PDF" in res.data
