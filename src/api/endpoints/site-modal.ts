const BASE_API = '/api/';

export const siteModalEndpoints = {
    // GET / PUT (super admin): the modal set in the admin (204 when none)
    detail: `${BASE_API}site-modal/`,
    // GET: the modal the current user is to be shown (204 when none)
    current: `${BASE_API}site-modal/current/`,
};
