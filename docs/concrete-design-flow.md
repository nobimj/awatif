# Concrete Design Component Data Flow

This document explains how values reach the concrete design component, which function is the main entry point, what values are passed into it, and what values come back out.

## High-level flow

```text
main.ts reactive design derivation
  -> getDesigns(...)
    -> look up component.templateId in templates[ComponentsType.DESIGN]
      -> concreteMember.getDesign(...)
        -> getDesign(...) in components/design/concrete-member/getDesign.ts
          -> returns ConcreteMemberDesign
    -> stores result in Map<lineId, designResult>
  -> geometry.designs.val receives that map
```

The important distinction is:

- `getDesigns` is the orchestration function that scans all design components and calls each selected design template.
- `concreteMember.getDesign` is the concrete member template hook.
- `getDesign` in `components/design/concrete-member/getDesign.ts` is the concrete member's main calculation entry function.

## Where the concrete member is selected

The initial model in `main.ts` creates a design component with:

```ts
{
  name: "Concrete Member",
  templateId: "concrete-member",
  geometry: [1],
}
```

This means the design component uses the `concrete-member` template and applies it to geometry line `1`.

The `templates` registry maps that `templateId` to the concrete member template object:

```ts
["concrete-member", concreteMember]
```

inside the `ComponentsType.DESIGN` template map.

## Function that passes values into the concrete design component

The direct caller is `getDesigns` in `components/design/getDesigns.ts`.

`main.ts` calls `getDesigns` from a VanJS derived computation and assigns its return value to `geometry.designs.val`:

```ts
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
```

So the values initially passed from `main.ts` into the design pipeline are:

| Value | Source in `main.ts` | Purpose |
| --- | --- | --- |
| `mesh.nodes.val` | Current mesh node coordinates | Used to calculate member length. |
| `mesh.elements.val` | Current mesh element connectivity | Used with nodes to calculate member length. |
| `mesh.geometryMapping.val` | Mapping from geometry IDs to mesh IDs | Used to convert a geometry line ID into mesh element indices. |
| `mesh.internalForces.val` | Analysis internal force results | Used as the force demand for design checks. |
| `components.val` | Current component map | Used to find design components, their templates, geometry, and params. |
| `templates` | Template registry | Used to turn `templateId: "concrete-member"` into the actual `concreteMember` template object. |

## What `getDesigns` does before calling concrete design

`getDesigns` performs these steps:

1. Reads all design components from `components.get(ComponentsType.DESIGN)`.
2. Reads `internalForces` from the mesh input. If there are no internal forces, it returns an empty map.
3. Reads `lineToElements` from `mesh.geometryMapping`.
4. Builds an optional `lineToImperfections` lookup from imperfection components.
5. For each design component, looks up its template from `templates.get(ComponentsType.DESIGN)?.get(component.templateId)`.
6. For each line ID in `component.geometry`, uses `lineToElements.get(lineId)` to find the mesh elements belonging to that geometry line.
7. Collects the internal forces for those element indices.
8. Calculates the total line length by summing the lengths of the mapped mesh elements from `mesh.nodes` and `mesh.elements`.
9. Calls the template's `getDesign` function.
10. Stores the returned design result in `designResults` under the geometry `lineId`.

The actual call into the concrete design template is:

```ts
const designResult = template.getDesign({
  params: { ...template.defaultParams, ...component.params },
  lineElementForces,
  length,
  activeAnalysis: activeAnalysis ?? "linear",
  imperfections: lineToImperfections.get(lineId),
});
```

For a component whose `templateId` is `"concrete-member"`, `template` is the `concreteMember` object, and this call resolves to `concreteMember.getDesign(...)`.

## Main entry function in the concrete component

The concrete member template is exported from `components/design/concrete-member/concreteMember.ts` as `concreteMember`.

That object exposes several template hooks:

- `getParamsTemplate` for editing/displaying parameters in the UI.
- `getElementsProps` for analysis element properties.
- `getDesign` for concrete design calculations.
- `getReport` for rendering report output.
- `getSection` for section geometry visualization.

The main design calculation entry point is the `getDesign` function exported by `components/design/concrete-member/getDesign.ts` and attached to the template as `getDesign`.

Its signature is:

```ts
export function getDesign({
  params,
  lineElementForces,
  length,
  activeAnalysis,
  imperfections,
}: {
  params: ConcreteMemberParams;
  lineElementForces: LineElementForces;
  length: number;
  activeAnalysis: ActiveAnalysis;
  imperfections?: ImperfectionsParams;
}): ConcreteMemberDesign
```

## Inputs passed to concrete `getDesign`

