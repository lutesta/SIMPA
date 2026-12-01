export interface Vec2 {
  x: number;
  y: number;
}

export interface FrameState {
  origin: Vec2;
  velocity: Vec2;
  acceleration: Vec2;
  theta: number;
  omega: number;
  alpha: number;
}

export interface RelativeParticleState {
  position: Vec2;
  velocity: Vec2;
  acceleration: Vec2;
}

export interface MotionState {
  frame: FrameState;
  particle: RelativeParticleState;
}

export interface AccelerationTerms {
  relative: Vec2;
  origin: Vec2;
  coriolis: Vec2;
  euler: Vec2;
  rotational: Vec2;
  total: Vec2;
}

export interface PhysicsResult {
  absolutePosition: Vec2;
  absoluteVelocity: Vec2;
  absoluteAcceleration: Vec2;
  relativeVelocityInLab: Vec2;
  terms: AccelerationTerms;
  termsInMobileFrame: AccelerationTerms;
}

export interface ScenarioParameter {
  key: string;
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

export interface RelativeMotionScenario {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  learningGoal: string;
  duration: number;
  parameters: ScenarioParameter[];
  defaults: Record<string, number>;
  evaluate: (time: number, parameters: Record<string, number>) => MotionState;
}

const ZERO: Vec2 = { x: 0, y: 0 };

export function add(...vectors: Vec2[]): Vec2 {
  return vectors.reduce((sum, vector) => ({ x: sum.x + vector.x, y: sum.y + vector.y }), { ...ZERO });
}

export function scale(vector: Vec2, factor: number): Vec2 {
  return { x: vector.x * factor, y: vector.y * factor };
}

export function rotate(vector: Vec2, angle: number): Vec2 {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  return {
    x: cosine * vector.x - sine * vector.y,
    y: sine * vector.x + cosine * vector.y,
  };
}

export function quarterTurn(vector: Vec2): Vec2 {
  return { x: -vector.y, y: vector.x };
}

export function magnitude(vector: Vec2): number {
  return Math.hypot(vector.x, vector.y);
}

export function computeRelativeMotion(state: MotionState): PhysicsResult {
  const { frame, particle } = state;
  const rotatedPosition = rotate(particle.position, frame.theta);
  const relativeVelocityInLab = rotate(particle.velocity, frame.theta);
  const transportVelocity = rotate(scale(quarterTurn(particle.position), frame.omega), frame.theta);

  const mobileRelative = particle.acceleration;
  const mobileOrigin = rotate(frame.acceleration, -frame.theta);
  const mobileCoriolis = scale(quarterTurn(particle.velocity), 2 * frame.omega);
  const mobileEuler = scale(quarterTurn(particle.position), frame.alpha);
  const mobileRotational = scale(particle.position, -(frame.omega ** 2));

  const termsInMobileFrame: AccelerationTerms = {
    relative: mobileRelative,
    origin: mobileOrigin,
    coriolis: mobileCoriolis,
    euler: mobileEuler,
    rotational: mobileRotational,
    total: add(mobileRelative, mobileOrigin, mobileCoriolis, mobileEuler, mobileRotational),
  };

  const terms: AccelerationTerms = {
    relative: rotate(mobileRelative, frame.theta),
    origin: frame.acceleration,
    coriolis: rotate(mobileCoriolis, frame.theta),
    euler: rotate(mobileEuler, frame.theta),
    rotational: rotate(mobileRotational, frame.theta),
    total: rotate(termsInMobileFrame.total, frame.theta),
  };

  return {
    absolutePosition: add(frame.origin, rotatedPosition),
    absoluteVelocity: add(frame.velocity, relativeVelocityInLab, transportVelocity),
    absoluteAcceleration: terms.total,
    relativeVelocityInLab,
    terms,
    termsInMobileFrame,
  };
}

const parameter = (
  key: string,
  label: string,
  symbol: string,
  unit: string,
  min: number,
  max: number,
  step: number,
): ScenarioParameter => ({ key, label, symbol, unit, min, max, step });

export const RELATIVE_MOTION_SCENARIOS: RelativeMotionScenario[] = [
  {
    id: "uniform-translation",
    title: "Translation uniforme",
    shortTitle: "Translation uniforme",
    description: "Le repère R′ glisse sans tourner et à vitesse constante. Les accélérations absolue et relative sont identiques.",
    learningGoal: "Observer l’invariance galiléenne de l’accélération.",
    duration: 8,
    parameters: [
      parameter("originSpeed", "Vitesse de O′", "V₀", "m/s", -1.2, 1.2, 0.1),
      parameter("relativeSpeed", "Vitesse dans R′", "vrel", "m/s", -1.2, 1.2, 0.1),
    ],
    defaults: { originSpeed: 0.55, relativeSpeed: 0.35 },
    evaluate(time, p) {
      return {
        frame: {
          origin: { x: -2.8 + p.originSpeed * time, y: -0.9 },
          velocity: { x: p.originSpeed, y: 0 },
          acceleration: { ...ZERO },
          theta: 0,
          omega: 0,
          alpha: 0,
        },
        particle: {
          position: { x: 0.5 + p.relativeSpeed * time, y: 1.4 },
          velocity: { x: p.relativeSpeed, y: 0 },
          acceleration: { ...ZERO },
        },
      };
    },
  },
  {
    id: "accelerated-translation",
    title: "Translation accélérée",
    shortTitle: "Translation accélérée",
    description: "Le point reste fixe dans R′, tandis que l’origine O′ accélère par rapport au laboratoire.",
    learningGoal: "Isoler le terme de translation de l’origine a⃗R(O′).",
    duration: 6,
    parameters: [parameter("originAcceleration", "Accélération de O′", "A₀", "m/s²", -0.8, 0.8, 0.05)],
    defaults: { originAcceleration: 0.35 },
    evaluate(time, p) {
      return {
        frame: {
          origin: { x: -2.8 + 0.5 * p.originAcceleration * time ** 2, y: -0.8 },
          velocity: { x: p.originAcceleration * time, y: 0 },
          acceleration: { x: p.originAcceleration, y: 0 },
          theta: 0,
          omega: 0,
          alpha: 0,
        },
        particle: {
          position: { x: 1.4, y: 1.2 },
          velocity: { ...ZERO },
          acceleration: { ...ZERO },
        },
      };
    },
  },
  {
    id: "fixed-on-disk",
    title: "Point fixé sur un disque",
    shortTitle: "Point fixé",
    description: "Le point est immobile dans R′, mais décrit un cercle dans R. Son accélération est centripète.",
    learningGoal: "Relier l’entraînement centripète ω⃗ × (ω⃗ × O′P⃗) à l’accélération centripète.",
    duration: 9,
    parameters: [
      parameter("omega", "Vitesse angulaire", "ω", "rad/s", -1.5, 1.5, 0.05),
      parameter("radius", "Distance à O′", "r₀", "m", 0.5, 3.5, 0.1),
    ],
    defaults: { omega: 0.75, radius: 2.2 },
    evaluate(time, p) {
      return {
        frame: {
          origin: { ...ZERO }, velocity: { ...ZERO }, acceleration: { ...ZERO },
          theta: p.omega * time, omega: p.omega, alpha: 0,
        },
        particle: {
          position: { x: p.radius, y: 0 }, velocity: { ...ZERO }, acceleration: { ...ZERO },
        },
      };
    },
  },
  {
    id: "radial-coriolis",
    title: "Déplacement radial sur un disque",
    shortTitle: "Coriolis radial",
    description: "Le point se déplace radialement dans un repère en rotation uniforme. Coriolis apparaît perpendiculairement au mouvement relatif.",
    learningGoal: "Prédire le sens de 2 ω⃗ × v⃗rel lorsque ω ou u change de signe.",
    duration: 7,
    parameters: [
      parameter("omega", "Vitesse angulaire", "ω", "rad/s", -1.5, 1.5, 0.05),
      parameter("radialSpeed", "Vitesse radiale", "u", "m/s", -0.6, 0.6, 0.05),
      parameter("radius", "Rayon initial", "r₀", "m", 0.5, 3.5, 0.1),
    ],
    defaults: { omega: 0.8, radialSpeed: 0.3, radius: 1.1 },
    evaluate(time, p) {
      return {
        frame: {
          origin: { ...ZERO }, velocity: { ...ZERO }, acceleration: { ...ZERO },
          theta: p.omega * time, omega: p.omega, alpha: 0,
        },
        particle: {
          position: { x: p.radius + p.radialSpeed * time, y: 0 },
          velocity: { x: p.radialSpeed, y: 0 },
          acceleration: { ...ZERO },
        },
      };
    },
  },
  {
    id: "accelerated-rotation",
    title: "Rotation accélérée",
    shortTitle: "Rotation non uniforme",
    description: "R′ tourne de plus en plus vite. Le point fixé reçoit à la fois le terme de rotation non uniforme, tangentiel, et le terme d’entraînement centripète.",
    learningGoal: "Distinguer le terme de rotation non uniforme, tangent, du terme d’entraînement centripète, radial.",
    duration: 7,
    parameters: [
      parameter("omega0", "Vitesse angulaire initiale", "ω₀", "rad/s", -1.2, 1.2, 0.05),
      parameter("alpha", "Accélération angulaire", "α", "rad/s²", -0.5, 0.5, 0.025),
      parameter("radius", "Distance à O′", "r₀", "m", 0.5, 3.5, 0.1),
    ],
    defaults: { omega0: 0.25, alpha: 0.16, radius: 2.1 },
    evaluate(time, p) {
      return {
        frame: {
          origin: { ...ZERO }, velocity: { ...ZERO }, acceleration: { ...ZERO },
          theta: p.omega0 * time + 0.5 * p.alpha * time ** 2,
          omega: p.omega0 + p.alpha * time,
          alpha: p.alpha,
        },
        particle: {
          position: { x: p.radius, y: 0 }, velocity: { ...ZERO }, acceleration: { ...ZERO },
        },
      };
    },
  },
  {
    id: "general-motion",
    title: "Mouvement général",
    shortTitle: "Tous les termes",
    description: "Translation accélérée, rotation non uniforme et mouvement relatif courbe se combinent dans une même situation.",
    learningGoal: "Construire vectoriellement l’accélération absolue à partir des cinq contributions.",
    duration: 7,
    parameters: [
      parameter("originAcceleration", "Accélération de O′", "A₀", "m/s²", -0.35, 0.35, 0.025),
      parameter("omega0", "Vitesse angulaire initiale", "ω₀", "rad/s", -1.1, 1.1, 0.05),
      parameter("alpha", "Accélération angulaire", "α", "rad/s²", -0.35, 0.35, 0.025),
      parameter("relativeSpeed", "Vitesse radiale", "u", "m/s", -0.45, 0.45, 0.05),
    ],
    defaults: { originAcceleration: 0.12, omega0: 0.5, alpha: 0.08, relativeSpeed: 0.2 },
    evaluate(time, p) {
      const transverseAmplitude = 0.55;
      const frequency = 0.8;
      return {
        frame: {
          origin: { x: -1.6 + 0.5 * p.originAcceleration * time ** 2, y: -0.8 },
          velocity: { x: p.originAcceleration * time, y: 0 },
          acceleration: { x: p.originAcceleration, y: 0 },
          theta: p.omega0 * time + 0.5 * p.alpha * time ** 2,
          omega: p.omega0 + p.alpha * time,
          alpha: p.alpha,
        },
        particle: {
          position: { x: 1.2 + p.relativeSpeed * time, y: 0.9 + transverseAmplitude * Math.sin(frequency * time) },
          velocity: { x: p.relativeSpeed, y: transverseAmplitude * frequency * Math.cos(frequency * time) },
          acceleration: { x: 0, y: -transverseAmplitude * frequency ** 2 * Math.sin(frequency * time) },
        },
      };
    },
  },
];

export function scenarioById(id: string): RelativeMotionScenario {
  return RELATIVE_MOTION_SCENARIOS.find((scenario) => scenario.id === id) ?? RELATIVE_MOTION_SCENARIOS[3]!;
}

export function sampleScenario(
  scenario: RelativeMotionScenario,
  parameters: Record<string, number>,
  sampleCount = 180,
): Array<{ time: number; state: MotionState; result: PhysicsResult }> {
  return Array.from({ length: Math.max(2, sampleCount) }, (_, index) => {
    const time = (index / (Math.max(2, sampleCount) - 1)) * scenario.duration;
    const state = scenario.evaluate(time, parameters);
    return { time, state, result: computeRelativeMotion(state) };
  });
}
