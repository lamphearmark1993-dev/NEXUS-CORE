import { google, type docs_v1 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";

export class GoogleDocsAdapter {
  private readonly docs: docs_v1.Docs;

  constructor(auth: OAuth2Client) {
    this.docs = google.docs({ version: "v1", auth });
  }

  async getDocument(documentId: string): Promise<docs_v1.Schema$Document> {
    if (!documentId || documentId.length > 256) {
      throw new Error("A valid Google Docs document ID is required");
    }
    const response = await this.docs.documents.get({
      documentId,
      includeTabsContent: true
    });
    return response.data;
  }
}
