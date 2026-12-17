import Alert from '@/components/dsfr/Alert';
import { dismiss, getToasts, subscribe } from '@/components/dsfr/Toaster/notify';
import React, { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import classes from './index.module.scss';

/**
 * DSFR has no toast: small stack of DSFR alerts in the top right corner. It is a manual popover, so it is
 * drawn in the top layer, over a DSFR modal (a <dialog> opened with showModal) still open or opened after it.
 */
const Component: React.FC = () => {
    const items = useSyncExternalStore(subscribe, getToasts);
    const ref = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const region = ref.current;
        if (!region || typeof region.showPopover !== 'function') {
            return;
        }
        if (region.matches(':popover-open')) {
            region.hidePopover();
        }
        if (items.length) {
            // shown again on every change, so it stays above a modal opened in between
            region.showPopover();
        }
    }, [items]);

    return (
        <div
            ref={ref}
            // not in the React 18 types yet
            {...({ popover: 'manual' } as React.HTMLAttributes<HTMLDivElement>)}
            className={classes.region}
            aria-live="polite"
            aria-relevant="additions"
        >
            {items.map((toast) => (
                <Alert
                    key={toast.id}
                    type={toast.type}
                    title={toast.title}
                    titleAs="p"
                    className={classes.toast}
                    onClose={() => dismiss(toast.id)}
                >
                    {toast.message ? <p>{toast.message}</p> : null}
                </Alert>
            ))}
        </div>
    );
};

export default Component;
