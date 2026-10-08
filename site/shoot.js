#!/usr/bin/env node
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build } from './build.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'sc-shoot-'));
try {
  build(out);
  mkdirSync(join(here, 'img'), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('file://' + join(out, 'example/index.html'));
  await page.screenshot({ path: join(here, 'img/example.png') });
  await browser.close();
  console.log('site/img/example.png');
} finally { rmSync(out, { recursive: true, force: true }); }
