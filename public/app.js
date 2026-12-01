const fileInput = document.querySelector('#file-input');
const chooseFileButton = document.querySelector('#choose-file');
const removeFileButton = document.querySelector('#remove-file');
const convertButton = document.querySelector('#convert-button');
const dropzone = document.querySelector('#dropzone');
const fileRow = document.querySelector('#file-row');
const fileName = document.querySelector('#file-name');
const fileSize = document.querySelector('#file-size');
const status = document.querySelector('#status');
const details = document.querySelector('#details');

let selectedFile = null;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} مگابایت`;
}

function setStatus(message, kind = '') {
  status.textContent = message;
  status.dataset.kind = kind;
}

function clearSelection() {
  selectedFile = null;
  fileInput.value = '';
  fileRow.hidden = true;
  convertButton.disabled = true;
  details.hidden = true;
  details.replaceChildren();
  setStatus('');
}

function selectFile(file) {
  if (!file) return;

  const allowedExtension = /\.(drawio|xml)$/i.test(file.name);
  if (!allowedExtension) {
    clearSelection();
    setStatus('فقط فایل‌های .drawio و .xml پشتیبانی می‌شوند.', 'error');
    return;
  }

  if (file.size === 0 || file.size > 25 * 1024 * 1024) {
    clearSelection();
    setStatus(file.size === 0 ? 'فایل خالی است.' : 'حجم فایل باید حداکثر ۲۵ مگابایت باشد.', 'error');
    return;
  }

  selectedFile = file;
  fileName.textContent = file.name;
  fileSize.textContent = formatBytes(file.size);
  fileRow.hidden = false;
  convertButton.disabled = false;
  details.hidden = true;
  details.replaceChildren();
  setStatus('');
}

function decodeHeaderJson(value) {
  if (!value) return [];

  try {
    const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return [];
  }
}

function readDownloadName(response) {
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/i);

  if (!match) return 'diagram.vsdx';

  try {
    return decodeURIComponent(match[1]);
  } catch {
    return 'diagram.vsdx';
  }
}

function showSummary(summary, warnings) {
  details.replaceChildren();
  const totalShapes = summary?.shapes ?? 0;
  const totalConnectors = summary?.connectors ?? 0;
  const pageCount = Array.isArray(summary?.pages) ? summary.pages.length : summary?.pages ?? 0;
  const summaryLine = document.createElement('p');
  summaryLine.textContent = `خروجی شامل ${pageCount} صفحه، ${totalShapes} شکل و ${totalConnectors} اتصال است.`;
  details.append(summaryLine);

  if (warnings.length > 0) {
    const heading = document.createElement('p');
    heading.textContent = 'این موارد ممکن است در خروجی دقیقاً مثل draw.io نمایش داده نشوند:';
    const list = document.createElement('ul');

    for (const warning of warnings) {
      const item = document.createElement('li');
      item.textContent = warning;
      list.append(item);
    }

    details.append(heading, list);
  }

  details.hidden = false;
}

async function convertSelectedFile() {
  if (!selectedFile) return;

  convertButton.disabled = true;
  chooseFileButton.disabled = true;
  removeFileButton.disabled = true;
  setStatus('در حال تبدیل…', 'busy');
  details.hidden = true;

  try {
    const response = await fetch('/convert', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/xml',
        'X-Visaw-Filename': encodeURIComponent(selectedFile.name),
      },
      body: selectedFile,
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error ?? 'تبدیل فایل انجام نشد.');
    }

    const summary = decodeHeaderJson(response.headers.get('X-Visaw-Summary'));
    const warnings = decodeHeaderJson(response.headers.get('X-Visaw-Warnings'));
    const output = await response.blob();
    const downloadUrl = URL.createObjectURL(output);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = readDownloadName(response);
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(downloadUrl);

    showSummary(summary, warnings);
    setStatus('تبدیل تمام شد؛ دانلود خروجی شروع شد.', 'success');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'تبدیل فایل انجام نشد.', 'error');
  } finally {
    convertButton.disabled = !selectedFile;
    chooseFileButton.disabled = false;
    removeFileButton.disabled = false;
  }
}

chooseFileButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => selectFile(fileInput.files?.[0]));
removeFileButton.addEventListener('click', clearSelection);
convertButton.addEventListener('click', convertSelectedFile);

dropzone.addEventListener('click', (event) => {
  if (event.target !== chooseFileButton) fileInput.click();
});
for (const eventName of ['dragenter', 'dragover']) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add('is-over');
  });
}

for (const eventName of ['dragleave', 'drop']) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove('is-over');
  });
}

dropzone.addEventListener('drop', (event) => selectFile(event.dataTransfer?.files?.[0]));
