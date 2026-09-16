import type { KinematicsParameters, KinematicsState } from "../simulations/kinematics-1d/model";

interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  annotations: { readOnlyHint: boolean; untrustedContentHint: boolean };
  execute(input: unknown): unknown;
}

interface ModelContext {
  registerTool(tool: ToolDefinition, options?: { signal?: AbortSignal }): void | Promise<void>;
}

type ToolDocument = Document & { modelContext?: ModelContext };

interface WebMcpActions {
  setParameters(parameters: Partial<KinematicsParameters>): KinematicsParameters;
  control(action: "play" | "pause" | "reset"): void;
  getSnapshot(): { parameters: KinematicsParameters; state: KinematicsState; running: boolean };
}

const limits: Record<keyof KinematicsParameters, [number, number]> = {
  x0: [-10, 10],
  v0: [-10, 10],
  a: [-5, 5],
  duration: [2, 30],
  timeScale: [0.25, 3],
};

export function registerWebMcpTools(actions: WebMcpActions): void {
  const context = (document as ToolDocument).modelContext;
  if (!context?.registerTool) return;
  const lifecycle = new AbortController();

  const register = (tool: ToolDefinition) => {
    try {
      void Promise.resolve(context.registerTool(tool, { signal: lifecycle.signal })).catch(() => undefined);
    } catch {
      // WebMCP est optionnel; l'interface visible reste pleinement fonctionnelle.
    }
  };

  register({
    name: "set_kinematics_parameters",
    title: "Régler la simulation",
    description: "Modifie un ou plusieurs paramètres physiques visibles, puis remet la simulation à t=0.",
    inputSchema: {
      type: "object",
      properties: {
        x0: { type: "number", minimum: -10, maximum: 10 },
        v0: { type: "number", minimum: -10, maximum: 10 },
        a: { type: "number", minimum: -5, maximum: 5 },
        duration: { type: "number", minimum: 2, maximum: 30 },
        timeScale: { type: "number", minimum: 0.25, maximum: 3 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, untrustedContentHint: false },
    execute(input) {
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new Error("Les paramètres doivent être fournis sous forme d'objet.");
      }
      const parsed: Partial<KinematicsParameters> = {};
      for (const [key, value] of Object.entries(input)) {
        if (!(key in limits) || typeof value !== "number" || !Number.isFinite(value)) {
          throw new Error(`Paramètre invalide: ${key}`);
        }
        const [min, max] = limits[key as keyof KinematicsParameters];
        if (value < min || value > max) throw new Error(`${key} doit être compris entre ${min} et ${max}.`);
        parsed[key as keyof KinematicsParameters] = value;
      }
      return actions.setParameters(parsed);
    },
  });

  register({
    name: "control_kinematics_simulation",
    title: "Piloter la simulation",
    description: "Démarre, met en pause ou remet à zéro la simulation visible.",
    inputSchema: {
      type: "object",
      properties: { action: { type: "string", enum: ["play", "pause", "reset"] } },
      required: ["action"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, untrustedContentHint: false },
    execute(input) {
      const action = (input as { action?: unknown } | null)?.action;
      if (action !== "play" && action !== "pause" && action !== "reset") {
        throw new Error("Action attendue: play, pause ou reset.");
      }
      actions.control(action);
      return actions.getSnapshot();
    },
  });

  register({
    name: "read_kinematics_state",
    title: "Lire l'état de la simulation",
    description: "Retourne les paramètres et les valeurs instantanées actuellement visibles.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: false },
    execute: () => actions.getSnapshot(),
  });
}
