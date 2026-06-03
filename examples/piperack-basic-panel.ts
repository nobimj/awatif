import van, { type State } from "vanjs-core";
import type { PiperackBasicParams } from "./piperack-basic";

const { div, h2, input, label, span } = van.tags;

type NumericParam = keyof PiperackBasicParams;

type Field = {
  key: NumericParam;
  label: string;
  step: string;
  min: string;
  integer?: boolean;
};

const FIELDS: Field[] = [
  { key: "baySpacing", label: "Bay spacing (m)", step: "0.5", min: "0.5" },
  {
    key: "numberOfBays",
    label: "Number of bays",
    step: "1",
    min: "1",
    integer: true,
  },
  {
    key: "numberOfTiers",
    label: "Number of tiers",
    step: "1",
    min: "1",
    integer: true,
  },
  { key: "tierHeight", label: "Tier height (m)", step: "0.5", min: "0.5" },
  { key: "rackWidth", label: "Rack width (m)", step: "0.5", min: "0.5" },
  { key: "deadLoad", label: "Dead load (kN/m)", step: "1", min: "0" },
  { key: "liveLoad", label: "Live load (kN/m)", step: "1", min: "0" },
];

export function getPiperackBasicPanel({
  params,
}: {
  params: State<PiperackBasicParams>;
}): HTMLElement {
  return div(
    {
      style: `
        position: absolute;
        top: 16px;
        left: 16px;
        z-index: 10;
        width: 240px;
        padding: 12px;
        border-radius: 8px;
        background: rgba(20, 20, 20, 0.86);
        color: white;
        font: 13px system-ui, sans-serif;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      `,
    },
    h2(
      {
        style:
          "font-size: 14px; margin: 0 0 10px; font-weight: 600; color: white;",
      },
      "piperack-basic",
    ),
    ...FIELDS.map((field) => getField({ field, params })),
  );
}

function getField({
  field,
  params,
}: {
  field: Field;
  params: State<PiperackBasicParams>;
}) {
  return label(
    {
      style: `
        display: grid;
        grid-template-columns: 1fr 84px;
        gap: 8px;
        align-items: center;
        margin: 8px 0;
      `,
    },
    span(field.label),
    input({
      type: "number",
      min: field.min,
      step: field.step,
      value: String(params.rawVal[field.key]),
      style: `
        width: 100%;
        box-sizing: border-box;
        border: 1px solid rgba(255, 255, 255, 0.24);
        border-radius: 4px;
        padding: 4px 6px;
        color: white;
        background: rgba(255, 255, 255, 0.12);
      `,
      oninput: (event) => {
        const value = (event.target as HTMLInputElement).valueAsNumber;
        if (!Number.isFinite(value)) return;

        const min = Number(field.min);
        const clampedValue = Math.max(min, value);
        const nextValue = field.integer
          ? Math.round(clampedValue)
          : clampedValue;

        (event.target as HTMLInputElement).value = String(nextValue);
        params.val = { ...params.val, [field.key]: nextValue };
      },
    }),
  );
}
