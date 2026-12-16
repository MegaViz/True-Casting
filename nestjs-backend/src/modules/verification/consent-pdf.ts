/** Guardian consent as a PDF, generated on request from the stored record. */
import PDFDocument from "pdfkit";

export interface ConsentPdfInput {
  childName: string;
  guardianName: string;
  relationship: string;
  consentText: string;
  consentTextVersion: number;
  consentedAt: Date;
}

export function renderConsentPdf(input: ConsentPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 50,
      info: { Title: "Guardian consent" },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.fontSize(18).text("Guardian consent");
    doc.moveDown().fontSize(11);
    doc.text(`Child: ${input.childName}`);
    doc.text(`Guardian: ${input.guardianName}`);
    doc.text(
      `Relationship: ${input.relationship.toLowerCase().replace(/_/g, " ")}`,
    );
    doc.text(
      `Consented: ${input.consentedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} (IST)`,
    );
    doc.moveDown();
    doc.text(`Consent text, version ${input.consentTextVersion}:`);
    doc.moveDown(0.5).text(input.consentText);
    doc.end();
  });
}
