import test from 'node:test';
import assert from 'node:assert/strict';
import { readingStops } from './readingCamera.js';

test('reading camera covers the measured copy, without yaw, gaps or dead stops', () => {
    for (const [width, height] of [[320,568], [390,780], [844,390], [1366,768]]) {
        for (const length of [2, 12, 26]) {
            const poses = readingStops({ width, height, length, start: 8 });
            const scale = height / (2 * (poses[0].pos.y - .01) * Math.tan(poses[0].fov * Math.PI / 360));
            assert.ok(6.5 * scale <= width - 75);
            assert.ok((8 - poses[0].look.z) * scale + height / 2 >= 119);
            assert.ok((8 + length - poses.at(-1).look.z) * scale + height / 2 <= height - 102);
            for (const [i, pose] of poses.entries()) {
                assert.equal(pose.pos.x, 0);
                assert.equal(pose.look.x, 0);
                if (i) {
                    const step = (pose.look.z - poses[i-1].look.z) * scale;
                    assert.ok(step > 0 && step < height - 222);
                }
            }
            if (length === 2) assert.equal(poses.length, 1);
        }
    }
});
