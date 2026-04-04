/**
 * @typedef {Object} AffineMatrix
 * @property {number} a
 * @property {number} b
 * @property {number} c
 * @property {number} d
 * @property {number} e
 * @property {number} f
 */

/** @type {AffineMatrix} */
export const IDENTITY_MATRIX = {
  a: 1,
  b: 0,
  c: 0,
  d: 1,
  e: 0,
  f: 0,
};

const NUMBER_PATTERN = /[-+]?\d*\.?\d+(?:e[-+]?\d+)?/gi;
const TRANSFORM_PATTERN = /([a-zA-Z]+)\s*\(([^)]*)\)/g;

const parseNumbers = (value) => {
  const matches = value.match(NUMBER_PATTERN) || [];
  return matches.map((entry) => Number.parseFloat(entry));
};

/**
 * Compose two affine transforms as `left * right`.
 *
 * @param {AffineMatrix} left
 * @param {AffineMatrix} right
 * @returns {AffineMatrix}
 */
export const multiplyMatrices = (left, right) => ({
  a: left.a * right.a + left.c * right.b,
  b: left.b * right.a + left.d * right.b,
  c: left.a * right.c + left.c * right.d,
  d: left.b * right.c + left.d * right.d,
  e: left.a * right.e + left.c * right.f + left.e,
  f: left.b * right.e + left.d * right.f + left.f,
});

/**
 * Parse SVG transform lists and keep only `matrix(a,b,c,d,e,f)` operators.
 *
 * @param {string | null} rawTransform
 * @returns {AffineMatrix}
 */
export const parseMatrixTransformList = (rawTransform) => {
  if (!rawTransform) return IDENTITY_MATRIX;

  let composed = IDENTITY_MATRIX;
  let match;

  TRANSFORM_PATTERN.lastIndex = 0;
  while ((match = TRANSFORM_PATTERN.exec(rawTransform))) {
    const [_, name, args] = match;
    if (name.toLowerCase() !== "matrix") continue;

    const values = parseNumbers(args);
    if (values.length !== 6 || values.some((value) => !Number.isFinite(value))) {
      continue;
    }

    const [a, b, c, d, e, f] = values;
    composed = multiplyMatrices(composed, { a, b, c, d, e, f });
  }

  return composed;
};

/**
 * @param {AffineMatrix} matrix
 * @returns {[number, number, number, number, number, number]}
 */
export const toMatrixArray = (matrix) => [
  matrix.a,
  matrix.b,
  matrix.c,
  matrix.d,
  matrix.e,
  matrix.f,
];
