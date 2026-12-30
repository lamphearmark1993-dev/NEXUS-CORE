import { describe, expect, it } from "vitest";
import { helperCatalog, HELPER_COUNT } from "../../src/agents/catalog.js";
import { classifyApproval, decideContinuation, makeTaskPlan, routeHelpers } from "../../src/agents/orchestrator.js";

describe("NEXUS ranked helper system", () => {
  it("contains exactly 100 uniquely ranked helpers", () => {
    expect(HELPER_COUNT).toBe(100);
    expect(new Set(helperCatalog.map((h) => h.id)).size).toBe(100);
    expect(helperCatalog.map((h) => h.rank)).toEqual(Array.from({length:100},(_,i)=>i+1));
  });
  it("routes a mixed software and astronomy task to relevant specialists", () => {
    const selected=routeHelpers("Build an astronomy software app with satellite orbit simulations and AI coding", {excludedHelperIds:[]});
    const ids=selected.map((h)=>h.id);
    expect(ids).toContain("chief_orchestrator");
    expect(ids).toContain("backend_developer");
    expect(ids).toContain("astronomy_researcher");
    expect(ids).toContain("orbital_mechanics_engineer");
    expect(ids).toContain("final_delivery_auditor");
  });
  it("includes recommendation specialist only when recommendations are requested", () => {
    const plain=routeHelpers("Build a mobile app",{excludedHelperIds:[]}).map(h=>h.id);
    const asked=routeHelpers("Recommend the best mobile app architecture",{excludedHelperIds:[]}).map(h=>h.id);
    expect(plain).not.toContain("recommendation_advisor");
    expect(asked).toContain("recommendation_advisor");
  });
  it("respects domain filters and excluded helpers", () => {
    const selected=routeHelpers("Build software",{allowedDomains:["engineering"],excludedHelperIds:["backend_developer"]});
    expect(selected.every(h=>h.domain==="engineering")).toBe(true);
    expect(selected.map(h=>h.id)).not.toContain("backend_developer");
  });
  it("classifies high-impact actions for human approval", () => {
    expect(classifyApproval("Deploy this to production")).toBe("production_deployment");
    expect(classifyApproval("Purchase a server")).toBe("spending");
    expect(classifyApproval("Build a local demo")).toBe("none");
  });
  it("auto-continues safe incomplete tasks but stops for approval, blockers, and budgets", () => {
    const base={taskStatus:"running" as const,autoContinue:true,approvalRequired:false,approvalClass:"none" as const,unresolvedBlockers:[],acceptanceCriteriaMet:false,budgetRemaining:true,stepBudgetRemaining:true,runtimeBudgetRemaining:true,nextStepAvailable:true};
    expect(decideContinuation(base).continue).toBe(true);
    expect(decideContinuation({...base,approvalRequired:true,approvalClass:"spending"}).continue).toBe(false);
    expect(decideContinuation({...base,unresolvedBlockers:["missing dependency"]}).continue).toBe(false);
    expect(decideContinuation({...base,stepBudgetRemaining:false}).continue).toBe(false);
    expect(decideContinuation({...base,autoContinue:false}).continue).toBe(false);
  });
  it("builds a ranked task plan with stable helper IDs", () => {
    const plan=makeTaskPlan("Create a science research app",{excludedHelperIds:[]});
    expect(plan.length).toBeGreaterThan(5);
    expect(plan[0].helperId).toBe("chief_orchestrator");
    expect(plan.at(-1)?.helperId).toBe("final_delivery_auditor");
  });
});
