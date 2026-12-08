import type { Map as MapboxMap } from 'mapbox-gl';

// `fill-pattern` images of the disappeared objects, one per object type color: `${prefix}#rrggbb`
export const DETECTION_HATCH_IMAGE_PREFIX = 'detection-hatch-';

const PIXEL_RATIO = 2;
// one hatch every 6 css pixels, 1 pixel wide
const TILE_SIZE = 6 * PIXEL_RATIO;
const LINE_WIDTH = 1 * PIXEL_RATIO;
const HATCH_OPACITY = 0.75;

const createHatchImage = (color: string): ImageData | null => {
    const canvas = document.createElement('canvas');
    canvas.width = TILE_SIZE;
    canvas.height = TILE_SIZE;
    const context = canvas.getContext('2d');

    if (!context) {
        return null;
    }

    context.strokeStyle = color;
    context.globalAlpha = HATCH_OPACITY;
    context.lineWidth = LINE_WIDTH;
    context.lineCap = 'square';

    // the same diagonal shifted by a tile on each side, so that the tiles join seamlessly
    for (const offset of [-TILE_SIZE, 0, TILE_SIZE]) {
        context.beginPath();
        context.moveTo(offset, TILE_SIZE);
        context.lineTo(offset + TILE_SIZE, 0);
        context.stroke();
    }

    return context.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
};

// Drawn when the style first asks for them: the colors are the object types' own, known only with the data.
export const addMissingHatchImage = (map: MapboxMap, imageId: string) => {
    if (!imageId.startsWith(DETECTION_HATCH_IMAGE_PREFIX) || map.hasImage(imageId)) {
        return;
    }

    const image = createHatchImage(imageId.slice(DETECTION_HATCH_IMAGE_PREFIX.length));

    if (image) {
        map.addImage(imageId, image, { pixelRatio: PIXEL_RATIO });
    }
};
