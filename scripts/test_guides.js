'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../portfolio/form');
const C = require('../portfolio/form/curves.js');
const files = require('../portfolio/form/files.js');
const window = { Curves: C };
for (const file of ['sketches', 'chair', 'butterfly', 'designs', 'guide-pens']) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file + '.js'), 'utf8'), { window });
}

const counts = { lamp: 16, flower: 1, butterfly: 3, chair: 3, vase: 3, koi: 4 };
const flatten = steps => steps.flatMap(step => step.strokes);

// Pens are per gesture. Exercise the narrowest and widest tools on a
// curved path, and compare two profiles with the same average offset.
async function checkPens(key, design) {
    const P = window.guidePens;
    const trail = direction => Array.from({length: 113}, (_, i) => {
        const t = i / 112;
        return [direction * .35 * Math.sin(2 * Math.PI * t), 0, .8 + .4 * t];
    });
    function draw(style, width, sign) {
        const steps = design.make();
        const moves = [];
        for (const [i, step] of steps.entries()) {
            const pick = P.suggest(key, i, moves);
            assert.ok(P.valid(pick), key + ' needs a suggested brush');
            const brush = style ? { style, ink: 'jade', width } : pick;
            const move = { dx: 0, dy: 0, brush, trail: trail(sign) };
            assert.ok(P.validTrail(move.trail));
            step.materials = step.strokes.map(stroke => stroke.ink);
            P.apply(key, i, step, move, moves, 0);
            moves.push(move);
            assert.ok(step.strokes.some(s => s.ink === brush.ink && s.style === brush.style),
                key + ' lost the chosen tool on step ' + (i + 1));
        }
        const all = flatten(steps);
        assert.ok(files.withinBudget(all));
        files.parse(files.documentOf(all));
        return steps;
    }
    assert.equal(P.labels[key].length, design.count);
    const normal = draw(null, 0, 1);
    if (key === 'lamp') {
        const camera = C.camera(...design.to, [0, 0, 0], 80, 512, 512);
        const arm = normal[6].strokes[0];
        const middle = camera.project(arm.points[Math.floor(arm.points.length / 2)]);
        assert.equal(P.hit(normal, camera, middle[0], middle[1], 8), 6);
        assert.equal(P.hit(normal, camera, -200, -200, 8), -1);
    }
    const recorded = flatten(normal);
    const file = await files.read(files.glb(recorded));
    assert.deepEqual(JSON.parse(JSON.stringify(files.documentOf(recorded))), files.documentOf(file.strokes));
    for (const style of ['wire', 'ink', 'ribbon']) {
        const a = draw(style, 3, 1);
        const b = draw(style, 64, 1);
        const c = draw(style, 3, -1);
        for (let i = 0; i < a.length; ++i) {
            const samples = step => step.strokes.flatMap(s => s.points);
            const widths = step => samples(step).map(p => p[3]);
            assert.notDeepEqual(widths(a[i]), widths(b[i]), key + ' ignores width on step ' + (i + 1));
            assert.notDeepEqual(samples(a[i]), samples(c[i]), key + ' ignores the shape of the swipe on step ' + (i + 1));
        }
    }
}

