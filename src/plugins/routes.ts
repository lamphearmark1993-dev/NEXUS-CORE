import type {FastifyInstance } from "fastify";
import { authenticate } from "../auth.js";
import { getPluginCatalogSnapshot,toolInvocationPolicyPreviewSchema,evaluateToolInvocation } from "./contracts.js";

export async function pluginRoutes(app:FastifyInstance){
 app.get("/v1/plugins/catalog",{preHandler:authenticate},async()=>({
  items:getPluginCatalogSnapshot(),
  count:getPluginCatalogSnapshot().length,
  note:"Discovery candidates only. No candidate is installed or approved by catalogue presence."
 }));
 app.post("/v1/plugins/policy/preview",{preHandler:authenticate},async(request,reply)=>{
  const parsed=toolInvocationPolicyPreviewSchema.safeParse(request.body);
  if(!parsed.success)return reply.code(400).send({error:{code:"VALIDATION_ERROR",message:"Invalid tool invocation policy input"}});
  return evaluateToolInvocation({serverApproved:false,tool:parsed.data.tool,grantedScopes:[],explicitHumanApproval:false,taskPrincipal:"agent"});
 });
}
