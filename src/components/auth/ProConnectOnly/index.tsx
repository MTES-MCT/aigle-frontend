import React from 'react';

import LayoutAuth from '@/components/auth/LayoutAuth';
import { Link } from 'react-router-dom';

interface ComponentProps {
    heading: string;
}

// The password pages once ProConnect is required of everyone: a password would no longer let anyone in.
const Component: React.FC<ComponentProps> = ({ heading }) => (
    <LayoutAuth title={heading} heading={heading}>
        <div className="fr-alert fr-alert--info fr-mb-4w" role="status">
            <h2 className="fr-alert__title">Plus de mot de passe</h2>
            <p>La connexion à AIGLE se fait désormais avec ProConnect : vous n’avez plus besoin de mot de passe.</p>
        </div>
        <Link className="fr-btn" to="/login">
            Se connecter avec ProConnect
        </Link>
    </LayoutAuth>
);

export default Component;
