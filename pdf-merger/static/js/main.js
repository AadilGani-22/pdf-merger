/* =========================================
   PDF Merger — main.js
   ========================================= */

pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// ── DOM refs ──────────────────────────────────────────────────
const dropZone       = document.getElementById('dropZone');
const fileInput      = document.getElementById('fileInput');
const pickerWrapper  = document.getElementById('pickerWrapper');
const pdfPicker      = document.getElementById('pdfPicker');
const queueList      = document.getElementById('queueList');
const queueEmpty     = document.getElementById('queueEmpty');
const queueCount     = document.getElementById('queueCount');
const clearQueueBtn  = document.getElementById('clearQueueBtn');
const mergeBtn       = document.getElementById('mergeBtn');
const restoreNotice  = document.getElementById('restoreNotice');
const restoreClose   = document.getElementById('restoreNoticeClose');
const themeToggle    = document.getElementById('themeToggle');
const splitDropZone  = document.getElementById('splitDropZone');
const splitFileInput = document.getElementById('splitFileInput');
const splitBtn       = document.getElementById('splitBtn');
const splitStatus    = document.getElementById('splitStatus');

// ── State ─────────────────────────────────────────────────────
let files = [];   // { file, id, fileIndex, pdfDoc, pages: [{canvas, rotation}] }
let queue = [];   // { id, fileId, fileIndex, pageIndex }
let splitFile = null;

// ── Theme ─────────────────────────────────────────────────────
function updateThemeIcon() {
  if (!themeToggle) return;
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  themeToggle.innerHTML = isLight
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;
  themeToggle.title = isLight ? 'Switch to dark mode' : 'Switch to light mode';
}
updateThemeIcon();

themeToggle?.addEventListener('click', () => {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  if (isLight) {
    document.documentElement.removeAttribute('data-theme');
    localStorage.setItem('pdfMergerTheme', 'dark');
  } else {
    document.documentElement.setAttribute('data-theme', 'light');
    localStorage.setItem('pdfMergerTheme', 'light');
  }
  updateThemeIcon();
});

// ── Restore notice close ──────────────────────────────────────
restoreClose?.addEventListener('click', () => {
  if (restoreNotice) restoreNotice.style.display = 'none';
});

// ── Drop-zone (merge) ─────────────────────────────────────────
dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
['dragleave', 'dragend'].forEach(e => dropZone.addEventListener(e, () => dropZone.classList.remove('dragover')));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  handleFiles(e.dataTransfer.files);
});
dropZone.addEventListener('click', e => {
  if (e.target.tagName !== 'LABEL' && e.target.tagName !== 'INPUT') fileInput.click();
});
fileInput.addEventListener('change', () => { handleFiles(fileInput.files); fileInput.value = ''; });
clearQueueBtn?.addEventListener('click', () => { queue = []; updateThumbBadges(); renderQueue(); });

// ── Drop-zone (split) ─────────────────────────────────────────
splitDropZone?.addEventListener('dragover', e => { e.preventDefault(); splitDropZone.classList.add('dragover'); });
['dragleave', 'dragend'].forEach(e => splitDropZone?.addEventListener(e, () => splitDropZone?.classList.remove('dragover')));
splitDropZone?.addEventListener('drop', e => {
  e.preventDefault();
  splitDropZone.classList.remove('dragover');
  handleSplitFile(e.dataTransfer.files);
});
splitDropZone?.addEventListener('click', () => splitFileInput?.click());
splitFileInput?.addEventListener('change', () => { handleSplitFile(splitFileInput.files); splitFileInput.value = ''; });

function handleSplitFile(fileList) {
  const pdf = Array.from(fileList).find(f => f.type === 'application/pdf');
  if (!pdf) return;
  splitFile = pdf;
  if (splitStatus) {
    splitStatus.textContent = `Selected: ${pdf.name} (${formatBytes(pdf.size)})`;
    splitStatus.style.display = '';
  }
  if (splitBtn) splitBtn.disabled = false;
}

