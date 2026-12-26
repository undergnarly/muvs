import React, {useEffect, useLayoutEffect, useRef} from 'react';
import {X} from 'lucide-react';

export default function Modal({title, children, close, lock, dirty, className=''}) {
    const dialog = useRef(null);
    useLayoutEffect(() => {
        const el = dialog.current;
        el.showModal();
        lock(true);
        return () => { el.close(); lock(false); };
    }, [lock]);
    useEffect(() => {
        if (!dirty) return;
        const warn = e => { e.preventDefault(); e.returnValue = true; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
    return <dialog className={'ly-modal '+className} aria-label={title} ref={dialog}
        onCancel={e => {e.preventDefault(); e.stopPropagation(); close();}}>
        <div className="ly-bar"><h2>{title}</h2>
            <button className="ly-icon" aria-label="Закрыть" onClick={close}><X/></button>
        </div>{children}
    </dialog>;
}
