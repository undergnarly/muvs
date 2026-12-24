import { useEffect, useId, useState } from 'react';
import { observeGlass } from '../../utils/observeGlass';

export function useAlbumGlassRefraction(panelRef, hasAudio, variant) {
    const reactId = useId();
    const id = `ap-glass-${reactId.replace(/[^a-z0-9_-]/gi, '')}`;
    const [map, setMap] = useState(null);

    useEffect(() => {
        if (hasAudio) return observeGlass(panelRef.current, data => setMap({ ...data, variant }));
    }, [panelRef, hasAudio, variant]);

    return map?.variant === variant ? { ...map, id } : null;
}