splitBtn?.addEventListener('click', async () => {
  if (!splitFile) { showToast('Please select a PDF file to split.', 'error'); return; }
  const fd = new FormData();
  fd.append('pdf', splitFile);
  splitBtn.disabled = true;
  splitBtn.innerHTML = '<span class="spinner"></span> Splitting…';
  try {
    const res = await fetch('/split', { method: 'POST', body: fd });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${splitFile.name.replace(/\.pdf$/i, '')}_split.zip`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      showToast('PDF split successfully! Check your downloads.', 'success');
    } else {
      let msg = 'Split failed. Please try again.';
      try { const d = await res.json(); msg = d.error || msg; } catch {}
      showToast(msg, 'error');
    }
  } catch {
    showToast('Network error. Please check your connection.', 'error');
  } finally {
    splitBtn.disabled = false;
    splitBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg> Split PDF`;
  }
});

// ── Handle files (merge) ──────────────────────────────────────
function handleFiles(fileList) {
  const pdfs = Array.from(fileList).filter(f => f.type === 'application/pdf');
  if (!pdfs.length) return;

  dropZone.style.display = 'none';
  pickerWrapper.style.display = '';

  pdfs.forEach(f => {
    // Try to re-hydrate a restored placeholder by filename
    const existing = files.find(e => e.file.name === f.name && !e.pdfDoc);
    if (existing) {
      existing.file = f;
      existing.pages = [];
      const grid = document.getElementById(`thumbs-${existing.id}`);
      if (grid) grid.innerHTML = '';
      const section = pdfPicker.querySelector(`[data-file-id="${existing.id}"]`);
      const subtitle = section?.querySelector('.pdf-section-subtitle');
      if (subtitle) subtitle.textContent = 'Loading…';
      // Add select-all / export buttons if missing (restored placeholders don't have them)
      if (!section?.querySelector('.btn-select-all')) {
        const removeBtn = section?.querySelector('.pdf-section-remove');
        if (removeBtn) {
          const selAll = document.createElement('button');
          selAll.className = 'btn-select-all';
          selAll.title = 'Select all pages';
          selAll.textContent = 'Select All';
          selAll.addEventListener('click', () => toggleSelectAll(existing));
          const expImg = document.createElement('button');
          expImg.className = 'btn-export-images';
          expImg.title = 'Export pages as PNG images';
          expImg.textContent = 'Export as Images';
          expImg.addEventListener('click', () => exportImages(existing));
          removeBtn.before(selAll);
          removeBtn.before(expImg);
        }
      }
      loadPdf(existing);
      if (restoreNotice) restoreNotice.style.display = 'none';
      return;
    }

    const entry = { file: f, id: crypto.randomUUID(), fileIndex: files.length, pdfDoc: null, pages: [] };
    files.push(entry);
    renderFilePlaceholder(entry);
    loadPdf(entry);
  });

  if (restoreNotice && !files.some(f => !f.pdfDoc)) restoreNotice.style.display = 'none';
}

function renderFilePlaceholder(entry) {
  const section = document.createElement('div');
  section.className = 'pdf-section';
  section.dataset.fileId = entry.id;
  section.innerHTML = `
    <div class="pdf-section-header">
      <div class="pdf-section-icon">PDF</div>
      <div class="pdf-section-info">
        <div class="pdf-section-name">${escapeHtml(entry.file.name)}</div>
        <div class="pdf-section-subtitle">Loading…</div>
      </div>
      <button class="btn-select-all" title="Select all pages">Select All</button>
      <button class="btn-export-images" title="Export pages as PNG">Export as Images</button>
      <button class="pdf-section-remove" title="Remove">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
    <div class="thumbs-grid" id="thumbs-${entry.id}"></div>
  `;
  section.querySelector('.pdf-section-remove').addEventListener('click', () => removeFile(entry.id));
  section.querySelector('.btn-select-all').addEventListener('click', () => toggleSelectAll(entry));
  section.querySelector('.btn-export-images').addEventListener('click', () => exportImages(entry));
  pdfPicker.appendChild(section);
}