| Input | Built by | Meaning |
| --- | --- | --- |
| `params` | `getDesigns`, by merging `{ ...template.defaultParams, ...component.params }` | Concrete member parameters. Defaults come from `concreteMember.defaultParams`; user/component overrides come from `component.params`. |
| `lineElementForces` | `getDesigns` | Object containing `elementIndices` and `elementForces` for all mesh elements mapped to the selected geometry line. |
| `length` | `getDesigns` | Total physical length of the geometry line, calculated by summing mapped mesh element lengths. |
| `activeAnalysis` | `getDesigns` | Either the supplied `activeAnalysis` value or `"linear"` by default. |
| `imperfections` | `getDesigns` | Optional imperfection parameters for the same geometry line, if an imperfection component is assigned. |

### Concrete parameter defaults

If the component does not provide `component.params`, the concrete design uses these defaults from `concreteMember.defaultParams`:

| Parameter | Default | Meaning |
| --- | ---: | --- |
| `width` | `350` | Section width in mm. |
| `depth` | `350` | Section depth in mm. |
| `concreteGrade` | `"C30"` | Concrete grade. |
| `steelGrade` | `"S500"` | Reinforcement steel grade. |
| `steelArea` | `2500` | Reinforcement area in mm². |
| `cover` | `30` | Nominal cover in mm. |
| `lengthFactor` | `2` | Effective-length factor `l0/l`. |
| `creepCoefficient` | `0` | Effective creep coefficient. |
| `braced` | `true` | Whether the member is braced. |
| `stirrupArea` | `500` | Shear reinforcement `Asw/s` in mm²/m. |

## What concrete `getDesign` calculates

The concrete member `getDesign` function converts the passed input into a complete `ConcreteMemberDesign` result. At a high level it calculates:

1. Geometry values such as section area, effective depths, and member length.
2. Material strengths and stiffness values from the selected concrete and steel grades.
3. Axial force, end moments, maximum moments, and shear forces from `lineElementForces`.
4. Linear-analysis slenderness and moment magnification values when `activeAnalysis === "linear"`.
5. Design moments about the z-axis and y-axis.
6. Section capacity, axial capacity, moment capacities, and interaction curve data.
7. Biaxial bending utilization.
8. Shear capacities and shear utilizations in both principal directions.
9. The governing utilization and governing check name.

## Output values

The concrete entry function returns a `ConcreteMemberDesign` object.

Important output groups include:

| Output group | Example fields | Meaning |
| --- | --- | --- |
| Metadata | `annex`, `activeAnalysis`, `braced`, `imperfections` | Design context used for the check. |
| Geometry | `l`, `d`, `d_y` | Member length and effective depths. |
| Materials | `fck`, `fcd`, `fyk`, `fyd`, `Ecm` | Concrete and steel strength/stiffness values. |
| Stiffness | `EI`, `EIelastic`, `Kc`, `rho` | Nominal/elastic stiffness and reinforcement ratio. |
| Internal forces | `startN`, `endN`, `startMz`, `endMz`, `startMy`, `endMy`, `maxAnalysisMoment`, `maxAnalysisMomentY`, `VEd`, `VEd_z` | Demands extracted from analysis results. |
| Slenderness/design moment | `l0`, `lambda`, `lambdaLim`, `isSlender`, `MEd`, `MEdy`, `governingCase`, `governingCaseY` | Linear-analysis moment magnification and design moments. |
| Section capacity | `NEd`, `NRd`, `MRd`, `MRdy`, `xNeutral`, `interactionCurve`, `sectionUtilization` | Axial/moment capacity checks. |
| Biaxial check | `NRd0`, `biaxialExponent`, `biaxialRatio`, `biaxialUtilization` | Combined y/z bending check. |
| Shear check | `VRd_c`, `VRd_s`, `VRd_max`, `shearUtilization`, `VRd_c_y`, `VRd_s_y`, `VRd_max_y`, `shearUtilizationY` | Shear capacity results in both directions. |
| Overall result | `utilization`, `governingCheck` | Final governing utilization and check type. |

`getDesigns` stores this returned object in a `Map<number, Record<string, any>>`, keyed by the original geometry `lineId`. If multiple design components affect the same line, it keeps the result with the higher `utilization`.

## Where output goes next

`main.ts` assigns the returned map to:

```ts
geometry.designs.val
```

That map is then passed to UI/report code when the Report canvas is opened:

```ts
getReport({
  components: components.val,
  geometryMapping: mesh.geometryMapping.val,
  internalForces: mesh.internalForces.val,
  designs: geometry.designs.val,
  templates,
  activeLoadCase: display.loadCase?.val,
});
```

So the concrete design result is available through `geometry.designs.val.get(lineId)` and is also supplied to report generation.
