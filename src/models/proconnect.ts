// GET /auth/proconnect/: what the login page offers, nothing about the accounts.
export interface ProConnectStatus {
    // ProConnect configured on the API: it is then required of the super admins
    enabled: boolean;
    // and of everyone, when a super admin requires it (« Connexion ProConnect » on /admin/users)
    requiredForAllUsers: boolean;
}

// /api/proconnect-settings/ (super admins)
export interface ProConnectSettings {
    // the stored choice, in effect only while `enabled`
    requiredForAllUsers: boolean;
    enabled: boolean;
    configurationProblem: string | null;
    superAdminEmailsCount: number;
    updatedAt: string | null;
}
