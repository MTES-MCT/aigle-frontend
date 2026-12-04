const BASE_API = '/api/';

export const siteBannerEndpoints = {
    // GET: the banner to show (204 when none), PUT (super admin): replaces it
    detail: `${BASE_API}site-banner/`,
    // GET without login: the banner of the login page (204 when none)
    login: `${BASE_API}site-banner/login/`,
};
