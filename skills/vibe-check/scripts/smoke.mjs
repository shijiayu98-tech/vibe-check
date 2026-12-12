// Run after npm start in the skill directory. Only uses the built-in board.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { sample } from './session.mjs';

const read=async path=>JSON.parse(await readFile(path,'utf8'));
const normal=await read('out/report.json');
assert.equal(normal.passed,22);
assert.equal(normal.total,normal.passed);
const wrong=[...sample.slice(0,-1),{...sample.at(-1),text:'3 of 3 done'},{action:'reload'}];
await writeFile('out/mismatch.json',JSON.stringify(wrong,null,2));
const test=spawnSync(process.execPath,['scripts/run.mjs','sample','out/mismatch.json','out/failure'],
  {encoding:'utf8',timeout:60000});
assert.equal(test.status,1,test.stderr);
const fail=await read('out/failure/report.json');
assert.equal(fail.total-fail.passed,2);
assert.equal(fail.results.length,2);
for(const r of fail.results){
  assert.equal(r.failure.step,6);
  assert.equal(r.failure.expected,'3 of 3 done');
  assert.equal(r.failure.actual,'2 of 3 done');
  assert.equal(r.skipped,1);
}
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined});
try {
  const page=await browser.newPage({viewport:{width:1180,height:840}});
  await page.goto(pathToFileURL('out/failure/report.html').href);
  assert.equal(await page.locator('.problem').count(),2);
  assert.equal(await page.locator('.shots img').evaluateAll(imgs=>imgs.every(i=>i.src.startsWith('data:image/png')&&i.naturalWidth)),true);
  await page.locator('label[for="Desktop1"]').click();
  assert.ok(await page.locator('article').first().locator('img').first().isVisible());
  assert.ok(await page.locator('article').last().locator('img').last().isVisible());
  await page.screenshot({path:'out/comparison.png'});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('Verified 22 passing checks, two expected failures, skip counts and report controls.');
} finally {await browser.close()}
