import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { drawioToVsdx, inspectVsdx } from 'vsdx-kit';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 4173;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const port = Number(process.env.VISAW_PORT ?? DEFAULT_PORT);

if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('VISAW_PORT must be an integer from 1024 to 65535.');
}

const sharedHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

function sendJson(response, status, payload) {
  response.writeHead(status, {
    ...sharedHeaders,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  });
  response.end(JSON.stringify(payload));
}

function safeOutputName(rawName) {
  let name = 'diagram';

  try {
    name = decodeURIComponent(rawName ?? '');
  } catch {
    // Keep the safe default if a malformed filename arrives.
  }

  name = name
    .replace(/^.*[\\/]/, '')
    .replace(/\.(drawio|xml)$/i, '')
    .replace(/[\x00-\x1f<>:"/\\|?*]/g, '-')
    .trim()
    .slice(0, 120);

  return `${name || 'diagram'}.vsdx`;
}

async function readDiagramBody(request) {
  const declaredLength = Number(request.headers['content-length'] ?? 0);

  if (declaredLength > MAX_FILE_BYTES) {
    return { error: 'حجم فایل از سقف ۲۵ مگابایت بیشتر است.', status: 413 };
  }

  const chunks = [];
  let totalBytes = 0;
  let tooLarge = false;

  for await (const chunk of request) {
    totalBytes += chunk.length;

    if (totalBytes > MAX_FILE_BYTES) {
      tooLarge = true;
    } else if (!tooLarge) {
      chunks.push(chunk);
    }
  }

  if (tooLarge) {
    return { error: 'حجم فایل از سقف ۲۵ مگابایت بیشتر است.', status: 413 };
  }

  if (totalBytes === 0) {
    return { error: 'فایل خالی است.', status: 400 };
  }

  try {
    return { xml: new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)) };
  } catch {
    return { error: 'محتوای فایل باید متن UTF-8 معتبر باشد.', status: 400 };
  }
}

async function convertDiagram(request, response) {
  if (request.headers.host !== `${HOST}:${port}` || request.headers.origin !== `http://${HOST}:${port}`) {
    sendJson(response, 403, { error: 'درخواست از مبدأ مجاز ارسال نشده است.' });
    return;
  }

  const contentType = String(request.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase();
  const allowedTypes = new Set(['application/xml', 'text/xml', 'text/plain', 'application/octet-stream']);

  if (!allowedTypes.has(contentType)) {
    sendJson(response, 415, { error: 'نوع فایل ارسالی پشتیبانی نمی‌شود.' });
    return;
  }

  const body = await readDiagramBody(request);

  if (body.error) {
    sendJson(response, body.status, { error: body.error });
    return;
  }

  const warnings = [];

  try {
    const output = await drawioToVsdx(body.xml, { onWarning: (warning) => warnings.push(warning) });
    const inspection = await inspectVsdx(output);
    const summary = {
      pages: inspection.pages.length,
      shapes: inspection.shapes,
      connectors: inspection.connectors,
    };
    const visibleWarnings = warnings.slice(0, 10).map((warning) => String(warning).slice(0, 300));

    if (warnings.length > visibleWarnings.length) {
      visibleWarnings.push(`${warnings.length - visibleWarnings.length} هشدار دیگر هم ثبت شد.`);
    }

    const fileName = safeOutputName(request.headers['x-visaw-filename']);

    response.writeHead(200, {
      ...sharedHeaders,
      'Content-Type': 'application/vnd.visio',
      'Content-Length': output.byteLength,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'X-Visaw-Summary': Buffer.from(JSON.stringify(summary)).toString('base64url'),
      'X-Visaw-Warnings': Buffer.from(JSON.stringify(visibleWarnings)).toString('base64url'),
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    });
    response.end(Buffer.from(output));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'تبدیل فایل انجام نشد.';
    sendJson(response, 422, { error: `تبدیل انجام نشد: ${message}` });
  }
}

const server = createServer(async (request, response) => {
  try {
    if (request.method === 'GET' && request.url === '/') {
      const html = await readFile(join(publicDir, 'index.html'));
      response.writeHead(200, {
        ...sharedHeaders,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      });
      response.end(html);
      return;
    }

    if (request.method === 'GET' && request.url === '/app.css') {
      const css = await readFile(join(publicDir, 'app.css'));
      response.writeHead(200, { ...sharedHeaders, 'Content-Type': 'text/css; charset=utf-8' });
      response.end(css);
      return;
    }

    if (request.method === 'GET' && request.url === '/app.js') {
      const javascript = await readFile(join(publicDir, 'app.js'));
      response.writeHead(200, { ...sharedHeaders, 'Content-Type': 'text/javascript; charset=utf-8' });
      response.end(javascript);
      return;
    }

    if (request.method === 'POST' && request.url === '/convert') {
      await convertDiagram(request, response);
      return;
    }

    sendJson(response, 404, { error: 'مسیر پیدا نشد.' });
  } catch {
    if (!response.headersSent) {
      sendJson(response, 500, { error: 'خطای داخلی در برنامه رخ داد.' });
    } else {
      response.destroy();
    }
  }
});

server.requestTimeout = 30_000;
server.headersTimeout = 10_000;
server.listen(port, HOST, () => {
  console.log(`Visaw آماده است: http://${HOST}:${port}`);
  console.log('فایل‌ها فقط روی همین دستگاه پردازش می‌شوند. برای بستن برنامه Ctrl+C را بزنید.');
});