async function loadPdf(entry) {
  const section = pdfPicker.querySelector(`[data-file-id="${entry.id}"]`);
  try {
    const buf = await entry.file.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: buf }).promise;
    entry.pdfDoc = pdfDoc;

    const subtitle = section?.querySelector('.pdf-section-subtitle');
    if (subtitle) subtitle.textContent = `${pdfDoc.numPages} page${pdfDoc.numPages !== 1 ? 's' : ''}`;

    const grid = document.getElementById(`thumbs-${entry.id}`);
    for (let i = 0; i < pdfDoc.numPages; i++) {
      entry.pages.push({ canvas: null, rotation: 0 });
      grid?.appendChild(createThumbCard(entry, i));
    }

    for (let i = 0; i < pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i + 1);
      const vp0 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 110 / vp0.width });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width;
      canvas.height = vp.height;
      canvas.className = 'thumb-canvas';
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      entry.pages[i].canvas = canvas;
      const card = section?.querySelector(`[data-page-index="${i}"]`);
      const placeholder = card?.querySelector('.thumb-placeholder');
      if (placeholder) card.replaceChild(canvas, placeholder);
    }

    saveQueueState();
  } catch (e) {
    console.error('PDF load error:', e);
    const subtitle = section?.querySelector('.pdf-section-subtitle');
    if (subtitle) subtitle.textContent = 'Failed to load';
  }
}

