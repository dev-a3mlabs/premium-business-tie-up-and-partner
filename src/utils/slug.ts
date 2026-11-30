const MAX_BASE_LENGTH = 150;

export const slugify = (text: string, fallback: string) =>
  text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_BASE_LENGTH)
    .replace(/-+$/, '') || fallback;

// Adds -2, -3, ... until the slug isn't in the taken list.
export const nextFreeSlug = (base: string, taken: string[]) => {
  const used = new Set(taken);
  let slug = base;
  for (let suffix = 2; used.has(slug); suffix++) {
    slug = `${base}-${suffix}`;
  }
  return slug;
};
