import koto from './koto-e103e04a35e1.bin?url';
import veiled from './veiled-4aca9d573111.bin?url';
import oud from './oud-0ca589d1a9b2.bin?url';
import dub from './dub-42f2c8ece092.bin?url';

const profiles = {
    e103e04a35e1: koto, '4aca9d573111': veiled,
    '0ca589d1a9b2': oud, '42f2c8ece092': dub,
};

// A changed master should still play without inheriting the old dynamics.
export async function profile(url) {
    const asset = profiles[url.match(/-([\da-f]{12})\.mp3(?:[?#]|$)/)?.[1]];
    if (!asset) return null;
    try {
        const response = await fetch(asset);
        return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
    } catch {
        return null;
    }
}