function createThumbCard(entry, pageIndex) {
  const card = document.createElement('div');
  card.className = 'thumb-card';
  card.dataset.pageIndex = pageIndex;

  const placeholder = document.createElement('div');
  placeholder.className = 'thumb-placeholder';

  const label = document.createElement('div');
  label.className = 'thumb-label';
  label.textContent = `Page ${pageIndex + 1}`;

  const badge = document.createElement('div');
  badge.className = 'thumb-badge';

  const rotBadge = document.createElement('div');
  rotBadge.className = 'thumb-rot-badge';

  const rotateBtn = document.createElement('button');
  rotateBtn.className = 'thumb-rotate-btn';
  rotateBtn.title = 'Rotate 90°';
  rotateBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`;
  rotateBtn.addEventListener('click', e => {
    e.stopPropagation();
    rotatePage(entry, pageIndex, card, rotBadge);
  });

  card.appendChild(placeholder);
  card.appendChild(label);
  card.appendChild(badge);
  card.appendChild(rotBadge);
  card.appendChild(rotateBtn);
  card.addEventListener('click', () => togglePage(entry, pageIndex));
  return card;
}

function rotatePage(entry, pageIndex, cardEl, rotBadgeEl) {
  const pageData = entry.pages[pageIndex];
  if (!pageData) return;
  pageData.rotation = (pageData.rotation + 90) % 360;
  if (rotBadgeEl) {
    rotBadgeEl.textContent = pageData.rotation ? `${pageData.rotation}°` : '';
    rotBadgeEl.style.display = pageData.rotation ? '' : 'none';
  }
  renderQueue();
}

function toggleSelectAll(entry) {
  if (entry.pages.length === 0) return;
  const allSelected = entry.pages.every((_, i) => queue.some(q => q.fileId === entry.id && q.pageIndex === i));
  if (allSelected) {
    queue = queue.filter(q => q.fileId !== entry.id);
  } else {
    for (let i = 0; i < entry.pages.length; i++) {
      if (!queue.some(q => q.fileId === entry.id && q.pageIndex === i)) {
        queue.push({ id: crypto.randomUUID(), fileId: entry.id, fileIndex: entry.fileIndex, pageIndex: i });
      }
    }
  }
  updateThumbBadges();
  renderQueue();
}

function exportImages(entry) {
  const loaded = entry.pages.filter(p => p.canvas);
  if (loaded.length === 0) {
    showToast('Pages are still loading, please wait.', 'error');
    return;
  }
  const stem = entry.file.name.replace(/\.pdf$/i, '');
  entry.pages.forEach((pageData, i) => {
    if (!pageData.canvas) return;
    setTimeout(() => {
      pageData.canvas.toBlob(blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${stem}_page${i + 1}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
      }, 'image/png');
    }, i * 200);
  });
  showToast(`Exporting ${loaded.length} page${loaded.length !== 1 ? 's' : ''} as PNG…`, 'success');
}

function togglePage(entry, pageIndex) {
  const idx = queue.findIndex(q => q.fileId === entry.id && q.pageIndex === pageIndex);
  if (idx !== -1) {
    queue.splice(idx, 1);
  } else {
    queue.push({ id: crypto.randomUUID(), fileId: entry.id, fileIndex: entry.fileIndex, pageIndex });
  }
  updateThumbBadges();
  renderQueue();
}

function updateThumbBadges() {
  pdfPicker.querySelectorAll('.thumb-card').forEach(c => {
    c.classList.remove('selected');
    const b = c.querySelector('.thumb-badge');
    if (b) b.textContent = '';
  });
  queue.forEach((item, i) => {
    const section = pdfPicker.querySelector(`[data-file-id="${item.fileId}"]`);
    const card = section?.querySelector(`[data-page-index="${item.pageIndex}"]`);
    if (!card) return;
    card.classList.add('selected');
    const b = card.querySelector('.thumb-badge');
    if (b) b.textContent = i + 1;
  });
  // Update select-all button text
  pdfPicker.querySelectorAll('.pdf-section').forEach(section => {
    const fileId = section.dataset.fileId;
    const entry = files.find(f => f.id === fileId);
    if (!entry || entry.pages.length === 0) return;
    const allSelected = entry.pages.every((_, i) => queue.some(q => q.fileId === fileId && q.pageIndex === i));
    const btn = section.querySelector('.btn-select-all');
    if (btn) btn.textContent = allSelected ? 'Deselect All' : 'Select All';
  });
}

function removeFile(fileId) {
  queue = queue.filter(q => q.fileId !== fileId);
  files = files.filter(f => f.id !== fileId);
  files.forEach((f, i) => {
    f.fileIndex = i;
    queue.forEach(q => { if (q.fileId === f.id) q.fileIndex = i; });
  });
  pdfPicker.querySelector(`[data-file-id="${fileId}"]`)?.remove();
  if (files.length === 0) {
    pickerWrapper.style.display = 'none';
    dropZone.style.display = '';
    localStorage.removeItem('pdfMergerQueue');
    localStorage.removeItem('pdfMergerFiles');
  }
  updateThumbBadges();
  renderQueue();
}

// ── Queue ─────────────────────────────────────────────────────
function renderQueue() {
  queueCount.textContent = queue.length;
  if (queue.length === 0) {
    queueEmpty.style.display = '';
    queueList.innerHTML = '';
    saveQueueState();
    return;
  }
  queueEmpty.style.display = 'none';
  queueList.innerHTML = '';

  queue.forEach((item, idx) => {
    const entry = files.find(f => f.id === item.fileId);
    if (!entry) return;

    const li = document.createElement('li');
    li.className = 'queue-item';
    li.dataset.queueId = item.id;
    li.draggable = true;

    const handle = document.createElement('span');
    handle.className = 'queue-drag-handle';
    handle.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/></svg>`;
    li.appendChild(handle);

    const miniThumb = document.createElement('div');
    miniThumb.className = 'queue-mini-thumb';
    const pageData = entry.pages[item.pageIndex];
    if (pageData?.canvas) miniThumb.appendChild(thumbCanvas(pageData.canvas, 40));
    li.appendChild(miniThumb);

    const info = document.createElement('div');
    info.className = 'queue-item-info';
    const rotLabel = pageData?.rotation ? ` · ${pageData.rotation}°` : '';
    info.innerHTML = `<div class="queue-item-name">${escapeHtml(entry.file.name)}</div><div class="queue-item-page">Page ${item.pageIndex + 1}${rotLabel}</div>`;
    li.appendChild(info);

    const pos = document.createElement('span');
    pos.className = 'queue-item-pos';
    pos.textContent = idx + 1;
    li.appendChild(pos);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'queue-item-remove';
    removeBtn.title = 'Remove';
    removeBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    removeBtn.addEventListener('click', () => {
      queue = queue.filter(q => q.id !== item.id);
      updateThumbBadges();
      renderQueue();
    });
    li.appendChild(removeBtn);

    queueList.appendChild(li);
  });

  setupQueueDragSort();
  saveQueueState();
}

