import { Timestamped, Uuided } from '@/models/data';
import { GeoZone } from '@/models/geo/geo-zone';
import { ObjectType } from '@/models/object-type';
import { TileSet } from '@/models/tile-set';

// one per object type prescribable when the report was computed
export interface DetectionTypeOverlapReportObjectType {
    objectType: ObjectType;
    overlappingCount: number;
    customZonesOverlappingCount: number;
}

// Detections of the zone's latest year overlapping a detection of another object type.
// The figures outside zones à enjeux are the overall ones minus the customZones ones.
export interface DetectionTypeOverlapReport extends Uuided, Timestamped {
    geoZone: GeoZone;
    reportDate: string;
    tileSets: TileSet[];
    detectionsCount: number;
    overlappingCount: number;
    overlappingPrescribableCount: number;
    customZonesDetectionsCount: number;
    customZonesOverlappingCount: number;
    customZonesOverlappingPrescribableCount: number;
    objectTypes: DetectionTypeOverlapReportObjectType[];
}

// Prescribable detections of the commune's latest year in zones à enjeux, and those
// overlapping a detection of another object type of an older year.
export interface CommuneTypeChange {
    uuid: string;
    // null: no BACKGROUND tile set with detections covers the commune
    year: number | null;
    detectionsCount: number;
    typeChangingCount: number;
}

// `communes` is null when the filtered list holds more than `maxCommunes` communes
export interface CommuneTypeChangeRates {
    communesCount: number;
    maxCommunes: number;
    communes: CommuneTypeChange[] | null;
}

// An EPCI or a department: the counts stored for its communes by the « Superpositions » report, added up.
export interface CollectivityTypeChange {
    uuid: string;
    communesCount: number;
    // its communes the report ran on: the others count for nothing
    computedCommunesCount: number;
    // the latest years of its communes
    firstYear: number | null;
    lastYear: number | null;
    detectionsCount: number;
    typeChangingCount: number;
    // the most recent computation of its communes
    computedAt: string | null;
}

export interface CollectivityTypeChangeRates {
    collectivities: CollectivityTypeChange[];
}
