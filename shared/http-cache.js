// If-None-Match uses weak comparison for GET and HEAD, including after compression.
export function matchesETag(condition, etag) {
  if (!condition) return false;
  const expected = etag.replace(/^W\//, '');
  return condition.split(',').some(value => {
    const tag = value.trim();
    return tag === '*' || tag.replace(/^W\//, '') === expected;
  });
}
