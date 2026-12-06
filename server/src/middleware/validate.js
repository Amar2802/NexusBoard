export function validate(schema, target = 'body') {
  return (req, _res, next) => {
    const parsed = schema.parse(req[target]);
    if (target === 'query') {
      Object.keys(req.query).forEach((k) => delete req.query[k]);
      Object.assign(req.query, parsed);
    } else {
      req[target] = parsed;
    }
    next();
  };
}
