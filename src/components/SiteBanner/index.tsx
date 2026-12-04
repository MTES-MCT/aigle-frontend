import React, { useLayoutEffect, useRef } from 'react';

import { useSiteBanner } from '@/hooks/useSiteBanner';
import { isShownInApp, SiteBannerContent, SiteBannerType } from '@/models/site-banner';
import clsx from 'clsx';
import classes from './index.module.scss';

const NOTICE_CLASSES: Record<SiteBannerType, string> = {
    INFO: 'fr-notice--info',
    WARNING: 'fr-notice--warning',
    ALERT: 'fr-notice--alert',
};

// read by the page offsets under the fixed header (constants.scss $header-height)
const HEIGHT_PROPERTY = '--site-banner-height';

interface NoticeProps {
    banner: SiteBannerContent;
    className?: string;
}

/** The DSFR « bandeau d'information importante » with the banner set in the admin. */
export const SiteBannerNotice = React.forwardRef<HTMLDivElement, NoticeProps>(({ banner, className }, ref) => (
    <div ref={ref} className={clsx('fr-notice', NOTICE_CLASSES[banner.bannerType], classes.notice, className)}>
        <div className={clsx('fr-container', classes.container)}>
            <div className="fr-notice__body">
                <div className={classes.content}>
                    <p className="fr-notice__title">{banner.title}</p>
                    {banner.body ? (
                        // sanitized by the API: only the tags its rich text editor produces
                        <div
                            className={clsx('fr-notice__desc', classes.body)}
                            dangerouslySetInnerHTML={{ __html: banner.body }}
                        />
                    ) : null}
                    {banner.links.length ? (
                        <ul className={clsx('fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm', classes.links)}>
                            {banner.links.map((link, index) => (
                                <li key={index}>
                                    <a
                                        className={clsx('fr-btn', index > 0 && 'fr-btn--secondary')}
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={`${link.label} - nouvelle fenêtre`}
                                    >
                                        {link.label}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </div>
            </div>
        </div>
    </div>
));
SiteBannerNotice.displayName = 'SiteBannerNotice';

/** The top row of the fixed header while a super admin shows a banner; the pages below follow its height. */
const Component: React.FC = () => {
    const { data: banner } = useSiteBanner();
    const ref = useRef<HTMLDivElement>(null);
    // a super admin also reads the hidden banner, or the one of the login page only
    const shown = !!banner?.visible && isShownInApp(banner.placement);

    useLayoutEffect(() => {
        const element = ref.current;
        const root = document.documentElement;

        if (!shown || !element) {
            return;
        }

        const setHeight = () => root.style.setProperty(HEIGHT_PROPERTY, `${element.offsetHeight}px`);
        setHeight();
        const observer = new ResizeObserver(setHeight);
        observer.observe(element);

        return () => {
            observer.disconnect();
            root.style.removeProperty(HEIGHT_PROPERTY);
        };
    }, [shown]);

    if (!banner || !shown) {
        return null;
    }

    return <SiteBannerNotice ref={ref} banner={banner} />;
};

export default Component;