async function check() {
    assert.equal(window.guidePens.valid({ style: 'ink', width: -1, ink: 'jade' }), false);
    assert.equal(window.guidePens.validTrail([[0, 0, 1], [0, 0, NaN]], 1), false);
    const guides = window.formDesigns;
    assert.deepEqual(Object.keys(guides), Object.keys(counts));
    for (const [key, design] of Object.entries(guides)) {
        const cover = fs.readFileSync(path.join(root, 'guide-' + key + '.webp'));
        assert.equal(cover.toString('ascii', 8, 12), 'WEBP');
        await checkPens(key, design);
        const steps = design.make();
        assert.equal(steps.length, counts[key], key);
        assert.equal(design.count, steps.length, key + ' advertised step count');
        if (key === 'lamp') {
            // A small gesture may only add the part it names. In particular
            // the first ridge must exist before the user can repeat it.
            const chapters = ['Base', 'Switch', 'Arm', 'Shade', 'Light'];
            assert.deepEqual([...new Set(steps.map(step => step.chapter))], chapters);
            const base = flatten(steps.slice(0, 3));
            assert.ok(base.every(s => s.points.every(p => p[1] < -1.7)));
            assert.ok(steps.slice(0, 12).every(step => step.strokes.length <= 5));
            assert.equal(steps[11].strokes.length, 1);
            assert.equal(steps[12].grow, 'repeat');
            assert.equal(steps[12].strokes.length, 83);
            assert.equal(steps.at(-1).strokes[0].ink, 'pearl');
            assert.ok(steps.every(s => s.view && s.view.span > 0));
        }
        const camera = C.camera(...design.from, [0, 0, 0], 1, 0, 0);
        for (const [i, step] of steps.entries()) {
            const label = key + ' step ' + (i + 1);
            assert.ok(step.title && step.hint && step.strokes.length, label);
            const v = step.view;
            const frame = v ? C.camera(v.yaw, v.pitch, v.aim, 1 / v.span, 0, 0) : camera;
            const points = step.line.map(p => frame.project(p).slice(0, 2));
            assert.ok(points.length >= 2 && points.flat().every(Number.isFinite), label);
            const distance = points.slice(1).reduce((sum, [x, y], j) =>
                sum + Math.hypot(x - points[j][0], y - points[j][1]), 0);
            assert.ok(distance > (v ? .22 : .1), label + ' has no traceable path');
            const adjust = steps.map((_, j) => ({ dx: +(i === j), dy: +(i === j) }));
            const changed = design.make(adjust);
            assert.notEqual(JSON.stringify(changed[i].strokes), JSON.stringify(step.strokes),
                label + ' does not respond to the stroke');
        }

        // Exercise both limits of each adjustment and every colorway. All
        // combinations must remain editable in the existing drawing format.
        const finishes = new Set();
        for (let i = 0; i < design.choices.length; ++i) {
            const strokes = flatten(design.make([], i));
            finishes.add(strokes.map(s => s.ink).join());
            for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
                const parts = design.make(steps.map(() => ({ dx, dy })), i);
                const adjusted = flatten(parts);
                assert.ok(files.withinBudget(adjusted));
                files.parse(files.documentOf(adjusted));
            }
        }
        assert.equal(finishes.size, 4, key + ' needs four distinct finishes');
        const strokes = flatten(steps);
        const [yaw, pitch] = design.to;
        const pose = { yaw, pitch, aim: [0, 0, 0], span: 10, aspect: 1.5 };
        const file = files.glb(strokes, pose);
        const result = await files.read(file);
        assert.deepEqual(result.camera, pose);
        assert.equal(JSON.stringify(files.documentOf(result.strokes)), JSON.stringify(files.documentOf(strokes)));
        // Check the geometry a standard glTF viewer actually receives too.
        const data = await file.arrayBuffer();
        const n = new DataView(data).getUint32(12, true);
        const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, n)));
        const primitive = meta.meshes[0].primitives[0];
        for (const a of Object.values(primitive.attributes)) {
            const view = meta.bufferViews[meta.accessors[a].bufferView];
            const values = new Float32Array(data, 28 + n + view.byteOffset, view.byteLength / 4);
            assert.ok(values.length && values.every(Number.isFinite), key + ' invalid mesh');
        }
        const view = meta.bufferViews[meta.accessors[primitive.indices].bufferView];
        const indices = new Uint32Array(data, 28 + n + view.byteOffset, view.byteLength / 4);
        assert.ok(indices.length && indices.length % 3 === 0);
        assert.ok(indices.every(i => i < meta.accessors[primitive.attributes.POSITION].count));
    }
    console.log('PASS: 6 designs, 30 hand-responsive paths, 3 brushes, 24 finishes, shape limits and editable GLBs.');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
