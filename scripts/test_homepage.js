'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.match(html, /<h1 id="name">Kishore<br>\s*Pagidi/);
assert.match(html, /I build AI tools for mechanical engineers/);
assert.match(html, /<noscript><img src="portfolio\/arm\/solid\.webp"/);
assert.equal((html.match(/id="impact"/g) || []).length, 1);
assert.ok(!html.includes('<section class="impact'));
for (const id of ['robotics', 'survey', 'guard-case', 'road-case', 'patents']) {
    assert.ok(html.includes('id="' + id + '"'), 'Missing research entry ' + id);
}
assert.ok(html.includes('href="engineering-vision-atlas/"'));
assert.ok(html.includes('href="assets/Kishore_Resume.pdf"'));
for (const file of ['ImageCaptioning.html', 'styletransfer.html', 'tsr.html', 'intrinsic.html']) {
    assert.ok(!html.includes(`href="${file}"`));
    assert.ok(fs.readFileSync(path.join(root, 'projects.html'), 'utf8').includes(`href="${file}"`));
}
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(ids.length, new Set(ids).size, 'No duplicate homepage IDs');
for (const match of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(ids.includes(match[1]), `Missing homepage anchor ${match[1]}`);
}
for (const legacy of ['about', 'speaking', 'research', 'writing', 'projects', 'contact', 'work', 'impact']) {
    assert.ok(ids.includes(legacy), 'Missing public anchor ' + legacy);
}
const launches = [...html.matchAll(/data-launch="([^"]+)"/g)].map(m => m[1]);
assert.equal(launches.length, 12);
assert.equal(new Set(launches).size, 12, 'The project index must list distinct projects');
const demos = [...html.matchAll(/<a [^>]*data-demo="([^"]+)"[^>]*>/g)];
assert.equal(demos.length, 8);
assert.equal(launches[0], 'loftbrush', 'Open the index with the featured sketchbook');
assert.equal(demos[0][1], 'loftbrush');
assert.ok(html.indexOf('id="loftbrush"') < html.indexOf('id="impact"'));
assert.match(fs.readFileSync(path.join(root,'Formwork.html'), 'utf8'), /http-equiv="refresh" content="0; url=loftbrush\/"/);
for (const [, name] of demos) assert.ok(launches.includes(name), 'Missing project in index ' + name);
for (const key of launches) {
    assert.ok(ids.includes(key) || demos.some(([, name]) => name === key), 'Unrecognized project ' + key);
}
for (const [anchor] of demos) {
    const target = /href="([^"]+)"/.exec(anchor)[1];
    const demo = fs.readFileSync(path.join(root, target, target.endsWith('/') ? 'index.html' : ''), 'utf8');
    assert.ok(demo.includes('portfolio/site/project.js'), 'Must support Back and Escape ' + target);
    assert.ok(demo.includes('data-home'), 'Expected a link back to the portfolio ' + target);
}
const motion = fs.readFileSync(path.join(root, 'portfolio/site/chapters.css'), 'utf8');
assert.match(motion, /prefers-reduced-motion:\s*reduce[^}]*transition:none!important;animation:none!important/);
// The article and project archives still carry the original site script.
const app = fs.readFileSync(path.join(root, 'assets/js/app.js'), 'utf8');
const start = app.indexOf('function initTypingEffect()');
const end = app.indexOf('    // =========================================================================', start);
let scheduled = 0;
const element = { textContent: 'engineering workflows.', style: {} };
vm.runInNewContext(app.slice(start, end) + '\ninitTypingEffect();', {
    document: { querySelector: () => element },
    window: { matchMedia: () => ({ matches: true }) },
    setInterval: () => scheduled++, setTimeout: () => scheduled++,
});
assert.equal(scheduled, 0, 'Reduced motion must not start typing or blinking timers');
assert.equal(element.textContent, 'engineering workflows.');
console.log('PASS: headline fallback, reduced motion, legacy anchors, twelve project routes, standalone demos and archives.');
