// Positions are in meters and forces are in Kilo-Newton,
// everything else propogate from these two assumptions
import van from "vanjs-core";
import {
  Components,
  getMesh,
  getLoads,
  getSupports,
  getReleases,
  getElementsProps,
  getReport,
  getPositionsAndForcesCpp,
  initPositionsAndForcesCpp,
  getReactions,
  getDesigns,
  Geometry,
  Mesh,
  ComponentsType,
  LoadSelection,
  templates,
} from "@awatif/components";
import {
  getDisplay,
  getLayout,
  getViewer,
  getComponents,
  Display,
  getCanvas,
  getCanvasBar,
  AnalysisStatus,
  setupUndo,
} from "@awatif/ui";
import {
  createPiperackBasicExample,
  getPiperackBasicParamsFromUrl,
} from "./examples";
import { getPiperackBasicPanel } from "./examples/piperack-basic-panel";

await initPositionsAndForcesCpp();

const piperackParams = van.state(getPiperackBasicParamsFromUrl());
const example = createPiperackBasicExample(piperackParams.val);
document.title = `Awatif - ${example.name}`;

const geometry: Geometry = {
  points: van.state(example.points),
  lines: van.state(example.lines),
  selection: van.state(null),
  designs: van.state(new Map()),
};

const components: Components = van.state(example.components);

const display: Display = {
  grid: {
    size: van.state(example.gridSize ?? 10),
    spacing: van.state(0.5),
  },
  displayScale: van.state(1),
  deformationScale: van.state(1),
  view2D: van.state(false),
  geometry: van.state(true),
  mesh: van.state(true),
  deformedShape: van.state(true),
  loads: van.state(true),
  supports: van.state(true),
  releases: van.state(true),
  lineIndex: van.state(false),
  pointIndex: van.state(false),
  orientation: van.state(false),
  extrude: van.state(false),
  pointResult: van.state("None"),
  lineResult: van.state("None"),
  loadCase: van.state<LoadSelection>("dead"),
};

const mesh: Mesh = {
  nodes: van.state([]),
  elements: van.state([]),
  geometryMapping: van.state({
    pointToNodes: new Map(),
    lineToElements: new Map(),
  }),
  loads: van.state(new Map()),
  supports: van.state(new Map()),
  releases: van.state(new Map()),
  elementsProps: van.state(new Map()),
  positions: van.state([]),
  displacements: van.state([]),
  reactions: van.state([]),
  internalForces: van.state(new Map()),
};

const analysisStatus: AnalysisStatus = van.state({ success: true });

van.derive(() => {
  const updatedExample = createPiperackBasicExample(piperackParams.val);

  document.title = `Awatif - ${updatedExample.name}`;
  geometry.points.val = updatedExample.points;
  geometry.lines.val = updatedExample.lines;
  geometry.selection.val = null;
  components.val = updatedExample.components;
  display.grid.size.val = updatedExample.gridSize ?? 10;
});

setupUndo({ geometry, components });

// Events
// Analysis events
van.derive(() => {
  const assignedLineIds = new Set<number>();
  (components.val.get(ComponentsType.DESIGN) ?? []).forEach((c) =>
    c.geometry.forEach((id) => assignedLineIds.add(id)),
  );
  const unassignedLines = [...geometry.lines.val.keys()].filter(
    (id) => !assignedLineIds.has(id),
  );
  const warningPayload = unassignedLines.length > 0 ? { unassignedLines } : {};

  try {
    // Mesh events
    const meshData = getMesh({
      geometry: {
        points: geometry.points.val,
        lines: geometry.lines.val,
      },
      components: components.val,
      templates,
    });

    mesh.nodes.val = meshData.nodes;
    mesh.elements.val = meshData.elements;
    mesh.geometryMapping.val = meshData.geometryMapping;

    // Loads events
    mesh.loads.val = getLoads({
      components: components.val,
      geometryMapping: mesh.geometryMapping.val,
      templates,
      activeLoadCase: display.loadCase?.val,
      nodes: mesh.nodes.val,
      elements: mesh.elements.val,
    });

    // Supports events
    mesh.supports.val = getSupports({
      components: components.val,
      geometryMapping: mesh.geometryMapping.val,
      templates,
    });

    // Releases events
    mesh.releases.val = getReleases({
      components: components.val,
      geometryMapping: mesh.geometryMapping.val,
      templates,
    });

    // Elements properties events
    mesh.elementsProps.val = getElementsProps({
      components: components.val,
      geometryMapping: mesh.geometryMapping.val,
      templates,
    });

    // Positions events
    const { positions, internalForces } = getPositionsAndForcesCpp(
      mesh.nodes.val,
      mesh.elements.val,
      mesh.loads.val,
      mesh.supports.val,
      mesh.elementsProps.val,
      mesh.releases.val,
    );

    mesh.positions.val = positions;
    mesh.internalForces.val = internalForces;
    mesh.reactions.val = getReactions(
      mesh.nodes.val,
      mesh.elements.val,
      mesh.internalForces.val,
      mesh.loads.val,
      mesh.supports.val,
    );

    analysisStatus.val = { success: true, ...warningPayload };
  } catch (e) {
    mesh.positions.val = [];
    mesh.displacements.val = [];
    mesh.reactions.val = [];
    mesh.internalForces.val = new Map();

    analysisStatus.val = { success: false, ...warningPayload };
  }
});

// Designs events
van.derive(() => {
  geometry.designs.val = getDesigns({
    mesh: {
      nodes: mesh.nodes.val,
      elements: mesh.elements.val,
      geometryMapping: mesh.geometryMapping.val,
      internalForces: mesh.internalForces.val,
    },
    components: components.val,
    templates,
  });
});

// Components events
const componentsBarMode = van.state<ComponentsType | null>(null);
van.derive(() => {
  if (componentsBarMode.val === ComponentsType.LOADS) display.loads.val = true;
  if (componentsBarMode.val === ComponentsType.SUPPORTS)
    display.supports.val = true;
});

// Canvas events
const canvas = van.state<HTMLDivElement | null>(null);
const canvasButton = van.state<string | null>(null);
van.derive(() => {
  if (canvasButton.val === "Report") {
    display.lineIndex.val = true;

    canvas.val = getReport({
      components: components.val,
      geometryMapping: mesh.geometryMapping.val,
      internalForces: mesh.internalForces.val,
      designs: geometry.designs.val,
      templates,
      activeLoadCase: display.loadCase?.val,
    });
  } else {
    display.lineIndex.val = false;

    canvas.val = null;
  }
});

// HTML structure
document.body.append(
  getLayout({
    viewer: getViewer({ geometry, mesh, components, display, templates }),
    display: getDisplay({ display }),
    header: [
      getCanvasBar({
        canvasButton,
        buttons: ["Report"],
      }),
    ],
    canvas: getCanvas({ canvas, canvasButton }),
    components: getComponents({
      geometry,
      components,
      componentsBarMode,
      templates,
      analysisStatus,
      display,
    }),
  }),
  getPiperackBasicPanel({ params: piperackParams }),
);
