import { google, type sheets_v4 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";

export class GoogleSheetsAdapter {
  private readonly sheets: sheets_v4.Sheets;

  constructor(auth: OAuth2Client) {
    this.sheets = google.sheets({ version: "v4", auth });
  }

  async getSpreadsheetMetadata(spreadsheetId: string): Promise<sheets_v4.Schema$Spreadsheet> {
    if (!spreadsheetId || spreadsheetId.length > 256) {
      throw new Error("A valid Google Sheets spreadsheet ID is required");
    }
    const response = await this.sheets.spreadsheets.get({
      spreadsheetId,
      includeGridData: false,
      fields: "spreadsheetId,spreadsheetUrl,properties,sheets.properties"
    });
    return response.data;
  }

  async getValues(spreadsheetId: string, range: string): Promise<sheets_v4.Schema$ValueRange> {
    if (!spreadsheetId || spreadsheetId.length > 256) {
      throw new Error("A valid Google Sheets spreadsheet ID is required");
    }
    if (!range || range.length > 512) {
      throw new Error("A valid A1 notation range is required");
    }
    const response = await this.sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
      majorDimension: "ROWS",
      valueRenderOption: "FORMATTED_VALUE"
    });
    return response.data;
  }
}
