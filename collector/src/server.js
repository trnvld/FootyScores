import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { parseTeamFormations } from './formation-parser.js';
import { validateFormationRequest } from './request-validation.js';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 4318;
const MAX_BODY_BYTES = 64 * 1024;
const ALLOWED_ORIGINS = new Set([
  'http://localhost:4200',
  'http://127.0.0.1:4200',
]);

let collectionActive = false;

function sendJson(request, response, status, payload) {
  const origin = request.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
  }
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > MAX_BODY_BYTES) {
      throw new Error('Request body exceeds the allowed size');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON request body: ${message}`);
  }
}

async function collectEntry(page, entry) {
  const response = await page.goto(entry.detailUrl, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  if (!response?.ok()) {
    throw new Error(`Official detail page returned HTTP ${response?.status() ?? 'no response'}`);
  }

  await page.getByRole('tab', { name: 'Start List', exact: true }).click();
  await page.waitForSelector('.tab-pane.active.show .formation-text', { timeout: 20000 });
  const activePane = page.locator('.tab-pane.active.show');
  if ((await activePane.count()) !== 1) {
    throw new Error('Expected exactly one active Start List panel');
  }

  const tabText = await activePane.innerText();
  const labels = await activePane.locator('.formation-text').allTextContents();
  const formations = parseTeamFormations(
    entry.teams.map((team) => team.name),
    tabText,
    labels,
  );

  return {
    eventUnitCode: entry.eventUnitCode,
    teams: formations.map((item, index) => ({
      code: entry.teams[index].code,
      name: item.name,
      formation: item.formation,
    })),
  };
}

async function collect(entries) {
  const browser = await chromium.launch({ headless: false });
  try {
    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(60000);
    page.setDefaultTimeout(20000);
    const results = [];
    const errors = [];

    for (const entry of entries) {
      try {
        results.push(await collectEntry(page, entry));
      } catch (error) {
        errors.push({
          eventUnitCode: entry.eventUnitCode,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return { results, errors };
  } finally {
    await browser.close();
  }
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    sendJson(request, response, 403, { error: 'Origin is not allowed' });
    return;
  }

  const url = new URL(request.url ?? '/', `http://${HOST}`);
  if (request.method === 'OPTIONS' && url.pathname === '/api/formations') {
    response.setHeader('Access-Control-Allow-Origin', origin ?? 'null');
    response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    response.setHeader('Vary', 'Origin');
    response.writeHead(204);
    response.end();
    return;
  }
  if (request.method !== 'POST' || url.pathname !== '/api/formations') {
    sendJson(request, response, 404, { error: 'Not found' });
    return;
  }
  if (collectionActive) {
    sendJson(request, response, 409, { error: 'A formation collection is already running' });
    return;
  }

  let entries;
  try {
    entries = validateFormationRequest(await readJsonBody(request));
  } catch (error) {
    sendJson(request, response, 400, {
      error: error instanceof Error ? error.message : String(error),
    });
    return;
  }

  collectionActive = true;
  try {
    sendJson(request, response, 200, await collect(entries));
  } catch (error) {
    sendJson(request, response, 503, {
      error: `Unable to start headed Playwright collector: ${error instanceof Error ? error.message : String(error)}`,
    });
  } finally {
    collectionActive = false;
  }
});

const port = Number(process.env['PORT'] ?? DEFAULT_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid collector port: ${process.env['PORT']}`);
}

server.listen(port, HOST, () => {
  console.log(`FootyScores formation collector listening at http://${HOST}:${port}`);
});
