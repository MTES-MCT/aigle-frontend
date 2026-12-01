import { createContext, useContext, useEffect } from 'react';

// The second step of a wave and the follow-up of a validated plan are workspaces (list and map side by side, the
// full width of the screen): the page drops its document measure while one shows, and its title for the wave.
export type ControlPlanWorkspace = 'wave' | 'follow-up';

export const ControlPlanLayoutContext = createContext<{
    workspace: ControlPlanWorkspace | null;
    setWorkspace: (workspace: ControlPlanWorkspace | null) => void;
}>({ workspace: null, setWorkspace: () => undefined });

export const useControlPlanLayout = () => useContext(ControlPlanLayoutContext);

/** Mounted, the component turns the page into a workspace. */
export const useWorkspaceLayout = (workspace: ControlPlanWorkspace) => {
    const { setWorkspace } = useControlPlanLayout();

    useEffect(() => {
        setWorkspace(workspace);
        return () => setWorkspace(null);
    }, [setWorkspace, workspace]);
};
