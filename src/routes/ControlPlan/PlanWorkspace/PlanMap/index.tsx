import React, { useEffect, useMemo, useRef, useState } from 'react';

import Tooltip from '@/components/dsfr/Tooltip';
import { ControlPlanFollowUpStatus, ControlPlanParcel } from '@/models/control-plan';
import { TileSet } from '@/models/tile-set';
import { getParcelName, isToVerify } from '@/routes/ControlPlan/PlanWorkspace/parcels';
import { FOLLOW_UP_LABELS, FOLLOW_UP_MAP_COLORS, trackControlPlanEvent } from '@/routes/ControlPlan/utils';
import { useMap } from '@/store/slices/map';
import { MAPBOX_TOKEN } from '@/utils/constants';
import { formatDateOnly } from '@/utils/format';
import { bbox } from '@turf/turf';
import { Feature, FeatureCollection, Geometry, Point } from 'geojson';
import { Map as MapboxMap } from 'mapbox-gl';
import Map, {
    Layer,
    MapLayerMouseEvent,
    MapRef,
    Marker,
    NavigationControl,
    Source,
    ViewStateChangeEvent,
} from 'react-map-gl';
import classes from './index.module.scss';

type Bounds = [number, number, number, number];

const SOURCE_ID = 'plan-objects';
const MARKERS_SOURCE_ID = 'plan-parcels';
const MARKERS_LAYER_ID = 'plan-parcels-marker';
const OUTLINES_SOURCE_ID = 'plan-parcel-outlines';
const OUTLINES_FILL_LAYER_ID = 'plan-parcel-outlines-fill';
const CLICKABLE_LAYERS = ['plan-objects-fill', 'plan-objects-point', MARKERS_LAYER_ID, OUTLINES_FILL_LAYER_ID];
const FOLLOW_UP_ORDER: ControlPlanFollowUpStatus[] = ['TO_CONTROL', 'CONTROLLED', 'RELEASED'];
// from there on the outlines of the objects are large enough to be seen and clicked
const MARKERS_MAX_ZOOM = 16;
// blue france: read on an orthophoto with its white ring
const MARKER_COLOR = '#000091';
const OVERVIEW_PADDING = 48;
const PARCEL_PADDING = 96;
const TO_VERIFY_LABEL = 'Statut de validation à vérifier';
const IMAGERY_TOP_LAYER_ID = 'plan-imagery-top';
const getImageryId = ({ uuid }: TileSet) => `plan-imagery-${uuid}`;
// a point is a circle: its warning clears the stroke
const POINT_WARNING_OFFSET: [number, number] = [10, -10];

interface ObjectProperties {
    parcelUuid: string;
    objectUuid: string;
    color: string;
    toVerify: boolean;
    highlighted: boolean;
}

interface MarkerProperties {
    parcelUuid: string;
    highlighted: boolean;
    color: string;
}

interface OutlineProperties {
    parcelUuid: string;
    highlighted: boolean;
    line: string;
    fill: string;
}

// An object still « Non vérifié »: a warning on the top right corner of its outline.
interface ToVerifyWarning {
    parcel: ControlPlanParcel;
    objectUuid: string;
    objectTypeName: string;
    longitude: number;
    latitude: number;
    point: boolean;
}

const getBounds = (features: Feature[]): Bounds | null =>
    features.length ? (bbox({ type: 'FeatureCollection', features }) as Bounds) : null;

interface ComponentProps {
    parcels: ControlPlanParcel[];
    highlightedUuid?: string;
    // the parcel to zoom on, asked again by a new `nonce`
    focus?: { parcelUuid: string; nonce: number };
    // said in place of the objects when the list has none
    emptyText?: string;
    // another list in the same map (a tab, a filter): back to the overview of the new one
    listKey?: string;
    // the validated plan: each parcel outlined in the hue of its follow-up badge
    followUp?: boolean;
    // a marker of the first view: the parcel is zoomed on
    onParcelClick: (parcel: ControlPlanParcel) => void;
    onObjectClick: (parcel: ControlPlanParcel, objectUuid: string) => void;
}

