import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectLabels } from './projectLabels.js';

test('project gaps stay at the Aurora reference across aspect ratios, font fits and depths', () => {
    const camera = { pos:{ y:3, z:7 }, look:{ y:2.6, z:-10.7 }, fov:56 };
    const angle = Math.atan2(-.4, 17.7);
    const y = (height, z) => Math.tan(Math.atan2(height - .4, 7 - z) - angle) / (2*Math.tan(28*Math.PI/180));
    const label = (z,h,scale) => ({ ready:true, object:{
        position:{ z }, scale:{y:scale}, textRenderInfo:{visibleBounds:[0,-h*.47,1,h*.53]},
    }});
    for (const [top,fit] of [[1.58,1],[1.24,.8],[.92,1],[1.42,.71]]) {
        const a=label(-1.55,.52,fit), b=label(-3,.18,fit);
        projectLabels(a,b,top,camera);
        const edge = (mesh,i) => y(mesh.position.y+mesh.textRenderInfo.visibleBounds[i]*fit,mesh.position.z);
        assert.ok(Math.abs(edge(a.object,1)-edge(b.object,3)-.014)<1e-6);
        assert.ok(Math.abs(edge(b.object,1)-y(top,0)-.031)<1e-6);
    }
});