function setupQueueDragSort() {
  let dragSrc = null;
  queueList.querySelectorAll('.queue-item').forEach(item => {
    item.addEventListener('dragstart', e => {
      dragSrc = item;
      e.dataTransfer.effectAllowed = 'move';
      setTimeout(() => item.classList.add('dragging'), 0);
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      const newOrder = [...queueList.querySelectorAll('.queue-item')].map(el => el.dataset.queueId);
      queue = newOrder.map(id => queue.find(q => q.id === id)).filter(Boolean);
      dragSrc = null;
      updateThumbBadges();
      renderQueue();
    });
    item.addEventListener('dragover', e => {
      e.preventDefault();
      if (!dragSrc || dragSrc === item) return;
      const rect = item.getBoundingClientRect();
      if (e.clientY - rect.top > rect.height / 2) item.after(dragSrc);
      else item.before(dragSrc);
    });
  });
}

function thumbCanvas(src, targetHeight) {
  const ratio = targetHeight / src.height;
  const w = Math.round(src.width * ratio);
  const mini = document.createElement('canvas');
  mini.width = w;
  mini.height = targetHeight;
  mini.className = 'queue-mini-canvas';
  mini.getContext('2d').drawImage(src, 0, 0, w, targetHeight);
  return mini;
}

// ── Persistent queue ──────────────────────────────────────────
function saveQueueState() {
  try {
    if (files.length === 0) {
      localStorage.removeItem('pdfMergerQueue');
      localStorage.removeItem('pdfMergerFiles');
      return;
    }
    const filesData = files.map(f => ({
      id: f.id,
      name: f.file.name,
      size: f.file.size,
      fileIndex: f.fileIndex,
      pageCount: f.pages.length
    }));
    const queueData = queue.map(q => {
      const entry = files.find(f => f.id === q.fileId);
      return {
        fileId: q.fileId,
        pageIndex: q.pageIndex,
        rotation: entry?.pages[q.pageIndex]?.rotation ?? 0
      };
    });
    localStorage.setItem('pdfMergerFiles', JSON.stringify(filesData));
    localStorage.setItem('pdfMergerQueue', JSON.stringify(queueData));
  } catch (e) { /* quota exceeded — silently ignore */ }
}