/**
 * The objects to treat of the listed parcels, on the latest orthophoto: nothing to edit, only to look. While the
 * plan is prepared the parcels carry no colour (MAP-1); once validated, each one is outlined in the hue of its
 * follow-up badge. An object still to verify has a dashed outline and a warning on its top right corner. Zoomed
 * out, an object is a pixel: each parcel shows as a marker until its outlines can be read.
 */
const Component: React.FC<ComponentProps> = ({
    parcels,
    highlightedUuid,
    focus,
    emptyText = 'Aucun objet à traiter dans les parcelles de la liste.',
    listKey,
    followUp = false,
    onParcelClick,
    onObjectClick,
}: ComponentProps) => {
    const mapRef = useRef<MapRef>(null);
    const getFollowUpColors = (parcel: ControlPlanParcel) =>
        followUp && parcel.followUpStatus ? FOLLOW_UP_MAP_COLORS[parcel.followUpStatus] : undefined;
    const containerRef = useRef<HTMLDivElement>(null);
    const { layers } = useMap();
    const [focusedUuid, setFocusedUuid] = useState<string>();
    // false once the agent zoomed or moved: « Vue d'ensemble » brings the first view back
    const [overview, setOverview] = useState(true);
    const [hovered, setHovered] = useState(false);
    // The warnings of the objects in view, once zoomed in enough to read the outlines (an object is a pixel
    // before). Those out of view are left out: a focusable warning the agent cannot see is a lost focus.
    const [warningsView, setWarningsView] = useState<Bounds | null>(null);
    const followView = (map: MapboxMap) => {
        const bounds = map.getBounds();
        setWarningsView(
            bounds && map.getZoom() >= MARKERS_MAX_ZOOM
                ? [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()]
                : null,
        );
    };

    // The imagery of the main map, in its order (the first on top): the tile sets shown there (the base map
    // under the orthophotos when zoomed out, a partial year…), the latest year in place of the one picked there.
    const imagery = useMemo(() => {
        const all = layers ?? [];
        const years = all
            .filter(({ tileSet }) => tileSet.tileSetType === 'BACKGROUND')
            .map(({ tileSet }) => formatDateOnly(tileSet.date, 'yyyy'));
        const latestYear = years.sort().at(-1);

        return all
            .filter(({ tileSet, displayed }) =>
                tileSet.tileSetType === 'BACKGROUND' ? formatDateOnly(tileSet.date, 'yyyy') === latestYear : displayed,
            )
            .map(({ tileSet }) => tileSet);
    }, [layers]);

    const features = useMemo<Feature<Geometry, ObjectProperties>[]>(
        () =>
            parcels.flatMap((parcel) =>
                parcel.objects.map((object) => ({
                    type: 'Feature',
                    geometry: object.geometry,
                    properties: {
                        parcelUuid: parcel.uuid,
                        objectUuid: object.uuid,
                        color: object.objectType.color,
                        toVerify: isToVerify(object),
                        highlighted: parcel.uuid === highlightedUuid,
                    },
                })),
            ),
        [parcels, highlightedUuid],
    );
    const data = useMemo<FeatureCollection<Geometry, ObjectProperties>>(
        () => ({ type: 'FeatureCollection', features }),
        [features],
    );
    const markers = useMemo<FeatureCollection<Point, MarkerProperties>>(
        () => ({
            type: 'FeatureCollection',
            features: parcels.flatMap((parcel) => {
                const bounds = getBounds(features.filter(({ properties }) => properties.parcelUuid === parcel.uuid));

                return bounds
                    ? [
                          {
                              type: 'Feature' as const,
                              geometry: {
                                  type: 'Point' as const,
                                  coordinates: [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2],
                              },
                              properties: {
                                  parcelUuid: parcel.uuid,
                                  highlighted: parcel.uuid === highlightedUuid,
                                  color: getFollowUpColors(parcel)?.line ?? MARKER_COLOR,
                              },
                          },
                      ]
                    : [];
            }),
        }),
        [parcels, features, highlightedUuid, followUp],
    );
    const outlines = useMemo<FeatureCollection<Geometry, OutlineProperties>>(
        () => ({
            type: 'FeatureCollection',
            features: parcels.flatMap((parcel) => {
                const colors = getFollowUpColors(parcel);

                return parcel.geometry && colors
                    ? [
                          {
                              type: 'Feature' as const,
                              geometry: parcel.geometry,
                              properties: {
                                  parcelUuid: parcel.uuid,
                                  highlighted: parcel.uuid === highlightedUuid,
                                  ...colors,
                              },
                          },
                      ]
                    : [];
            }),
        }),
        [parcels, highlightedUuid, followUp],
    );
    // the states on the map, in the order of the filters
    const legend = followUp
        ? FOLLOW_UP_ORDER.filter((status) => parcels.some(({ followUpStatus }) => followUpStatus === status))
        : [];
    const warnings = useMemo<ToVerifyWarning[]>(
        () =>
            parcels.flatMap((parcel) =>
                parcel.objects.filter(isToVerify).map((object) => {
                    const [, , east, north] = bbox(object.geometry);

                    return {
                        parcel,
                        objectUuid: object.uuid,
                        objectTypeName: object.objectType.name,
                        longitude: east,
                        latitude: north,
                        point: object.geometry.type === 'Point',
                    };
                }),
            ),
        [parcels],
    );
    // the first view: every object of the list, and the whole parcels once they are drawn
    const overviewBounds = useMemo(() => getBounds([...features, ...outlines.features]), [parcels, followUp]);

    const fitOverview = (duration: number) => {
        if (overviewBounds) {
            mapRef.current?.fitBounds(overviewBounds, { padding: OVERVIEW_PADDING, maxZoom: 18, duration });
        }
        setFocusedUuid(undefined);
        setOverview(true);
    };

    // the parcels arrive after the map: the first view follows them while the agent has not moved it
    const overviewKey = overviewBounds?.join(',');
    useEffect(() => {
        if (overview && overviewBounds && !focusedUuid) {
            mapRef.current?.fitBounds(overviewBounds, { padding: OVERVIEW_PADDING, maxZoom: 18, duration: 0 });
        }
    }, [overviewKey]);

    // another list: its overview, once its parcels are there (the effect above follows them)
    const firstListKey = useRef(listKey);
    useEffect(() => {
        if (listKey !== firstListKey.current) {
            firstListKey.current = listKey;
            fitOverview(0);
        }
    }, [listKey]);

    useEffect(() => {
        const parcel = focus && parcels.find(({ uuid }) => uuid === focus.parcelUuid);
        // the whole parcel once it is drawn, else its objects
        const bounds = parcel
            ? getBounds([
                  ...features.filter(({ properties }) => properties.parcelUuid === parcel.uuid),
                  ...outlines.features.filter(({ properties }) => properties.parcelUuid === parcel.uuid),
              ])
            : null;

        if (!parcel || !bounds) {
            return;
        }

        mapRef.current?.fitBounds(bounds, { padding: PARCEL_PADDING, maxZoom: 19, duration: 500 });
        setFocusedUuid(parcel.uuid);
        setOverview(false);
    }, [focus?.nonce]);

    // mapbox only follows the window: the column grows once the page has measured the room left
    useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return;
        }
        const observer = new ResizeObserver(() => mapRef.current?.resize());
        observer.observe(container);
        return () => observer.disconnect();
    }, []);

    const focusedParcel = parcels.find(({ uuid }) => uuid === focusedUuid);

    return (
        <div ref={containerRef} className={classes.container}>
            <Map
                ref={mapRef}
                style={{ width: '100%', height: '100%' }}
                mapboxAccessToken={MAPBOX_TOKEN}
                mapStyle="mapbox://styles/mapbox/streets-v12"
                initialViewState={
                    overviewBounds
                        ? { bounds: overviewBounds, fitBoundsOptions: { padding: OVERVIEW_PADDING, maxZoom: 18 } }
                        : { longitude: 2.5, latitude: 46.5, zoom: 5 }
                }
                dragRotate={false}
                touchPitch={false}
                interactiveLayerIds={CLICKABLE_LAYERS}
                cursor={hovered ? 'pointer' : 'grab'}
                onMouseEnter={() => setHovered(true)}
                onMouseLeave={() => setHovered(false)}
                onLoad={(event) => followView(event.target)}
                onMoveEnd={(event: ViewStateChangeEvent) => followView(event.target)}
                onMoveStart={(event: ViewStateChangeEvent) => {
                    // the agent's own moves only: a zoom on a parcel sets its own state
                    if (event.originalEvent) {
                        setOverview(false);
                    }
                }}
                onClick={(event: MapLayerMouseEvent) => {
                    const feature = event.features?.[0];
                    const properties = feature?.properties as Partial<ObjectProperties> | undefined;
                    const parcel = properties && parcels.find(({ uuid }) => uuid === properties.parcelUuid);

                    if (!parcel) {
                        return;
                    }
                    if (feature?.layer?.id === MARKERS_LAYER_ID || !properties?.objectUuid) {
                        trackControlPlanEvent('Parcelle localisée depuis la carte');
                        onParcelClick(parcel);
                        return;
                    }
                    trackControlPlanEvent('Objet ouvert depuis la carte');
                    onObjectClick(parcel, properties.objectUuid);
                }}
            >
                {/* the imagery stacks under it, the objects drawn later go above */}
                <Layer id={IMAGERY_TOP_LAYER_ID} type="background" paint={{ 'background-opacity': 0 }} />
                {imagery.map((tileSet, index) => (
                    <Source
                        key={tileSet.uuid}
                        id={getImageryId(tileSet)}
                        type="raster"
                        scheme={tileSet.tileSetScheme}
                        tiles={[tileSet.url]}
                        tileSize={256}
                        {...(tileSet.maxZoom ? { maxzoom: tileSet.maxZoom } : {})}
                        {...(tileSet.minZoom ? { minzoom: tileSet.minZoom } : {})}
                        {...(tileSet.geometryBbox ? { bounds: bbox(tileSet.geometryBbox) } : {})}
                    >
                        <Layer
                            id={getImageryId(tileSet)}
                            type="raster"
                            beforeId={index ? getImageryId(imagery[index - 1]) : IMAGERY_TOP_LAYER_ID}
                            paint={{ 'raster-saturation': tileSet.monochrome ? -1 : 0, 'raster-fade-duration': 0 }}
                            {...(tileSet.maxZoom ? { maxzoom: tileSet.maxZoom } : {})}
                            {...(tileSet.minZoom ? { minzoom: tileSet.minZoom } : {})}
                        />
                    </Source>
                ))}
                {/* created with their data: set on an empty source while the view jumps to the parcels, mapbox
                    draws nothing until the next change */}
                {features.length ? (
                    <>
                        {/* under the objects: the parcel in the hue of its badge, a light halo under its outline */}
                        <Source id={OUTLINES_SOURCE_ID} type="geojson" data={outlines}>
                            <Layer
                                id={OUTLINES_FILL_LAYER_ID}
                                type="fill"
                                source={OUTLINES_SOURCE_ID}
                                paint={{
                                    'fill-color': ['get', 'fill'],
                                    // the state reads zoomed out, the imagery once zoomed in on the parcel
                                    'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0.35, 17, 0.1],
                                }}
                            />
                            <Layer
                                id="plan-parcel-outlines-halo"
                                type="line"
                                source={OUTLINES_SOURCE_ID}
                                paint={{ 'line-color': '#ffffff', 'line-width': 5, 'line-opacity': 0.7 }}
                            />
                            <Layer
                                id="plan-parcel-outlines-line"
                                type="line"
                                source={OUTLINES_SOURCE_ID}
                                paint={{
                                    'line-color': ['get', 'line'],
                                    'line-width': ['case', ['get', 'highlighted'], 3.5, 2.5],
                                }}
                            />
                        </Source>
                        <Source id={SOURCE_ID} type="geojson" data={data}>
                            <Layer
                                id="plan-objects-fill"
                                type="fill"
                                source={SOURCE_ID}
                                filter={['==', ['geometry-type'], 'Polygon']}
                                paint={{ 'fill-color': ['get', 'color'], 'fill-opacity': 0.12 }}
                            />
                            {/* the parcel picked in the list: a light halo under the outlines */}
                            <Layer
                                id="plan-objects-halo"
                                type="line"
                                source={SOURCE_ID}
                                filter={['==', ['get', 'highlighted'], true]}
                                paint={{ 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.85 }}
                            />
                            <Layer
                                id="plan-objects-line"
                                type="line"
                                source={SOURCE_ID}
                                filter={['==', ['get', 'toVerify'], false]}
                                paint={{ 'line-color': ['get', 'color'], 'line-width': 2.5 }}
                            />
                            <Layer
                                id="plan-objects-line-to-verify"
                                type="line"
                                source={SOURCE_ID}
                                filter={['==', ['get', 'toVerify'], true]}
                                paint={{
                                    'line-color': ['get', 'color'],
                                    'line-width': 2.5,
                                    'line-dasharray': [2, 1.5],
                                }}
                            />
                            <Layer
                                id="plan-objects-point"
                                type="circle"
                                source={SOURCE_ID}
                                filter={['==', ['geometry-type'], 'Point']}
                                paint={{
                                    'circle-radius': 6,
                                    'circle-color': 'rgba(0, 0, 0, 0)',
                                    'circle-stroke-color': ['get', 'color'],
                                    'circle-stroke-width': 2.5,
                                }}
                            />
                        </Source>
                        <Source id={MARKERS_SOURCE_ID} type="geojson" data={markers}>
                            <Layer
                                id={MARKERS_LAYER_ID}
                                type="circle"
                                source={MARKERS_SOURCE_ID}
                                maxzoom={MARKERS_MAX_ZOOM}
                                paint={{
                                    'circle-radius': ['case', ['get', 'highlighted'], 9, 6],
                                    'circle-color': ['get', 'color'],
                                    'circle-stroke-color': '#ffffff',
                                    'circle-stroke-width': 2,
                                }}
                            />
                        </Source>
                    </>
                ) : null}
                {warningsView
                    ? warnings
                          .filter(
                              ({ longitude, latitude }) =>
                                  longitude >= warningsView[0] &&
                                  longitude <= warningsView[2] &&
                                  latitude >= warningsView[1] &&
                                  latitude <= warningsView[3],
                          )
                          .map(({ parcel, objectUuid, objectTypeName, longitude, latitude, point }) => (
                              <Marker
                                  key={objectUuid}
                                  longitude={longitude}
                                  latitude={latitude}
                                  anchor="center"
                                  offset={point ? POINT_WARNING_OFFSET : undefined}
                                  onClick={(event) => {
                                      // the map would open the object under it a second time
                                      event.originalEvent.stopPropagation();
                                      trackControlPlanEvent('Objet ouvert depuis la carte', 'Alerte à vérifier');
                                      onObjectClick(parcel, objectUuid);
                                  }}
                              >
                                  <Tooltip label={TO_VERIFY_LABEL}>
                                      <button
                                          type="button"
                                          className={classes.warning}
                                          aria-label={`Ouvrir l’objet ${objectTypeName} à vérifier`}
                                      >
                                          <span className="fr-icon-warning-fill fr-icon--sm" aria-hidden="true" />
                                      </button>
                                  </Tooltip>
                              </Marker>
                          ))
                    : null}
                <NavigationControl position="bottom-right" showCompass={false} />
            </Map>

            {/* the first view needs no caption: once zoomed, which parcel, and the way back */}
            {overview ? null : (
                <div className={classes.overlay}>
                    {focusedParcel ? <p className={classes.title}>Parcelle {getParcelName(focusedParcel)}</p> : null}
                    <button
                        type="button"
                        className="fr-btn fr-btn--sm fr-btn--secondary fr-btn--icon-left fr-icon-fullscreen-line"
                        onClick={() => {
                            trackControlPlanEvent('Vue d’ensemble');
                            fitOverview(500);
                        }}
                    >
                        Vue d’ensemble
                    </button>
                </div>
            )}
            {legend.length && features.length ? (
                <ul className={classes.legend} aria-label="Légende de la carte">
                    {legend.map((status) => (
                        <li key={status}>
                            <span
                                className={classes.swatch}
                                style={{
                                    borderColor: FOLLOW_UP_MAP_COLORS[status].line,
                                    backgroundColor: FOLLOW_UP_MAP_COLORS[status].fill,
                                }}
                                aria-hidden="true"
                            />
                            {FOLLOW_UP_LABELS[status]}
                        </li>
                    ))}
                </ul>
            ) : null}
            {features.length ? null : (
                <div className={classes.empty}>
                    <div className="fr-alert fr-alert--info fr-alert--sm">
                        <p>{emptyText}</p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Component;
