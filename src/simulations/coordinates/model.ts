export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

export interface FrenetFrame {
  curvePoint: Vector3;
  tangent: Vector3;
  normal: Vector3;
  curvature: number;
}

export interface OrthonormalBasis {
  first: Vector3;
  second: Vector3;
  third: Vector3;
}

export const degreesToRadians = (degrees: number): number => degrees * Math.PI / 180;

export function polarToCartesian(radius: number, phiDegrees: number): Vector3 {
  const phi = degreesToRadians(phiDegrees);
  return { x: radius * Math.cos(phi), y: radius * Math.sin(phi), z: 0 };
}

export function cylindricalToCartesian(radius: number, phiDegrees: number, z: number): Vector3 {
  const phi = degreesToRadians(phiDegrees);
  return { x: radius * Math.cos(phi), y: radius * Math.sin(phi), z };
}

export function sphericalToCartesian(
  radius: number,
  thetaDegrees: number,
  phiDegrees: number,
): Vector3 {
  const theta = degreesToRadians(thetaDegrees);
  const phi = degreesToRadians(phiDegrees);
  return {
    x: radius * Math.sin(theta) * Math.cos(phi),
    y: radius * Math.sin(theta) * Math.sin(phi),
    z: radius * Math.cos(theta),
  };
}

export function cartesianBasis(): OrthonormalBasis {
  return {
    first: { x: 1, y: 0, z: 0 },
    second: { x: 0, y: 1, z: 0 },
    third: { x: 0, y: 0, z: 1 },
  };
}

export function polarBasis(phiDegrees: number): OrthonormalBasis {
  const phi = degreesToRadians(phiDegrees);
  return {
    first: { x: Math.cos(phi), y: Math.sin(phi), z: 0 },
    second: { x: -Math.sin(phi), y: Math.cos(phi), z: 0 },
    third: { x: 0, y: 0, z: 1 },
  };
}

export function cylindricalBasis(phiDegrees: number): OrthonormalBasis {
  return polarBasis(phiDegrees);
}

export function sphericalBasis(thetaDegrees: number, phiDegrees: number): OrthonormalBasis {
  const theta = degreesToRadians(thetaDegrees);
  const phi = degreesToRadians(phiDegrees);
  return {
    first: {
      x: Math.sin(theta) * Math.cos(phi),
      y: Math.sin(theta) * Math.sin(phi),
      z: Math.cos(theta),
    },
    second: {
      x: Math.cos(theta) * Math.cos(phi),
      y: Math.cos(theta) * Math.sin(phi),
      z: -Math.sin(theta),
    },
    third: { x: -Math.sin(phi), y: Math.cos(phi), z: 0 },
  };
}

export function frenetFrame(arcLength: number): FrenetFrame {
  const radius = 2;
  const rise = 0.6;
  const metric = Math.hypot(radius, rise);
  const parameter = arcLength / metric;
  const curvePoint = {
    x: radius * Math.cos(parameter),
    y: radius * Math.sin(parameter),
    z: rise * parameter,
  };
  const tangent = {
    x: -radius * Math.sin(parameter) / metric,
    y: radius * Math.cos(parameter) / metric,
    z: rise / metric,
  };
  const normal = {
    x: -Math.cos(parameter),
    y: -Math.sin(parameter),
    z: 0,
  };
  return {
    curvePoint,
    tangent,
    normal,
    curvature: radius / (radius ** 2 + rise ** 2),
  };
}

export function dot(left: Vector3, right: Vector3): number {
  return left.x * right.x + left.y * right.y + left.z * right.z;
}

export function cross(left: Vector3, right: Vector3): Vector3 {
  return {
    x: left.y * right.z - left.z * right.y,
    y: left.z * right.x - left.x * right.z,
    z: left.x * right.y - left.y * right.x,
  };
}

export function magnitude(vector: Vector3): number {
  return Math.hypot(vector.x, vector.y, vector.z);
}
