import { z } from "zod";
export const repositoryProviderSchema = z.enum(["github","gitlab","bitbucket","azure_devops","local_git"]);
export const repositoryVisibilitySchema = z.enum(["public","private","internal","local"]);
export const repositoryAutomationModeSchema = z.enum(["observe_only","security_updates","dependency_pull_requests","reviewed_code_updates"]);
export const repositoryStatusSchema = z.enum(["discovered","connected","monitoring","update_available","review_required","blocked","archived"]);
export const repositoryRegistrationSchema = z.object({
  provider:repositoryProviderSchema, repositoryFullName:z.string().min(1).max(300),
  defaultBranch:z.string().min(1).max(200), visibility:repositoryVisibilitySchema,
  enabled:booleanSchema(), automationMode:repositoryAutomationModeSchema.default("observe_only"),
  allowedOperations:z.array(z.enum(["read_metadata","read_source","open_pull_request","update_dependency_files","run_ci"])).default(["read_metadata"]),
  ownerApprovalRequired:z.boolean().default(true), lastInspectedAt:z.string().datetime().optional()
}).strict();
export const repositoryUpdateCandidateSchema = z.object({
  repositoryFullName:z.string().min(1).max(300), sourceRef:z.string().min(1).max(200),
  targetRef:z.string().min(1).max(200), updateType:z.enum(["security_patch","dependency_patch","dependency_minor","dependency_major","upstream_feature","code_quality","documentation"]),
  summary:z.string().min(1).max(4000), evidenceUrls:z.array(z.string().url()).default([]),
  testsRequired:z.array(z.string().min(1).max(300)).default([]),
  risk:z.enum(["low","medium","high","critical"]), requiresHumanApproval:z.boolean().default(true)
}).strict();
export const repositorySyncRunSchema = z.object({
  repositoryFullName:z.string().min(1).max(300), startedAt:z.string().datetime(),
  completedAt:z.string().datetime().optional(), status:z.enum(["queued","running","succeeded","failed","partial","waiting_for_approval"]),
  inspectedCommit:z.string().optional(), changesDetected:z.number().int().min(0).default(0),
  pullRequestsOpened:z.number().int().min(0).default(0), errors:z.array(z.string().max(2000)).default([])
}).strict();
function booleanSchema(){return z.boolean();}
export type RepositoryRegistration=z.infer<typeof repositoryRegistrationSchema>;
export type RepositoryUpdateCandidate=z.infer<typeof repositoryUpdateCandidateSchema>;
export type RepositorySyncRun=z.infer<typeof repositorySyncRunSchema>;
export function canAutomaticallyPrepareUpdate(candidate:RepositoryUpdateCandidate, mode:z.infer<typeof repositoryAutomationModeSchema>):boolean {
  if(candidate.risk==="high"||candidate.risk==="critical"||candidate.updateType==="dependency_major") return false;
  if(mode==="observe_only") return false;
  if(mode==="security_updates") return candidate.updateType==="security_patch" && candidate.risk==="low";
  if(mode==="dependency_pull_requests") return ["security_patch","dependency_patch","dependency_minor"].includes(candidate.updateType) && candidate.risk==="low";
  return false;
}
