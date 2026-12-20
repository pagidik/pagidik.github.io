'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const text = file => fs.readFileSync(path.join(root, file), 'utf8');
const window = { Curves: require('../portfolio/form/curves.js') };
const files = require('../portfolio/form/files.js');
vm.runInNewContext(text('portfolio/form/sketches.js'), { window });
const home = text('index.html');
const studio = text('loftbrush/index.html');

async function check() {
    // All three models share one URL, fetched only on intent on the home page.
    const shared = /<script[^>]*src="(?:\.\.\/)?(portfolio\/arm\/arm\.js[^"]*)"/;
    const engine = home.match(/data-engine="([^"]+)"/)?.[1];
    assert.doesNotMatch(home, shared);
    assert.match(home, /src="portfolio\/cad\/plate\.js/);
    assert.doesNotMatch(home, /src="portfolio\/(?:form\/(?:curves|stage|sketches)|site\/(?:atlas|sketch))\.js/);
    assert.ok(engine);
    assert.equal(studio.match(shared)?.[1], engine);
    assert.match(home, /href="loftbrush\/" data-demo="loftbrush"/);
    assert.match(text('portfolio/site/site.js'), /view-formwork/);
    assert.match(text('portfolio/form/studio.js'), /kp\.formwork\.space\.1/);
    assert.ok(!home.includes('Formwork') && !studio.includes('Formwork'));

    const koi = window.studies.koi;
    const pose = text('portfolio/site/spotlight.js').match(/koi=\{yaw:([^,]+),pitch:([^}]+)\}/);
    assert.equal(+pose[1], koi.yaw);
    assert.equal(+pose[2], koi.pitch);
    const strokes = koi.make();
    assert.ok(home.includes('<span>' + strokes.length + ' strokes</span>'));
    const camera = { yaw: koi.yaw, pitch: koi.pitch, aim: [0, 0, 0], span: 10, aspect: 1.5 };
    const file = files.glb(strokes, camera);
    const length = new DataView(await file.slice(12, 16).arrayBuffer()).getUint32(0, true);
    const metadata = JSON.parse(await file.slice(20, 20 + length).text());
    assert.equal(metadata.asset.generator, 'Loftbrush');
    assert.equal(metadata.nodes[0].name, 'Loftbrush');
    assert.equal(metadata.extras.formwork.strokes.length, strokes.length);
    const loaded = await files.read(file);
    assert.deepEqual(loaded.strokes, metadata.extras.formwork.strokes);
    assert.equal(JSON.stringify(files.documentOf(loaded.strokes)), JSON.stringify(files.documentOf(strokes)));
    assert.deepEqual(loaded.camera, camera);
    // Older files can be missing the viewport aspect ratio.
    const { aspect, ...legacy } = camera;
    assert.deepEqual(files.readCamera(legacy), legacy);
    console.log('PASS: shared renderer, old bookmarks and draft key, koi stroke count and editable GLB round trip.');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
