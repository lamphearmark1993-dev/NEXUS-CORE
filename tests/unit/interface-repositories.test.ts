import { describe,expect,it } from "vitest";
import { getNexusTheme,nexusThemes,DEFAULT_NEXUS_THEME } from "../../src/interface/themes.js";
import { canAutomaticallyPrepareUpdate,repositoryRegistrationSchema,repositoryUpdateCandidateSchema } from "../../src/repositories/contracts.js";
describe("NEXUS interface themes",()=>{
 it("provides eight unique selectable themes",()=>{expect(nexusThemes).toHaveLength(8);expect(new Set(nexusThemes.map(t=>t.id)).size).toBe(8);});
 it("uses Nebula as default and falls back for unknown theme",()=>{expect(DEFAULT_NEXUS_THEME).toBe("nebula");expect(getNexusTheme("not-a-theme").id).toBe("nebula");});
 it("defines complete palettes and motion preferences",()=>{for(const t of nexusThemes){expect(t.colors.background).toMatch(/^#/);expect(t.colors.primary).toMatch(/^#/);expect(["subtle","expressive","reduced"]).toContain(t.effects.motion);}});
});
describe("repository automation safety",()=>{
 const candidate=repositoryUpdateCandidateSchema.parse({repositoryFullName:"owner/repo",sourceRef:"abc",targetRef:"def",updateType:"dependency_patch",summary:"Patch update",risk:"low"});
 it("requires a deliberate registered automation mode",()=>{expect(canAutomaticallyPrepareUpdate(candidate,"observe_only")).toBe(false);expect(canAutomaticallyPrepareUpdate(candidate,"dependency_pull_requests")).toBe(true);});
 it("blocks major and high-risk updates from automatic preparation",()=>{expect(canAutomaticallyPrepareUpdate({...candidate,updateType:"dependency_major"},"dependency_pull_requests")).toBe(false);expect(canAutomaticallyPrepareUpdate({...candidate,risk:"high"},"dependency_pull_requests")).toBe(false);});
 it("defaults repositories to approval-required observation",()=>{const r=repositoryRegistrationSchema.parse({provider:"github",repositoryFullName:"owner/repo",defaultBranch:"main",visibility:"public",enabled:true});expect(r.automationMode).toBe("observe_only");expect(r.ownerApprovalRequired).toBe(true);});
});
