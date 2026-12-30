import { describe, expect, it } from "vitest";
import { vpnProfileSchema, vpnToggleSchema, developerLabSchema, castTargetSchema, castSessionSchema } from "../../src/networking/contracts.js";

describe("NEXUS VPN, developer lab, and casting contracts", () => {
  it("defaults VPN profiles to disconnected with a kill switch", () => {
    const profile = vpnProfileSchema.parse({
      profileId: "vpn-home", displayName: "Home VPN", provider: "nexus_self_hosted_wireguard",
      mode: "self_hosted", protocol: "wireguard", platform: "android"
    });
    expect(profile.enabled).toBe(false);
    expect(profile.killSwitch).toBe(true);
  });

  it("requires encrypted secret references for custom configurations", () => {
    const input = {
      profileId: "vpn-custom", displayName: "Custom VPN", provider: "wireguard_custom",
      mode: "custom_configuration", protocol: "wireguard", platform: "linux"
    };
    expect(vpnProfileSchema.safeParse(input).success).toBe(false);
    expect(vpnProfileSchema.safeParse({ ...input, configSecretRef: "plain-text-private-key" }).success).toBe(false);
    expect(vpnProfileSchema.safeParse({ ...input, configSecretRef: "vault://nexus/vpn/private-key" }).success).toBe(true);
  });

  it("supports explicit VPN on/off requests", () => {
    expect(vpnToggleSchema.parse({ enabled: false, profileId: "vpn-home" }).enabled).toBe(false);
    expect(vpnToggleSchema.parse({ enabled: true, profileId: "vpn-home" }).enabled).toBe(true);
  });

  it("keeps developer lab isolated from production and destructive actions", () => {
    expect(developerLabSchema.parse({ enabled: true }).productionAccess).toBe(false);
    expect(developerLabSchema.safeParse({ enabled: true, productionAccess: true }).success).toBe(false);
    expect(developerLabSchema.safeParse({ enabled: true, destructiveOperations: true }).success).toBe(false);
  });

  it("models TV and device casting protocols and protects sensitive sessions", () => {
    expect(castTargetSchema.safeParse({
      targetId: "living-room-tv", displayName: "Living Room TV", protocol: "google_cast",
      deviceType: "television", capabilities: ["screen_mirror", "media_cast"]
    }).success).toBe(true);
    expect(castSessionSchema.safeParse({
      targetId: "living-room-tv", mode: "mirror_screen", includeSensitiveContent: true,
      requirePairing: false
    }).success).toBe(false);
  });
});
