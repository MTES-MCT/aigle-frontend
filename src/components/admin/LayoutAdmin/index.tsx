import React, { PropsWithChildren } from 'react';

import AdminNav from '@/components/admin/AdminNav';
import Header from '@/components/Header';
import { getPageTitle, MAIN_CONTENT_ID } from '@/utils/html';
import classes from './index.module.scss';

interface ComponentProps extends PropsWithChildren {
    title?: string;
}

const Component: React.FC<ComponentProps> = ({ children, title }) => {
    return (
        <>
            <title>{getPageTitle(`[admin] ${title}`)}</title>
            <Header navigation={<AdminNav />} navigationContainerClassName={classes['nav-container']} />
            <main id={MAIN_CONTENT_ID} className={classes.main}>
                <div className={classes.content}>{children}</div>
            </main>
        </>
    );
};

export default Component;
