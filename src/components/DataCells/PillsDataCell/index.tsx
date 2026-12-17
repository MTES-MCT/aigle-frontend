import { Uuided } from '@/models/data';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import classes from './index.module.scss';

interface ComponentProps<T extends Uuided | string> {
    items: T[];
    // each tag a link (to the item's form, in a new tab: the row click stays for the row)
    toLink?: (item: T) => string;
    getLabel: (item: T) => string;
    // a DSFR icon class (`fr-icon-…`) before the label
    getIcon?: (item: T) => string | undefined;
    direction?: 'row' | 'column';
}

/** A cell of DSFR tags (`fr-tags-group--sm`), links when `toLink` is given. */
const Component = <T extends Uuided | string>({
    items,
    toLink,
    getLabel,
    getIcon,
    direction = 'row',
}: ComponentProps<T>) => {
    if (!items.length) {
        return null;
    }

    return (
        <ul className={clsx('fr-tags-group fr-tags-group--sm', classes.tags, direction === 'column' && classes.column)}>
            {items.map((item) => {
                const icon = getIcon?.(item);
                const className = clsx('fr-tag fr-tag--sm', icon && `fr-tag--icon-left ${icon}`);

                return (
                    <li key={typeof item === 'string' ? item : item.uuid}>
                        {toLink ? (
                            <Link
                                className={className}
                                to={toLink(item)}
                                target="_blank"
                                onClick={(event) => event.stopPropagation()}
                            >
                                {getLabel(item)}
                            </Link>
                        ) : (
                            <p className={className}>{getLabel(item)}</p>
                        )}
                    </li>
                );
            })}
        </ul>
    );
};

export default Component;
