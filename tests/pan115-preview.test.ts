import { test } from 'bun:test';
import assert from 'node:assert/strict';

import { getBrowserPreviewContentType } from '../src/modules/pan115/utils/file-preview.js';

test('classifies browser-previewable and downloadable 115 files', () => {
  assert.equal(getBrowserPreviewContentType('notes.txt'), 'text/plain; charset=utf-8');
  assert.equal(getBrowserPreviewContentType('data.json'), 'text/plain; charset=utf-8');
  assert.equal(getBrowserPreviewContentType('page.html'), 'text/plain; charset=utf-8');
  assert.equal(getBrowserPreviewContentType('photo.png'), 'image/png');
  assert.equal(getBrowserPreviewContentType('manual.pdf'), 'application/pdf');

  assert.equal(getBrowserPreviewContentType('movie.mp4'), undefined);
  assert.equal(getBrowserPreviewContentType('archive.zip'), undefined);
  assert.equal(getBrowserPreviewContentType('document.docx'), undefined);
  assert.equal(getBrowserPreviewContentType('unknown.parquet'), undefined);
});
