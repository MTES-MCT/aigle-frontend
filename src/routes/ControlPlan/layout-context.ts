import { createContext, useContext, useEffect } from 'react';

// The second step of a wave is a workspace (list and map side by side, the full width of the screen): the page
// drops its document measure and its title while it shows.
export const ControlPlanLayoutContext = createContext<{
    workspace: boolean;
    setWorkspace: (workspace: boolean) => void;
}>({ workspace: false, setWorkspace: () => undefined });

export const useControlPlanLayout = () => useContext(ControlPlanLayoutContext);

/** Mounted, the component turns the page into a workspace. */
export const useWorkspaceLayout = () => {
    const { setWorkspace } = useControlPlanLayout();

    useEffect(() => {
        setWorkspace(true);
        return () => setWorkspace(false);
    }, [setWorkspace]);
};
