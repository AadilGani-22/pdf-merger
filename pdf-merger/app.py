from flask import Flask, render_template, request, send_file, jsonify
import io
import json
import zipfile
import os
from pypdf import PdfWriter, PdfReader

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024  # 50MB max


@app.route('/')
def index():
    return render_template('index.html')


# Serve SW from root so it has full-page scope
@app.route('/sw.js')
def sw():
    return send_file(
        os.path.join(app.static_folder, 'sw.js'),
        mimetype='application/javascript'
    )


@app.route('/merge', methods=['POST'])
def merge():
    try:
        count = int(request.form.get('count', 0))
    except ValueError:
        return jsonify({'error': 'Invalid request.'}), 400

    if count < 1:
        return jsonify({'error': 'Please upload at least one PDF file.'}), 400

    pages_json = request.form.get('pages', '[]')
    try:
        pages = json.loads(pages_json)
    except (ValueError, TypeError):
        return jsonify({'error': 'Invalid page order data.'}), 400

    if not pages:
        return jsonify({'error': 'No pages selected.'}), 400

    readers = []
    for i in range(count):
        f = request.files.get(f'pdf_{i}')
        if not f:
            return jsonify({'error': f'File {i + 1} is missing.'}), 400
        try:
            readers.append(PdfReader(io.BytesIO(f.read())))
        except Exception:
            return jsonify({'error': f'File {i + 1} ({f.filename}): could not read PDF.'}), 400

    writer = PdfWriter()
    for item in pages:
        try:
            page = writer.add_page(readers[int(item['fileIndex'])].pages[int(item['pageIndex'])])
            deg = int(item.get('rotation', 0))
            if deg:
                page.rotate(deg)
        except (KeyError, IndexError, TypeError, ValueError) as e:
            return jsonify({'error': f'Invalid page reference: {e}'}), 400

    buf = io.BytesIO()
    writer.write(buf)
    buf.seek(0)

    return send_file(buf, mimetype='application/pdf', as_attachment=True, download_name='merged.pdf')


@app.route('/split', methods=['POST'])
def split():
    f = request.files.get('pdf')
    if not f:
        return jsonify({'error': 'No PDF file provided.'}), 400

    try:
        reader = PdfReader(io.BytesIO(f.read()))
    except Exception:
        return jsonify({'error': f'Could not read PDF: {f.filename}'}), 400

    stem = f.filename.rsplit('.', 1)[0] if '.' in f.filename else f.filename
    zip_buf = io.BytesIO()

    with zipfile.ZipFile(zip_buf, 'w', zipfile.ZIP_DEFLATED) as zf:
        for i, page in enumerate(reader.pages):
            writer = PdfWriter()
            writer.add_page(page)
            page_buf = io.BytesIO()
            writer.write(page_buf)
            zf.writestr(f'{stem}_page_{i + 1}.pdf', page_buf.getvalue())

    zip_buf.seek(0)
    return send_file(
        zip_buf,
        mimetype='application/zip',
        as_attachment=True,
        download_name=f'{stem}_split.zip'
    )


if __name__ == '__main__':
    app.run(debug=True, port=5001)
