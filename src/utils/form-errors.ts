// DRF nests the errors of a list field ({ links: { 1: { url: [...] } } }, a list before DRF 3.18): Mantine wants « links.1.url »
export const flattenApiErrors = (value: unknown, path = ''): Record<string, string> => {
    if (typeof value === 'string') {
        return { [path]: value };
    }

    if (Array.isArray(value)) {
        if (value.every((item) => typeof item === 'string')) {
            return value.length ? { [path]: value.join(' ') } : {};
        }

        return Object.assign({}, ...value.map((item, index) => flattenApiErrors(item, `${path}.${index}`)));
    }

    if (value && typeof value === 'object') {
        return Object.assign(
            {},
            ...Object.entries(value).map(([key, item]) => flattenApiErrors(item, path ? `${path}.${key}` : key)),
        );
    }

    return {};
};
