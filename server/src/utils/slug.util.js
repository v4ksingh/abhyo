const { Op } = require('sequelize');

const toSlug = (str) => {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

/**
 * Generates a unique URL slug for an Institute record.
 */
async function makeUniqueInstituteSlug(InstituteModel, name, excludeId = null) {
  const base = toSlug(name) || 'institute';
  let candidate = base;
  let counter = 1;

  while (true) {
    const where = excludeId
      ? { slug: candidate, id: { [Op.ne]: excludeId } }
      : { slug: candidate };
    const existing = await InstituteModel.findOne({ where, attributes: ['id'] });
    if (!existing) return candidate;
    candidate = `${base}-${counter++}`;
  }
}

module.exports = {
  toSlug,
  makeUniqueInstituteSlug,
};
