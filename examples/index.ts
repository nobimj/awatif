import {
  createPiperackBasicExample,
  DEFAULT_PIPERACK_BASIC_PARAMS,
  type ExampleModel,
  type PiperackBasicParams,
} from "./piperack-basic";

export type { ExampleModel, PiperackBasicParams } from "./piperack-basic";
export { createPiperackBasicExample, DEFAULT_PIPERACK_BASIC_PARAMS };

export const examples = new Map<
  string,
  (params?: URLSearchParams) => ExampleModel
>([
  ["piperack-basic", (params) => createPiperackBasicExample(getParams(params))],
]);

export function getExampleFromUrl(): ExampleModel {
  const params = new URLSearchParams(window.location.search);
  const exampleName = params.get("example") ?? "piperack-basic";
  const createExample =
    examples.get(exampleName) ?? examples.get("piperack-basic")!;
  return createExample(params);
}

export function getPiperackBasicParamsFromUrl(): PiperackBasicParams {
  const params = new URLSearchParams(window.location.search);
  return getParams(params);
}

function getParams(params: URLSearchParams | undefined): PiperackBasicParams {
  return {
    baySpacing:
      getNumberParam(params, "baySpacing") ??
      DEFAULT_PIPERACK_BASIC_PARAMS.baySpacing,
    numberOfBays:
      getIntegerParam(params, "numberOfBays") ??
      DEFAULT_PIPERACK_BASIC_PARAMS.numberOfBays,
    numberOfTiers:
      getIntegerParam(params, "numberOfTiers") ??
      DEFAULT_PIPERACK_BASIC_PARAMS.numberOfTiers,
    tierHeight:
      getNumberParam(params, "tierHeight") ??
      DEFAULT_PIPERACK_BASIC_PARAMS.tierHeight,
    rackWidth:
      getNumberParam(params, "rackWidth") ??
      DEFAULT_PIPERACK_BASIC_PARAMS.rackWidth,
    deadLoad:
      getNonNegativeNumberParam(params, "deadLoad") ??
      DEFAULT_PIPERACK_BASIC_PARAMS.deadLoad,
    liveLoad:
      getNonNegativeNumberParam(params, "liveLoad") ??
      DEFAULT_PIPERACK_BASIC_PARAMS.liveLoad,
  };
}

function getNumberParam(
  params: URLSearchParams | undefined,
  key: string,
): number | undefined {
  const raw = params?.get(key);
  if (!raw) return undefined;

  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

function getNonNegativeNumberParam(
  params: URLSearchParams | undefined,
  key: string,
): number | undefined {
  const raw = params?.get(key);
  if (!raw) return undefined;

  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

function getIntegerParam(
  params: URLSearchParams | undefined,
  key: string,
): number | undefined {
  const value = getNumberParam(params, key);
  return value === undefined ? undefined : Math.max(1, Math.round(value));
}
