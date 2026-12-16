// The site's own Field Guide styles leave the shared family bar alone: the teal bar and its text come from /family/ only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('site/assets/guide.css', 'utf8');
test('guide.css does not restyle or rewrite the family bar', () => {
  assert.doesNotMatch(css, /\.health-sites/);
  assert.doesNotMatch(css, /content:\s*"[^"]*[A-Za-z][^"]*"/, "no generated words in the site styles");
});
test('the home page lists each footer and credit link once, in its own item', () => {
  const page = readFileSync('site/index.html', 'utf8');
  assert.doesNotMatch(page, /<li><a href="\/runs\/">All runs<\/a>\s*<a/);
});
