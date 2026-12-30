import { helperCatalog, type HelperDefinition } from "./catalog.js";
import type { ContinuationDecision, TaskRequest } from "./contracts.js";
const approvalKeywords: ReadonlyArray<{pattern:RegExp;approvalClass:ContinuationDecision["approvalClass"]}> = [
 {pattern:/\b(pay|purchase|buy|spend|subscribe|order|invoice|transfer funds)\b/i,approvalClass:"spending"},
 {pattern:/\b(sign|execute|accept|agree to|commit to)\b.{0,50}\b(contract|agreement|terms|deal)\b/i,approvalClass:"legal_commitment"},
 {pattern:/\b(change|transfer|assign|sell)\b.{0,50}\b(ownership|equity|ip|intellectual property)\b/i,approvalClass:"ownership_or_ip"},
 {pattern:/\b(deploy|release|publish to production|go live)\b/i,approvalClass:"production_deployment"},
 {pattern:/\b(delete|wipe|drop database|destroy|revoke all)\b/i,approvalClass:"destructive_change"},
 {pattern:/\b(exploit|penetration test|scan target|security control|firewall rule|credential)\b/i,approvalClass:"security_sensitive"},
 {pattern:/\b(send email|contact supplier|post publicly|submit application)\b/i,approvalClass:"external_communication"},
 {pattern:/\b(publish|submit paper|publish research)\b/i,approvalClass:"publication"},
 {pattern:/\b(flash firmware|control device|move robot|transmit|uplink)\b/i,approvalClass:"device_or_hardware_control"}
];
export function classifyApproval(input:string):ContinuationDecision["approvalClass"] { return approvalKeywords.find(({pattern})=>pattern.test(input))?.approvalClass??"none"; }
export function routeHelpers(input:string,request:Pick<TaskRequest,"allowedDomains"|"excludedHelperIds">):HelperDefinition[] {
 const text=input.toLowerCase(),selected=new Map<string,HelperDefinition>();
 const add=(id:string)=>{const h=helperCatalog.find(x=>x.id===id);if(h&&!request.excludedHelperIds.includes(id)&&(!request.allowedDomains||request.allowedDomains.includes(h.domain)))selected.set(id,h);};
 ["chief_orchestrator","intake_analyst","requirements_engineer","task_decomposer","priority_manager","continuity_manager","project_manager","final_delivery_auditor"].forEach(add);
 const routes:Array<[RegExp,string[]]>=[
 [/\b(code|software|app|website|api|program|develop|build|debug|repo|github)\b/,["frontend_architect","backend_architect","frontend_developer","backend_developer","database_architect","test_architect","code_reviewer","devops_engineer"]],
 [/\b(ai|agent|model|assistant|llm|prompt|automation)\b/,["ai_architect","agent_runtime_engineer","tooling_engineer","model_evaluator","prompt_engineer","knowledge_engineer","memory_curator"]],
 [/\b(astronomy|space|satellite|orbit|planet|star|physics|science|nasa|telescope)\b/,["astronomy_researcher","astrophysics_engineer","orbital_mechanics_engineer","scientific_computing_engineer","simulation_engineer","data_science_engineer"]],
 [/\b(tv|television|movie|film|radio|stream|media|cast)\b/,["media_catalog_curator","media_rights_analyst","broadcast_engineer","radio_engineer","video_engineer","casting_engineer"]],
 [/\b(vpn|network|tor|privacy|security|auth)\b/,["network_engineer","vpn_specialist","security_architect","threat_modeler","application_security_engineer","privacy_engineer","identity_access_engineer","secrets_manager"]],
 [/\b(business|company|supplier|manufacturer|product|market|price|profit)\b/,["product_strategist","market_analyst","business_architect","financial_modeler","procurement_analyst","contract_analyst","ip_steward"]],
 [/\b(game|console|3d|graphics|animation|audio|video)\b/,["game_engineer","graphics_engineer","3d_pipeline_engineer","audio_engineer","console_platform_engineer"]],
 [/\b(data|dataset|research|report|source|study)\b/,["research_director","web_researcher","repository_scout","data_curator","fact_checker","documentation_lead"]],
 [/\b(android|mobile|phone|desktop|windows|linux|operating system)\b/,["mobile_engineer","desktop_engineer","os_engineer","platform_engineer"]],
 [/\b(learn|study|course|teach|practice|training)\b/,["learning_coach","technical_writer"]],
 [/\b(language|translate|localize|translation)\b/,["localization_specialist"]],
 [/\b(error|issue|broken|support|troubleshoot)\b/,["support_triage_specialist","incident_commander","reliability_engineer"]]
 ];
 for(const [pattern,ids] of routes)if(pattern.test(text))ids.forEach(add);
 if(/\b(recommend|options|compare|which|best)\b/.test(text))add("recommendation_advisor");
 if(/\b(license|copyright|public domain|free movie|film rights)\b/.test(text))["license_analyst","media_rights_analyst"].forEach(add);
 if(/\b(test|verify|quality|complete|finish)\b/.test(text))["unit_test_engineer","integration_test_engineer","e2e_test_engineer","reliability_engineer"].forEach(add);
 return [...selected.values()].sort((a,b)=>a.rank-b.rank);
}
export function decideContinuation(d:ContinuationDecision):{continue:boolean;reason:string}{
 if(d.taskStatus==="completed"||d.taskStatus==="cancelled")return{continue:false,reason:"Task is terminal."};
 if(d.approvalRequired||d.approvalClass!=="none")return{continue:false,reason:"Human approval is required before this action."};
 if(d.unresolvedBlockers.length)return{continue:false,reason:"A blocker needs resolution."};
 if(!d.budgetRemaining||!d.stepBudgetRemaining||!d.runtimeBudgetRemaining)return{continue:false,reason:"A task budget limit was reached."};
 if(!d.autoContinue)return{continue:false,reason:"Automatic continuation is disabled by the user."};
 if(!d.acceptanceCriteriaMet&&d.nextStepAvailable)return{continue:true,reason:"Continue with the next safe, bounded task step."};
 if(d.acceptanceCriteriaMet)return{continue:false,reason:"Acceptance criteria are met; prepare final verification and handoff."};
 return{continue:false,reason:"No safe next step is available."};
}
export function makeTaskPlan(input:string,request:Pick<TaskRequest,"allowedDomains"|"excludedHelperIds">){
 return routeHelpers(input,request).map((h,index)=>({sequence:index+1,helperId:h.id,helperName:h.name,mission:h.mission,status:"pending" as const}));
}
