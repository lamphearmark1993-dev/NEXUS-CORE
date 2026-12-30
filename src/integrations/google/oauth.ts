import { google } from "googleapis";
import { config } from "../../config.js";

export const GOOGLE_DRIVE_SCOPES = [
  "https://www.googleapis.com/auth/drive.file"
] as const;

export function createGoogleOAuthClient() {
  const { googleOAuthClientId, googleOAuthClientSecret, googleOAuthRedirectUri } = config;
  if (!googleOAuthClientId || !googleOAuthClientSecret || !googleOAuthRedirectUri) {
    throw new Error("Google OAuth client configuration is incomplete");
  }

  return new google.auth.OAuth2(
    googleOAuthClientId,
    googleOAuthClientSecret,
    googleOAuthRedirectUri
  );
}

export function buildGoogleDriveAuthorizationUrl(state: string): string {
  if (!state || state.length < 32 || state.length > 256) {
    throw new Error("OAuth state must be a cryptographically random value between 32 and 256 characters");
  }
  const client = createGoogleOAuthClient();
  return client.generateAuthUrl({
    access_type: "offline",
    include_granted_scopes: true,
    prompt: "consent",
    scope: [...GOOGLE_DRIVE_SCOPES],
    state
  });
}
