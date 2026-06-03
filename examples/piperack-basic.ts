import { ComponentsType, type ComponentEntry } from "@awatif/components";

export type ExampleModel = {
  name: string;
  description: string;
  points: Map<number, [number, number, number]>;
  lines: Map<number, [number, number]>;
  components: Map<ComponentsType, ComponentEntry[]>;
  gridSize?: number;
};

export type PiperackBasicParams = {
  baySpacing: number;
  numberOfBays: number;
  numberOfTiers: number;
  tierHeight: number;
  rackWidth: number;
  deadLoad: number;
  liveLoad: number;
};

export const DEFAULT_PIPERACK_BASIC_PARAMS: PiperackBasicParams = {
  baySpacing: 6,
  numberOfBays: 2,
  numberOfTiers: 1,
  tierHeight: 5,
  rackWidth: 4,
  deadLoad: 12,
  liveLoad: 5,
};

const STEEL_MEMBER_PROPS = {
  elasticity: 200000, // MPa
  area: 84.5, // cm²
  momentInertiaZ: 8360, // cm⁴
  momentInertiaY: 2520, // cm⁴
  shearModulus: 76900, // MPa
  torsionalConstant: 74.6, // cm⁴
};

export function createPiperackBasicExample(
  params: Partial<PiperackBasicParams> = {},
): ExampleModel {
  const {
    baySpacing,
    numberOfBays,
    numberOfTiers,
    tierHeight,
    rackWidth,
    deadLoad,
    liveLoad,
  } = { ...DEFAULT_PIPERACK_BASIC_PARAMS, ...params };

  const frameCount = numberOfBays + 1;
  const points = new Map<number, [number, number, number]>();
  const lines = new Map<number, [number, number]>();
  const basePointIds: number[] = [];
  const tierPointIds: number[][][] = [];
  const allLineIds: number[] = [];
  const longitudinalLineIds: number[] = [];

  let pointId = 1;
  let lineId = 1;

  const addPoint = (point: [number, number, number]) => {
    const id = pointId++;
    points.set(id, point);
    return id;
  };

  const addLine = (start: number, end: number) => {
    const id = lineId++;
    lines.set(id, [start, end]);
    allLineIds.push(id);
    return id;
  };

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
    const x = frameIndex * baySpacing;
    tierPointIds[frameIndex] = [];

    for (let tierIndex = 0; tierIndex <= numberOfTiers; tierIndex++) {
      const z = tierIndex * tierHeight;
      const leftPointId = addPoint([x, 0, z]);
      const rightPointId = addPoint([x, rackWidth, z]);

      tierPointIds[frameIndex][tierIndex] = [leftPointId, rightPointId];

      if (tierIndex === 0) {
        basePointIds.push(leftPointId, rightPointId);
      }
    }

    for (let tierIndex = 0; tierIndex < numberOfTiers; tierIndex++) {
      const [leftBottom, rightBottom] = tierPointIds[frameIndex][tierIndex];
      const [leftTop, rightTop] = tierPointIds[frameIndex][tierIndex + 1];

      addLine(leftBottom, leftTop);
      addLine(rightBottom, rightTop);
    }

    for (let tierIndex = 1; tierIndex <= numberOfTiers; tierIndex++) {
      const [leftPointId, rightPointId] = tierPointIds[frameIndex][tierIndex];
      addLine(leftPointId, rightPointId);
    }
  }

  for (let bayIndex = 0; bayIndex < numberOfBays; bayIndex++) {
    for (let tierIndex = 1; tierIndex <= numberOfTiers; tierIndex++) {
      longitudinalLineIds.push(
        addLine(
          tierPointIds[bayIndex][tierIndex][0],
          tierPointIds[bayIndex + 1][tierIndex][0],
        ),
      );
      longitudinalLineIds.push(
        addLine(
          tierPointIds[bayIndex][tierIndex][1],
          tierPointIds[bayIndex + 1][tierIndex][1],
        ),
      );
    }
  }

  const meshDivisions = Math.max(2, Math.round(baySpacing / 1.5));

  const components = new Map<ComponentsType, ComponentEntry[]>([
    [
      ComponentsType.LOADS,
      [
        {
          name: "Pipe Operating Load",
          templateId: "distributed-load",
          geometry: longitudinalLineIds,
          loadCase: "dead",
          params: {
            w: -deadLoad,
            direction: "global-z",
          },
        },
        {
          name: "Pipe Live Load",
          templateId: "distributed-load",
          geometry: longitudinalLineIds,
          loadCase: "live",
          params: {
            w: -liveLoad,
            direction: "global-z",
          },
        },
      ],
    ],
    [
      ComponentsType.SUPPORTS,
      [
        {
          name: "Fixed Base Plates",
          templateId: "point-support",
          geometry: basePointIds,
          params: {
            type: "fixed",
          },
        },
      ],
    ],
    [
      ComponentsType.MESH,
      [
        {
          name: "Frame Mesh",
          templateId: "line-mesh",
          geometry: allLineIds,
          params: {
            divisions: meshDivisions,
          },
        },
      ],
    ],
    [
      ComponentsType.DESIGN,
      [
        {
          name: "Steel Members",
          templateId: "generic-member",
          geometry: allLineIds,
          params: STEEL_MEMBER_PROPS,
        },
      ],
    ],
  ]);

  return {
    name: "piperack-basic",
    description: `${numberOfBays}-bay, ${numberOfTiers}-tier steel pipe rack`,
    points,
    lines,
    components,
    gridSize: Math.max(10, numberOfBays * baySpacing + rackWidth + 2),
  };
}
