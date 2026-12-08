import { Timestamped, Uuided } from '@/models/data';
import { DetectionWithTile } from '@/models/detection';
import { DetectionEvolution } from '@/models/detection-filter';
import { GeoCustomZoneWithSubZones } from '@/models/geo/geo-custom-zone';
import { ObjectType } from '@/models/object-type';
import { ParcelWithCommuneSerializer } from '@/models/parcel';
import { TileSet } from '@/models/tile-set';
import { UserGroupRight } from '@/models/user';
import { UserGroup } from '@/models/user-group';

export interface DetectionObjectDetailTilesetPreview {
    preview: boolean;
    tileSet: TileSet;
}

export interface DetectionObjectMinimal extends Uuided, Timestamped {
    id: number;
    address: string;
    comment: string;
    objectType: ObjectType;
}

export interface DetectionObjectDetail extends DetectionObjectMinimal {
    detections: DetectionWithTile[];
    tileSets: DetectionObjectDetailTilesetPreview[];
    parcel: ParcelWithCommuneSerializer | null;
    userGroupRights: UserGroupRight[];
    geoCustomZones: GeoCustomZoneWithSubZones[];
    userGroupLastUpdate: UserGroup | null;
    // null where the object's commune has a single millésime analysed, or the object left before
    evolution: DetectionObjectEvolution | null;
}

export interface DetectionObjectEvolution {
    status: DetectionEvolution;
    // dates (YYYY-MM-DD) of the last two millésimes analysed in the object's commune
    latestMillesimeDate: string;
    previousMillesimeDate: string;
}
