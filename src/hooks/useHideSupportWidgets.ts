import { useEffect } from 'react';

const BODY_CLASS = 'support-widgets-covered';

/**
 * Hides the Brevo chat and Sentry report buttons while the view is mounted: both float over the bottom right
 * corner, where a view with a bottom action bar or a full-height pane keeps its own controls.
 */
export const useHideSupportWidgets = () => {
    useEffect(() => {
        document.body.classList.add(BODY_CLASS);
        return () => document.body.classList.remove(BODY_CLASS);
    }, []);
};
