import React from 'react';

import { getCustomZoneOpacities, withAlpha } from '@/utils/colors';
import { DEFAULT_CUSTOM_ZONE_LAYER_OPACITY } from '@/utils/constants';
import classes from './index.module.scss';

const OPACITIES = getCustomZoneOpacities(DEFAULT_CUSTOM_ZONE_LAYER_OPACITY);

// The dashed, tinted square the map draws a zone à enjeux with.
const Component: React.FC<{ color: string | null }> = ({ color }) =>
    color ? (
        <span
            className={classes.square}
            style={{
                borderColor: withAlpha(color, OPACITIES.line),
                backgroundColor: withAlpha(color, OPACITIES.fill),
            }}
            aria-hidden="true"
        />
    ) : null;

export default Component;
