import { html, render } from "lit-html";
import {
  concreteMember,
  type ConcreteMemberParams,
} from "../../components/design/concrete-member/concreteMember";
import type {
  ActiveAnalysis,
  LineElementForces,
} from "../../components/design/data-model";

const form = getElement<HTMLFormElement>("beam-form");
const reportContainer = getElement<HTMLDivElement>("report");
const inputStatus = getElement<HTMLSpanElement>("input-status");

let updateTimer: number | undefined;

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required element #${id}`);
  return element as T;
}

function getNumber(data: FormData, name: string): number {
  const value = Number(data.get(name));
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a valid number.`);
  }
  return value;
}

function buildComponentInput() {
  const data = new FormData(form);
  const params: ConcreteMemberParams = {
    ...concreteMember.defaultParams,
    width: getNumber(data, "width"),
    depth: getNumber(data, "depth"),
    cover: getNumber(data, "cover"),
    steelArea: getNumber(data, "steelArea"),
    stirrupArea: getNumber(data, "stirrupArea"),
    creepCoefficient: getNumber(data, "creepCoefficient"),
    lengthFactor: getNumber(data, "lengthFactor"),
    concreteGrade: String(data.get("concreteGrade")),
    steelGrade: String(data.get("steelGrade")),
    braced: data.has("braced"),
  };

  if (params.cover >= Math.min(params.width, params.depth) / 2) {
    throw new Error("Cover must be less than half the smallest section dimension.");
  }

  const axialForce = getNumber(data, "axialForce");
  const mzStart = getNumber(data, "mzStart");
  const mzMid = getNumber(data, "mzMid");
  const mzEnd = getNumber(data, "mzEnd");
  const myStart = getNumber(data, "myStart");
  const myMid = getNumber(data, "myMid");
  const myEnd = getNumber(data, "myEnd");
  const vyStart = getNumber(data, "vyStart");
  const vyEnd = getNumber(data, "vyEnd");
  const vzStart = getNumber(data, "vzStart");
  const vzEnd = getNumber(data, "vzEnd");

  // Two analysis elements preserve the start, midspan, and end moments while
  // matching the LineElementForces contract consumed by concrete-member.
  const lineElementForces: LineElementForces = {
    elementIndices: [0, 1],
    elementForces: [
      {
        N: [axialForce, axialForce],
        Vy: [vyStart, 0],
        Vz: [vzStart, 0],
        Mx: [0, 0],
        My: [myStart, myMid],
        Mz: [mzStart, mzMid],
      },
      {
        N: [axialForce, axialForce],
        Vy: [0, vyEnd],
        Vz: [0, vzEnd],
        Mx: [0, 0],
        My: [myMid, myEnd],
        Mz: [mzMid, mzEnd],
      },
    ],
  };

  return {
    params,
    lineElementForces,
    length: getNumber(data, "length"),
    activeAnalysis: String(data.get("activeAnalysis")) as ActiveAnalysis,
  };
}

function runDesign(showValidation = false) {
  if (!form.checkValidity()) {
    if (showValidation) form.reportValidity();
    inputStatus.textContent = "Incomplete input";
    inputStatus.classList.add("has-error");
    return;
  }

  try {
    const input = buildComponentInput();
    const design = concreteMember.getDesign!(input);
    const componentReport = concreteMember.getReport!({
      params: input.params,
      design,
    });
    const utilization = design.utilization;
    const passed = Number.isFinite(utilization) && utilization <= 1;

    render(
      html`
        <div class="result-summary ${passed ? "result-pass" : "result-fail"}">
          <div>
            <span class="result-kicker">Governing check</span>
            <strong>${design.governingCheck}</strong>
          </div>
          <div class="utilization-block">
            <span>Utilization</span>
            <strong>${Number.isFinite(utilization)
              ? `${(utilization * 100).toFixed(1)}%`
              : "UNSTABLE"}</strong>
          </div>
        </div>
        <div class="component-report">${componentReport}</div>
      `,
      reportContainer,
    );

    inputStatus.textContent = "Up to date";
    inputStatus.classList.remove("has-error", "is-dirty");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    render(
      html`
        <div class="report-error" role="alert">
          <strong>The component could not run.</strong>
          <p>${message}</p>
        </div>
      `,
      reportContainer,
    );
    inputStatus.textContent = "Check inputs";
    inputStatus.classList.remove("is-dirty");
    inputStatus.classList.add("has-error");
  }
}

function scheduleDesign() {
  inputStatus.textContent = "Updating…";
  inputStatus.classList.remove("has-error");
  inputStatus.classList.add("is-dirty");
  window.clearTimeout(updateTimer);
  updateTimer = window.setTimeout(runDesign, 180);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  window.clearTimeout(updateTimer);
  runDesign(true);
});

form.addEventListener("input", scheduleDesign);
form.addEventListener("change", scheduleDesign);
form.addEventListener("reset", () => window.setTimeout(runDesign));

runDesign();