function restoreQueueState() {
  try {
    const savedFiles = localStorage.getItem('pdfMergerFiles');
    const savedQueue = localStorage.getItem('pdfMergerQueue');
    if (!savedFiles || !savedQueue) return;

    const filesData = JSON.parse(savedFiles);
    const queueData = JSON.parse(savedQueue);
    if (!filesData.length || !queueData.length) return;

    dropZone.style.display = 'none';
    pickerWrapper.style.display = '';
    if (restoreNotice) restoreNotice.style.display = '';

    // Rebuild placeholder entries (no actual File objects)
    filesData.forEach(fd => {
      const entry = {
        file: { name: fd.name, size: fd.size },
        id: fd.id,
        fileIndex: fd.fileIndex,
        pdfDoc: null,
        pages: Array.from({ length: fd.pageCount }, () => ({ canvas: null, rotation: 0 }))
      };
      files.push(entry);

      const section = document.createElement('div');
      section.className = 'pdf-section';
      section.dataset.fileId = fd.id;
      section.innerHTML = `
        <div class="pdf-section-header">
          <div class="pdf-section-icon">PDF</div>
          <div class="pdf-section-info">
            <div class="pdf-section-name">${escapeHtml(fd.name)}</div>
            <div class="pdf-section-subtitle">${fd.pageCount} page${fd.pageCount !== 1 ? 's' : ''} · Re-upload to enable merging</div>
          </div>
          <button class="pdf-section-remove" title="Remove">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <div class="thumbs-grid" id="thumbs-${fd.id}">
          <p class="restore-hint">Re-upload this file to see thumbnails</p>
        </div>
      `;
      section.querySelector('.pdf-section-remove').addEventListener('click', () => removeFile(fd.id));
      pdfPicker.appendChild(section);
    });

    // Restore queue
    queueData.forEach(qd => {
      const fileEntry = files.find(f => f.id === qd.fileId);
      if (!fileEntry) return;
      queue.push({
        id: crypto.randomUUID(),
        fileId: qd.fileId,
        fileIndex: fileEntry.fileIndex,
        pageIndex: qd.pageIndex
      });
    });

    renderQueue();
  } catch (e) {
    // Corrupted state — clear it
    localStorage.removeItem('pdfMergerFiles');
    localStorage.removeItem('pdfMergerQueue');
  }
}

// ── Merge ─────────────────────────────────────────────────────
mergeBtn?.addEventListener('click', async () => {
  if (queue.length === 0) {
    showToast('Please select at least one page to merge.', 'error');
    return;
  }
  // Check all files are actually loaded (not just restored placeholders)
  const unloaded = queue.some(q => {
    const entry = files.find(f => f.id === q.fileId);
    return !entry?.pdfDoc;
  });
  if (unloaded) {
    showToast('Some files need to be re-uploaded before merging.', 'error');
    return;
  }

  const fd = new FormData();
  fd.append('count', files.length);
  files.forEach((entry, i) => {
    if (entry.file instanceof File) fd.append(`pdf_${i}`, entry.file);
  });
  fd.append('pages', JSON.stringify(queue.map(q => {
    const entry = files.find(f => f.id === q.fileId);
    return {
      fileIndex: q.fileIndex,
      pageIndex: q.pageIndex,
      rotation: entry?.pages[q.pageIndex]?.rotation ?? 0
    };
  })));

  setMergeLoading(true);
  try {
    const res = await fetch('/merge', { method: 'POST', body: fd });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'merged.pdf';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      showToast('PDF merged successfully!', 'success');
    } else {
      let msg = 'Merge failed. Please try again.';
      try { const d = await res.json(); msg = d.error || (d.errors?.join('\n')) || msg; } catch {}
      showToast(msg, 'error');
    }
  } catch {
    showToast('Network error. Please check your connection.', 'error');
  } finally {
    setMergeLoading(false);
  }
});

function setMergeLoading(loading) {
  if (!mergeBtn) return;
  mergeBtn.disabled = loading;
  mergeBtn.innerHTML = loading
    ? '<span class="spinner"></span> Merging…'
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M8 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M16 2h4v4"/><path d="M12 18v-6"/><path d="M9 15l3 3 3-3"/></svg> Merge PDFs`;
}

// ── Toast ─────────────────────────────────────────────────────
function showToast(message, type = 'success') {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.className = `toast toast--${type}`;
  void toast.offsetWidth;
  toast.classList.add('toast--visible');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => toast.classList.remove('toast--visible'), 4000);
}

// ── Helpers ───────────────────────────────────────────────────
function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

// ── Init ──────────────────────────────────────────────────────
restoreQueueState();
