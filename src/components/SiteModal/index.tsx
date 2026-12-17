import React, { useEffect, useState } from 'react';

import { siteModalEndpoints } from '@/api/endpoints';
import Modal from '@/components/dsfr/Modal';
import { isAppPath, SiteModalContent, SiteModalCurrent } from '@/models/site-modal';
import { useAuth } from '@/store/slices/auth';
import api from '@/utils/api';
import { trackEvent } from '@/utils/matomo';
import { hasSeenSiteModal, markSiteModalSeen } from '@/utils/site-modal-seen';
import { TRACKING_CATEGORIES } from '@/utils/tracking';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

interface DialogProps {
    modal: SiteModalContent;
    opened: boolean;
    onClose: () => void;
    // the admin preview: every button opens a new tab, the form stays as it is
    preview?: boolean;
}

/** The DSFR modal with the content set in the admin: its buttons close it. */
export const SiteModalDialog: React.FC<DialogProps> = ({ modal, opened, onClose, preview = false }) => (
    <Modal
        opened={opened}
        onClose={onClose}
        title={modal.title}
        footer={
            modal.links.length ? (
                // the DSFR modal footer: the first button is the primary one, shown on the right
                <ul className="fr-btns-group fr-btns-group--right fr-btns-group--inline-reverse fr-btns-group--inline-lg">
                    {modal.links.map((link, index) => {
                        const className = clsx('fr-btn', index > 0 && 'fr-btn--secondary');
                        const onClick = () => {
                            if (!preview) {
                                trackEvent(TRACKING_CATEGORIES.siteModal, link.label, modal.title);
                            }
                            onClose();
                        };

                        return (
                            <li key={index}>
                                {isAppPath(link.url) && !preview ? (
                                    <Link className={className} to={link.url} onClick={onClick}>
                                        {link.label}
                                    </Link>
                                ) : (
                                    <a
                                        className={className}
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={`${link.label} - nouvelle fenêtre`}
                                        onClick={onClick}
                                    >
                                        {link.label}
                                    </a>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : undefined
        }
    >
        {modal.body ? (
            // sanitized by the API: only the tags its rich text editor produces
            <div className={classes.body} dangerouslySetInnerHTML={{ __html: modal.body }} />
        ) : null}
    </Modal>
);

/** The modal set by a super admin, shown once to each user when they open the app. */
const Component: React.FC = () => {
    const { userMe } = useAuth();
    const userUuid = userMe?.uuid;
    const [opened, setOpened] = useState(false);

    // read once per load: a modal published meanwhile shows on the next opening of the app
    const { data: modal } = useQuery({
        queryKey: [siteModalEndpoints.current, userUuid],
        // 204 when there is nothing to show
        queryFn: async ({ signal }) =>
            (await api<SiteModalCurrent | undefined>(siteModalEndpoints.current, { signal })) ?? null,
        enabled: !!userUuid,
        staleTime: Infinity,
        refetchOnWindowFocus: false,
    });

    useEffect(() => {
        setOpened(!!modal && !!userUuid && !hasSeenSiteModal(userUuid, modal.revision));
    }, [modal, userUuid]);

    if (!modal || !userUuid) {
        return null;
    }

    return (
        <SiteModalDialog
            modal={modal}
            opened={opened}
            onClose={() => {
                markSiteModalSeen(userUuid, modal.revision);
                setOpened(false);
            }}
        />
    );
};

export default Component;
