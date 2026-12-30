import { z } from "zod";
export const taskPrioritySchema = z.enum(["low","normal","high","urgent"]);
export const taskStatusSchema = z.enum(["intake","planning","ready","running","waiting_for_user","blocked","verifying","completed","cancelled"]);
export const approvalClassSchema = z.enum(["none","external_communication","spending","legal_commitment","ownership_or_ip","production_deployment","destructive_change","security_sensitive","publication","device_or_hardware_control"]);
export const taskRequestSchema = z.object({
 taskId:z.string().uuid(), userId:z.string().min(1).max(160), input:z.string().trim().min(1).max(20000),
 priority:taskPrioritySchema.default("normal"), projectId:z.string().min(1).max(160).optional(),
 requestedRecommendation:z.boolean().default(false), autoContinue:z.boolean().default(true),
 maxSteps:z.number().int().min(1).max(1000).default(100), maxRuntimeSeconds:z.number().int().min(30).max(604800).default(21600),
 allowedDomains:z.array(z.string().min(1).max(80)).max(100).optional(), excludedHelperIds:z.array(z.string().min(1).max(100)).max(100).default([])
}).strict();
export const taskStepSchema = z.object({
 stepId:z.string().uuid(), taskId:z.string().uuid(), sequence:z.number().int().min(1), helperId:z.string().min(1).max(100),
 objective:z.string().trim().min(1).max(5000), status:z.enum(["pending","running","succeeded","failed","skipped","waiting_for_approval"]),
 inputArtifactIds:z.array(z.string().min(1).max(160)).default([]), outputArtifactIds:z.array(z.string().min(1).max(160)).default([]),
 evidence:z.array(z.string().url()).default([]), errorCode:z.string().max(100).optional()
}).strict();
export const continuationDecisionSchema = z.object({
 taskStatus:taskStatusSchema, autoContinue:z.boolean(), approvalRequired:z.boolean(), approvalClass:approvalClassSchema,
 unresolvedBlockers:z.array(z.string().max(1000)).max(100), acceptanceCriteriaMet:z.boolean(),
 budgetRemaining:z.boolean(), stepBudgetRemaining:z.boolean(), runtimeBudgetRemaining:z.boolean(), nextStepAvailable:z.boolean()
}).strict();
export type TaskRequest=z.infer<typeof taskRequestSchema>;
export type TaskStep=z.infer<typeof taskStepSchema>;
export type ContinuationDecision=z.infer<typeof continuationDecisionSchema>;
