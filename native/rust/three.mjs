let three;
export function initialize(data) {
    three = data.three;
}
export const resolve = (specifier, context, next) => {
    if (specifier === 'three')
        return { shortCircuit: true, url: three };
    return next(specifier, context);
};
export const load = async (url, context, next) => {
    return next(url, url.endsWith('.js') ? { ...context, format: 'module' } : context);
};
