import React, { useEffect, useId, useRef, useState } from 'react';

import Collapse from '@/components/dsfr/Collapse';
import { UserRole } from '@/models/user';
import { useAuth } from '@/store/slices/auth';
import { Link, useLocation } from 'react-router-dom';

interface NavItem {
    path: string;
    label: string;
    roles: UserRole[];
}

interface NavGroup {
    label: string;
    items: NavItem[];
}

const ADMINS: UserRole[] = ['ADMIN', 'SUPER_ADMIN'];
const SUPER_ADMINS: UserRole[] = ['SUPER_ADMIN'];

const NAV_GROUPS: NavGroup[] = [
    {
        label: 'Utilisateurs',
        items: [
            { path: '/admin/users', label: 'Utilisateurs', roles: ADMINS },
            { path: '/admin/user-groups', label: 'Groupes d’utilisateurs', roles: SUPER_ADMINS },
            { path: '/admin/user-action-logs', label: 'Journal des actions', roles: SUPER_ADMINS },
        ],
    },
    {
        label: 'Référentiels',
        items: [
            { path: '/admin/collectivites', label: 'Collectivités', roles: SUPER_ADMINS },
            { path: '/admin/custom-zones', label: 'Zones à enjeux', roles: ADMINS },
            { path: '/admin/object-types', label: 'Types d’objets', roles: SUPER_ADMINS },
            { path: '/admin/object-type-categories', label: 'Thématiques', roles: SUPER_ADMINS },
        ],
    },
    {
        label: 'Données',
        items: [
            { path: '/admin/imports', label: 'Imports', roles: SUPER_ADMINS },
            { path: '/admin/deployed-data', label: 'Données déployées', roles: SUPER_ADMINS },
            { path: '/admin/tile-sets', label: 'Fonds de carte', roles: SUPER_ADMINS },
            { path: '/admin/run-command', label: 'Commandes', roles: SUPER_ADMINS },
        ],
    },
    {
        label: 'Communication',
        items: [
            { path: '/admin/site-banner', label: 'Bandeau d’information', roles: SUPER_ADMINS },
            { path: '/admin/site-modal', label: 'Modale d’information', roles: SUPER_ADMINS },
            { path: '/admin/webinars', label: 'Webinaires', roles: SUPER_ADMINS },
        ],
    },
];

const isActive = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

interface NavMenuProps {
    group: NavGroup;
    items: NavItem[];
    pathname: string;
    expanded: boolean;
    onToggle: () => void;
}

const NavMenu: React.FC<NavMenuProps> = ({ group, items, pathname, expanded, onToggle }) => {
    const menuId = `admin-menu-${useId()}`;

    return (
        <li className="fr-nav__item">
            <button
                type="button"
                className="fr-nav__btn"
                aria-expanded={expanded}
                aria-controls={menuId}
                aria-current={items.some(({ path }) => isActive(pathname, path)) ? true : undefined}
                onClick={onToggle}
            >
                {group.label}
            </button>
            <Collapse id={menuId} expanded={expanded} className="fr-menu">
                <ul className="fr-menu__list">
                    {items.map(({ path, label }) => (
                        <li key={path}>
                            <Link
                                className="fr-nav__link"
                                to={path}
                                aria-current={isActive(pathname, path) ? 'page' : undefined}
                            >
                                {label}
                            </Link>
                        </li>
                    ))}
                </ul>
            </Collapse>
        </li>
    );
};

/**
 * The admin section's nav row: its pages grouped in DSFR menus, driven from React (no DSFR JS). A group
 * left with a single page for the user's role is a plain link, named after that page.
 */
const Component: React.FC = () => {
    const { pathname, key: locationKey } = useLocation();
    const { userMe } = useAuth();
    const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
    const navRef = useRef<HTMLElement>(null);

    useEffect(() => setExpandedGroup(null), [locationKey]);

    useEffect(() => {
        if (!expandedGroup) {
            return;
        }

        const closeOnOutsideClick = (event: MouseEvent) => {
            if (!navRef.current?.contains(event.target as Node)) {
                setExpandedGroup(null);
            }
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') {
                return;
            }

            const button = navRef.current?.querySelector<HTMLElement>('.fr-nav__btn[aria-expanded="true"]');
            setExpandedGroup(null);
            button?.focus();
        };

        document.addEventListener('mousedown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);

        return () => {
            document.removeEventListener('mousedown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [expandedGroup]);

    const userRole = userMe?.userRole;

    if (!userRole) {
        return null;
    }

    return (
        <nav ref={navRef} className="fr-nav" role="navigation" aria-label="Menu de l’administration">
            <ul className="fr-nav__list">
                {NAV_GROUPS.map((group) => {
                    const items = group.items.filter(({ roles }) => roles.includes(userRole));

                    if (!items.length) {
                        return null;
                    }

                    if (items.length === 1) {
                        const [{ path, label }] = items;

                        return (
                            <li className="fr-nav__item" key={group.label}>
                                <Link
                                    className="fr-nav__link"
                                    to={path}
                                    aria-current={isActive(pathname, path) ? 'page' : undefined}
                                >
                                    {label}
                                </Link>
                            </li>
                        );
                    }

                    return (
                        <NavMenu
                            key={group.label}
                            group={group}
                            items={items}
                            pathname={pathname}
                            expanded={expandedGroup === group.label}
                            onToggle={() =>
                                setExpandedGroup((current) => (current === group.label ? null : group.label))
                            }
                        />
                    );
                })}
            </ul>
        </nav>
    );
};

export default Component;
