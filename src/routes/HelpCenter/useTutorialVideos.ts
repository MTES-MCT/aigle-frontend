import { useAuth } from '@/store/slices/auth';
import { useMemo } from 'react';
import { TutorialVideo } from './content/types';
import { VIDEOS } from './content/videos';

// The tutorials shown to the current user: the control plan one only with access to the control plan.
export const useTutorialVideos = (): TutorialVideo[] => {
    const canAccessControlPlan = useAuth((state) => state.canAccessControlPlan());

    return useMemo(
        () => (canAccessControlPlan ? VIDEOS : VIDEOS.filter(({ controlPlanOnly }) => !controlPlanOnly)),
        [canAccessControlPlan],
    );
};
