import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/', 'index.html'],
  ['/style.css', 'style.css'],
  ['/browser-check.html', 'checks/browser.html'],
  ['/checks/browser.js', 'checks/browser.js'],
  ...['document', 'order', 'table', 'focus', 'evidence', 'workspace', 'view']
    .map((name) => [`/src/${name}.js`, `src/${name}.js`]),
  ['/src/catalog/document.js', 'src/catalog/document.js'],
  ['/src/navigation/order.js', 'src/navigation/order.js'],
  ['/src/navigation/focus.js', 'src/navigation/focus.js'],
  ['/src/table/model.js', 'src/table/model.js'],
  ['/src/review/evidence.js', 'src/review/evidence.js'],
  ['/src/review/workspace.js', 'src/review/workspace.js'],
  ['/src/workbench/view.js', 'src/workbench/view.js'],
  ['/src/catalog/structure.js', 'src/catalog/structure.js'],
  ['/src/table/diagnostics.js', 'src/table/diagnostics.js'],
  ['/src/navigation/references.js', 'src/navigation/references.js'],
  ['/src/review/notes.js', 'src/review/notes.js'],
  ['/src/review/reports.js', 'src/review/reports.js'],

  ['/src/workbench/ui.js', 'src/workbench/ui.js'],
  ['/src/workbench/structure.js', 'src/workbench/structure.js'],
  ['/src/workbench/table-view.js', 'src/workbench/table-view.js'],
  ['/src/review/import-receipt.js', 'src/review/import-receipt.js'],
  ['/src/catalog/brief.js', 'src/catalog/brief.js'],
  ['/src/workbench/notes.js', 'src/workbench/notes.js'],
  ['/src/workbench/exports.js', 'src/workbench/exports.js'],
  ['/src/catalog/passage.js', 'src/catalog/passage.js'],
  ['/src/review/checklists.js', 'src/review/checklists.js'],
  ['/src/workbench/passages.js', 'src/workbench/passages.js'],
  ['/src/workbench/checklists.js', 'src/workbench/checklists.js'],
  ['/src/navigation/dom-observations.js', 'src/navigation/dom-observations.js'],
  ['/src/workbench/dom-observations.js', 'src/workbench/dom-observations.js'],
  ['/src/review/focus-record.js', 'src/review/focus-record.js'],
  ['/src/workbench/focus-record.js', 'src/workbench/focus-record.js'],
  ['/src/review/selections.js', 'src/review/selections.js'],
  ['/src/workbench/selections.js', 'src/workbench/selections.js'],
  ['/src/catalog/compare.js', 'src/catalog/compare.js'],
  ['/src/catalog/language.js', 'src/catalog/language.js'],
  ['/src/language.js', 'src/language.js'],
  ['/src/review/language.js', 'src/review/language.js'],
  ['/src/navigation/language.js', 'src/navigation/language.js'],
  ['/src/workbench/language.js', 'src/workbench/language.js'],
  ['/src/workbench/compare.js', 'src/workbench/compare.js'],
  ['/src/workbench/device-review.js', 'src/workbench/device-review.js'],
  ['/src/workbench/desk.js', 'src/workbench/desk.js'],
  ['/src/catalog/bulletin.js', 'src/catalog/bulletin.js'],
  ['/src/workbench/bulletin.js', 'src/workbench/bulletin.js'],
  ['/src/navigation/text-path.js', 'src/navigation/text-path.js'],
  ['/src/workbench/sentence-path.js', 'src/workbench/sentence-path.js'],
  ['/src/review/typography.js', 'src/review/typography.js'],
  ['/src/workbench/typography.js', 'src/workbench/typography.js'],
  ['/src/review/contrast.js', 'src/review/contrast.js'],
  ['/src/workbench/contrast.js', 'src/workbench/contrast.js'],
  ['/src/review/overview.js', 'src/review/overview.js'],
  ['/src/workbench/overview.js', 'src/workbench/overview.js'],
]);
const mediaTypes = new Map([
  ['html', 'text/html'], ['css', 'text/css'], ['js', 'text/javascript'],
]);

const port = Number(process.env.PORT ?? 4173);
createServer(async (request, response) => {
  const asset = assets.get(new URL(request.url, 'http://localhost').pathname);
  if (!asset || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(asset ? 405 : 404).end();
    return;
  }
  try {
    const bytes = await readFile(new URL(asset, import.meta.url));
    response.writeHead(200, {
      'Content-Type': `${mediaTypes.get(asset.split('.').at(-1))}; charset=utf-8`,
      'Cache-Control': 'no-store',
    }).end(request.method === 'HEAD' ? undefined : bytes);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', function ready() {
  console.log(`ReadOrder http://127.0.0.1:${this.address().port}`);
});
