import { google, type drive_v3 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export class GoogleDriveAdapter {
  private readonly drive: drive_v3.Drive;

  constructor(auth: OAuth2Client) {
    this.drive = google.drive({ version: "v3", auth });
  }

  async listAccessibleFiles(options: {
    pageSize?: number;
    pageToken?: string;
    query?: string;
  } = {}): Promise<{ files: DriveFileSummary[]; nextPageToken?: string }> {
    const pageSize = Math.min(Math.max(options.pageSize ?? 25, 1), 100);
    const response = await this.drive.files.list({
      pageSize,
      ...(options.pageToken ? { pageToken: options.pageToken } : {}),
      q: options.query ? `trashed = false and (${options.query})` : "trashed = false",
      orderBy: "modifiedTime desc",
      fields: "nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink)"
    });

    const files = (response.data.files ?? []).flatMap((file) => {
      if (!file.id || !file.name || !file.mimeType) return [];
      return [{
        id: file.id,
        name: file.name,
        mimeType: file.mimeType,
        ...(file.modifiedTime ? { modifiedTime: file.modifiedTime } : {}),
        ...(file.webViewLink ? { webViewLink: file.webViewLink } : {})
      }];
    });

    return {
      files,
      ...(response.data.nextPageToken ? { nextPageToken: response.data.nextPageToken } : {})
    };
  }
}
