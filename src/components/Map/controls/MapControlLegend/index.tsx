import React, { useMemo } from 'react';

import MapControlCustom from '@/components/Map/controls/MapControlCustom';
import { MapGeoCustomZoneLayer } from '@/models/map-layer';
import { ObjectType, ObjectTypeMinimal } from '@/models/object-type';
import { useMap } from '@/store/slices/map';
import { useObjectsFilter } from '@/store/slices/objects-filter';
import { getCustomZoneOpacities, getObjectTypeSquareColor, withAlpha } from '@/utils/colors';
import {
    CUSTOM_ZONE_NEGATIVE_COLOR,
    CUSTOM_ZONE_NEGATIVE_OPACITY,
    DEFAULT_CUSTOM_ZONE_LAYER_OPACITY,
    OTHER_OBJECT_TYPE,
    PARCEL_COLOR,
} from '@/utils/constants';
import clsx from 'clsx';
import classes from './index.module.scss';

interface ObjectTypeLegendProps {
    objectType: ObjectTypeMinimal;
}

const ObjectTypeLegend: React.FC<ObjectTypeLegendProps> = ({ objectType }) => {
    return (
        <li className={classes['legend-item']}>
            <div
                className={clsx(classes['legend-item-square'], classes['legend-item-bordered'])}
                style={{
                    borderColor: getObjectTypeSquareColor(objectType.color),
                }}
            />
            {objectType.name}
        </li>
    );
};

interface CustomZoneLegendProps {
    name: string;
    color: string;
    opacity?: number;
}

const CustomZoneLegend: React.FC<CustomZoneLegendProps> = ({
    name,
    color,
    opacity = DEFAULT_CUSTOM_ZONE_LAYER_OPACITY,
}) => {
    const opacities = getCustomZoneOpacities(opacity);

    return (
        <li className={classes['legend-item']}>
            <div
                className={clsx(
                    classes['legend-item-square'],
                    classes['legend-item-bordered'],
                    classes['legend-item-square-dashed'],
                )}
                style={{
                    borderColor: withAlpha(color, opacities.line),
                    backgroundColor: withAlpha(color, opacities.fill),
                }}
            />
            {name}
        </li>
    );
};

interface ComponentInnerProps {
    objectTypes: ObjectType[];
    customZoneLayers: MapGeoCustomZoneLayer[];
    otherObjectTypesUuids: Set<string>;
    disappearedShown: boolean;
}

const ComponentInner: React.FC<ComponentInnerProps> = ({
    objectTypes,
    otherObjectTypesUuids,
    customZoneLayers,
    disappearedShown,
}) => {
    const isOtherObjectTypes = useMemo(
        () => otherObjectTypesUuids && otherObjectTypesUuids.size > 0,
        [otherObjectTypesUuids],
    );
    const objectTypesDisplayed = useMemo(() => {
        if (otherObjectTypesUuids.size === 0) {
            return objectTypes;
        }

        return objectTypes.filter((ot) => !otherObjectTypesUuids.has(ot.uuid));
    }, [objectTypes, otherObjectTypesUuids]);

    return (
        <div className={classes['legends-container']}>
            <div>
                <h2 className="fr-h6">Types d&apos;objets</h2>

                <ul className={classes['legends']}>
                    {objectTypesDisplayed.map((type) => (
                        <ObjectTypeLegend key={type.uuid} objectType={type} />
                    ))}

                    {isOtherObjectTypes ? <ObjectTypeLegend objectType={OTHER_OBJECT_TYPE} /> : null}
                </ul>
            </div>
            <div className={classes['legends-column']}>
                {customZoneLayers.length ? (
                    <div>
                        <h2 className="fr-h6">Zones à enjeux</h2>

                        <ul className={classes['legends']}>
                            {customZoneLayers.map(({ name, color, customZoneUuids, opacity }) => (
                                <CustomZoneLegend
                                    key={customZoneUuids.join(',')}
                                    name={name}
                                    color={color}
                                    opacity={opacity}
                                />
                            ))}
                            {/* the grey of the map, plain like its fill */}
                            <li className={classes['legend-item']}>
                                <div
                                    className={classes['legend-item-square']}
                                    style={{
                                        backgroundColor: withAlpha(
                                            CUSTOM_ZONE_NEGATIVE_COLOR,
                                            CUSTOM_ZONE_NEGATIVE_OPACITY,
                                        ),
                                    }}
                                />
                                Zones exclues par les filtres
                            </li>
                        </ul>
                    </div>
                ) : null}
                <div>
                    <h2 className="fr-h6">Indications</h2>

                    <ul className={classes['legends']}>
                        <li className={classes['legend-item']}>
                            <div
                                className={clsx(
                                    classes['legend-item-square'],
                                    classes['legend-item-bordered'],
                                    classes['legend-item-square-dashed'],
                                )}
                                style={{
                                    borderColor: PARCEL_COLOR,
                                }}
                            />
                            Parcelle
                        </li>
                        {disappearedShown ? (
                            <li className={classes['legend-item']}>
                                <div
                                    className={clsx(
                                        classes['legend-item-square'],
                                        classes['legend-item-bordered'],
                                        classes['legend-item-square-hatched'],
                                    )}
                                />
                                Objet disparu (couleur de son type)
                            </li>
                        ) : null}
                    </ul>
                </div>
            </div>
        </div>
    );
};

interface ComponentProps {
    isShowed: boolean;
    setIsShowed: (state: boolean) => void;
}

const Component: React.FC<ComponentProps> = ({ isShowed, setIsShowed }) => {
    const { objectTypes, customZoneLayers, otherObjectTypesUuids } = useMap();
    const { objectsFilter } = useObjectsFilter();

    if (!objectTypes || !customZoneLayers || !otherObjectTypesUuids) {
        return null;
    }

    return (
        <MapControlCustom
            controlInner="Afficher la légende"
            controlType="TOGGLE"
            position="bottom-left"
            controlClassName={classes.control}
            contentClassName={classes.content}
            containerClassName={classes.container}
            isShowed={isShowed}
            setIsShowed={setIsShowed}
        >
            <ComponentInner
                objectTypes={objectTypes}
                otherObjectTypesUuids={otherObjectTypesUuids}
                customZoneLayers={customZoneLayers}
                disappearedShown={!!objectsFilter?.evolutions?.includes('DISAPPEARED')}
            />
        </MapControlCustom>
    );
};

export default Component;
