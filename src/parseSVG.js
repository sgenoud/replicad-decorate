import { organiseBlueprints, Drawing } from "replicad";
import { DOMParser } from "xmldom";
import SvgPath from "svgpath";

import { fuseIntersectingBlueprints } from "./blueprintHelpers";
import { SVGPathBlueprint } from "./svgShapes";
import {
  IDENTITY_MATRIX,
  multiplyMatrices,
  parseMatrixTransformList,
  toMatrixArray,
} from "./svgTransform";

const asNumber = (value, fallback = 0) => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeRadius = (value) => Math.max(value, 0);

const ellipsePathData = ({ cx = 0, cy = 0, rx, ry }) => {
  if (rx <= 0 || ry <= 0) return null;
  return [
    `M ${cx - rx} ${cy}`,
    `A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy}`,
    `A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy}`,
    "Z",
  ].join(" ");
};

const rectanglePathData = ({ x = 0, y = 0, width, height, rx = 0, ry = 0 }) => {
  if (width <= 0 || height <= 0) return null;

  if (!rx || !ry) {
    return [
      `M ${x} ${y}`,
      `H ${x + width}`,
      `V ${y + height}`,
      `H ${x}`,
      "Z",
    ].join(" ");
  }

  return [
    `M ${x + rx} ${y}`,
    `H ${x + width - rx}`,
    `A ${rx} ${ry} 0 0 1 ${x + width} ${y + ry}`,
    `V ${y + height - ry}`,
    `A ${rx} ${ry} 0 0 1 ${x + width - rx} ${y + height}`,
    `H ${x + rx}`,
    `A ${rx} ${ry} 0 0 1 ${x} ${y + height - ry}`,
    `V ${y + ry}`,
    `A ${rx} ${ry} 0 0 1 ${x + rx} ${y}`,
    "Z",
  ].join(" ");
};

const nodeToPathData = (node) => {
  const tagName = node.tagName?.toLowerCase();

  if (tagName === "path") {
    return node.getAttribute("d");
  }

  if (tagName === "polygon") {
    const points = node.getAttribute("points");
    return points ? `M ${points} Z` : null;
  }

  if (tagName === "rect") {
    const x = asNumber(node.getAttribute("x"));
    const y = asNumber(node.getAttribute("y"));
    const width = asNumber(node.getAttribute("width"));
    const height = asNumber(node.getAttribute("height"));

    const rxAttribute = node.getAttribute("rx");
    const ryAttribute = node.getAttribute("ry");
    const hasRx = rxAttribute !== null && rxAttribute !== "";
    const hasRy = ryAttribute !== null && ryAttribute !== "";

    let rx = normalizeRadius(asNumber(rxAttribute));
    let ry = normalizeRadius(asNumber(ryAttribute));

    if (hasRx && !hasRy) {
      ry = rx;
    } else if (!hasRx && hasRy) {
      rx = ry;
    }

    rx = Math.min(rx, width / 2);
    ry = Math.min(ry, height / 2);

    return rectanglePathData({ x, y, width, height, rx, ry });
  }

  if (tagName === "circle") {
    const cx = asNumber(node.getAttribute("cx"));
    const cy = asNumber(node.getAttribute("cy"));
    const r = asNumber(node.getAttribute("r"));
    return ellipsePathData({ cx, cy, rx: r, ry: r });
  }

  if (tagName === "ellipse") {
    const cx = asNumber(node.getAttribute("cx"));
    const cy = asNumber(node.getAttribute("cy"));
    const rx = normalizeRadius(asNumber(node.getAttribute("rx")));
    const ry = normalizeRadius(asNumber(node.getAttribute("ry")));
    return ellipsePathData({ cx, cy, rx, ry });
  }

  return null;
};

const transformPathData = (pathData, matrix) => {
  const [a, b, c, d, e, f] = toMatrixArray(matrix);
  return new SvgPath(pathData).matrix([a, b, c, d, e, f]).abs().toString();
};

const collectBlueprints = (node, parentTransform, alwaysClosePaths, output) => {
  if (!node || node.nodeType !== 1) return;

  const localTransform = parseMatrixTransformList(node.getAttribute("transform"));
  const transform = multiplyMatrices(parentTransform, localTransform);
  const pathData = nodeToPathData(node);

  if (pathData) {
    const transformedPathData = transformPathData(pathData, transform);
    const pathBlueprints = Array.from(
      SVGPathBlueprint(transformedPathData, alwaysClosePaths)
    );
    output.push(...pathBlueprints);
  }

  for (const child of Array.from(node.childNodes || [])) {
    collectBlueprints(child, transform, alwaysClosePaths, output);
  }
};

export function drawSVG(svg, { width, alwaysClosePaths = false } = {}) {
  const parser = new DOMParser();
  const trimmedSVG = svg?.trim() || "";
  const wrappedSVG = /^<svg[\s>]/i.test(trimmedSVG)
    ? trimmedSVG
    : `<svg xmlns="http://www.w3.org/2000/svg">${trimmedSVG}</svg>`;
  const doc = parser.parseFromString(wrappedSVG, "image/svg+xml");

  const blueprints = [];
  collectBlueprints(
    doc.documentElement,
    IDENTITY_MATRIX,
    alwaysClosePaths,
    blueprints
  );

  const fused = fuseIntersectingBlueprints(blueprints);
  let outBlueprints = organiseBlueprints(fused).mirror([1, 0], [0, 0], "plane");

  if (width) {
    const factor = width / outBlueprints.boundingBox.width;
    outBlueprints = outBlueprints.scale(
      factor,
      outBlueprints.boundingBox.center
    );
  }

  return new Drawing(outBlueprints);
}
