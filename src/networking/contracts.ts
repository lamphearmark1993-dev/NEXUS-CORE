import { z } from "zod";

export const vpnProviderSchema = z.enum([
  "nexus_self_hosted_wireguard",
  "wireguard_custom",
  "openvpn_custom",
  "proton_vpn",
  "windscribe",
  "privadovpn",
  "other"
]);
export const vpnProfileSchema = z.object({
  profileId: z.string().trim().regex(/^[a-z][a-z0-9_.-]{2,79}$/),
  displayName: z.string().trim().min(1).max(100),
  provider: vpnProviderSchema,
  mode: z.enum(["provider_managed", "self_hosted", "custom_configuration"]),
  protocol: z.enum(["wireguard", "openvpn"]),
  platform: z.enum(["android", "windows", "macos", "linux", "android_tv", "router"]),
  configSecretRef: z.string().trim().min(1).max(240).optional(),
  enabled: z.boolean().default(false),
  autoConnect: z.boolean().default(false),
  killSwitch: z.boolean().default(true),
  splitTunnel: z.boolean().default(false)
}).strict().superRefine((value, ctx) => {
  if (value.mode === "self_hosted" && value.provider !== "nexus_self_hosted_wireguard") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["provider"], message: "Self-hosted profiles must use the NEXUS WireGuard provider type" });
  }
  if (value.mode === "custom_configuration" && (!value.configSecretRef || !value.configSecretRef.startsWith("vault://"))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["configSecretRef"], message: "Custom VPN configuration must reference an encrypted secret; never submit private keys inline" });
  }
  if (value.platform === "android_tv" && value.provider === "windscribe" && value.protocol === "openvpn") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["protocol"], message: "Provider/platform protocol support must be confirmed by the provider adapter" });
  }
});

export const vpnToggleSchema = z.object({
  enabled: z.boolean(),
  profileId: z.string().trim().regex(/^[a-z][a-z0-9_.-]{2,79}$/),
  confirmDisconnectIfNeeded: z.boolean().default(false)
}).strict();

export const developerLabSchema = z.object({
  enabled: z.boolean().default(false),
  environment: z.enum(["local_sandbox", "disposable_vm", "isolated_test_network"]).default("local_sandbox"),
  networkAccess: z.enum(["disabled", "allowlisted_test_targets"]).default("disabled"),
  productionAccess: z.literal(false).default(false),
  destructiveOperations: z.literal(false).default(false),
  expiresAt: z.string().datetime().optional()
}).strict();

export const castTargetSchema = z.object({
  targetId: z.string().trim().min(1).max(160),
  displayName: z.string().trim().min(1).max(160),
  protocol: z.enum(["google_cast", "miracast", "airplay", "dlna", "nexus_web_receiver"]),
  deviceType: z.enum(["television", "streaming_stick", "phone", "tablet", "computer", "projector", "smart_display", "other"]),
  capabilities: z.array(z.enum(["screen_mirror", "media_cast", "interactive_receiver", "audio", "video", "4k", "hdr"])).max(20),
  secureSession: z.boolean().default(true)
}).strict();

export const castSessionSchema = z.object({
  targetId: z.string().trim().min(1).max(160),
  mode: z.enum(["mirror_screen", "cast_media", "present_dashboard", "ai_companion"]),
  includeAudio: z.boolean().default(true),
  includeNotifications: z.boolean().default(false),
  includeSensitiveContent: z.boolean().default(false),
  requirePairing: z.boolean().default(true)
}).strict().superRefine((value, ctx) => {
  if (value.includeSensitiveContent && !value.requirePairing) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["requirePairing"], message: "Sensitive content requires an authenticated paired receiver" });
  }
});

export type VpnProfile = z.infer<typeof vpnProfileSchema>;
export type CastTarget = z.infer<typeof castTargetSchema>;
