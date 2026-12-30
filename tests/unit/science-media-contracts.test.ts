import { describe, expect, it } from "vitest";
import { scienceProjectSchema, scienceJobSchema, mediaSourceSchema, filmRecordSchema, playbackRequestSchema, mediaSearchSchema } from "../../src/science-media/contracts.js";

describe("NEXUS science and media contracts", () => {
  it("requires human approval and defaults science jobs to offline sandboxing", () => {
    const project = scienceProjectSchema.parse({ projectId:"astro-001", title:"Solar study", domain:"heliophysics", objective:"Analyze solar imagery" });
    expect(project.requiresHumanApproval).toBe(true);
    const job = scienceJobSchema.parse({ projectId:"astro-001", jobType:"notebook" });
    expect(job.networkPolicy).toBe("disabled");
    expect(job.publishArtifact).toBe(false);
  });

  it("rejects rights-unverified sources from enabled catalogs", () => {
    const source = { sourceId:"archive-001", name:"Unknown Archive", sourceType:"film_archive", rightsStatus:"rights_unverified", enabled:true };
    expect(mediaSourceSchema.safeParse(source).success).toBe(false);
  });

  it("requires item-level evidence for public-domain and open-license claims", () => {
    const film = { filmId:"film-001", title:"Old Film", viewingUrl:"https://archive.example/film", providerName:"Archive", rightsStatus:"public_domain_verified" };
    expect(filmRecordSchema.safeParse(film).success).toBe(false);
    expect(filmRecordSchema.safeParse({ ...film, rightsEvidenceUrl:"https://archive.example/rights" }).success).toBe(true);
  });

  it("does not permit playback without explicit human confirmation", () => {
    const request = { sourceId:"source-001", playbackType:"film", fullscreen:true };
    expect(playbackRequestSchema.safeParse(request).success).toBe(false);
    expect(playbackRequestSchema.safeParse({ ...request, userConfirmed:true }).success).toBe(true);
  });

  it("does not allow searching for rights-unverified films as free recommendations", () => {
    expect(mediaSearchSchema.parse({ query:"silent comedy" }).includeRightsUnverified).toBe(false);
    expect(mediaSearchSchema.safeParse({ query:"silent comedy", includeRightsUnverified:true }).success).toBe(false);
  });
});
