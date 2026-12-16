/**
 * GST tax invoice PDF (pdfkit, built-in Helvetica). Amounts are printed as
 * "INR" because the standard PDF fonts have no rupee glyph.
 */
import PDFDocument from "pdfkit";
import { rupees } from "./gst";

export interface InvoicePdfInput {
  invoiceNumber: string;
  issuedAt: Date;
  seller: {
    name: string;
    gstin: string | null;
    address: string;
    stateCode: string;
  };
  buyer: {
    name: string;
    gstin: string | null;
    stateCode: string;
    address?: string;
  };
  lines: {
    description: string;
    quantity: number;
    taxablePaise: bigint;
    sac: string;
  }[];
  taxablePaise: bigint;
  cgstPaise: bigint;
  sgstPaise: bigint;
  igstPaise: bigint;
  totalPaise: bigint;
}

export function renderInvoicePdf(input: InvoicePdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 50,
      info: { Title: `Invoice ${input.invoiceNumber}` },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).text("Tax Invoice", { align: "right" });
    doc.moveDown(0.5).fontSize(10);
    doc.text(`Invoice number: ${input.invoiceNumber}`, { align: "right" });
    doc.text(`Date: ${input.issuedAt.toISOString().slice(0, 10)}`, {
      align: "right",
    });

    doc.moveDown().fontSize(11).text(input.seller.name, { continued: false });
    doc.fontSize(9).text(input.seller.address || " ");
    doc.text(
      `GSTIN: ${input.seller.gstin ?? "Not registered"}   State code: ${input.seller.stateCode}`,
    );

    doc.moveDown().fontSize(10).text("Bill to:");
    doc.fontSize(9).text(input.buyer.name);
    if (input.buyer.address) doc.text(input.buyer.address);
    doc.text(
      `GSTIN: ${input.buyer.gstin ?? "Unregistered (B2C)"}   Place of supply: ${input.buyer.stateCode}`,
    );

    doc.moveDown(1.5).fontSize(10);
    const top = doc.y;
    doc
      .text("Description", 50, top)
      .text("SAC", 300, top)
      .text("Qty", 360, top)
      .text("Taxable (INR)", 420, top, { align: "right" });
    doc
      .moveTo(50, doc.y + 2)
      .lineTo(545, doc.y + 2)
      .stroke();
    for (const line of input.lines) {
      const y = doc.y + 6;
      doc
        .text(line.description, 50, y, { width: 240 })
        .text(line.sac, 300, y)
        .text(String(line.quantity), 360, y);
      doc.text(rupees(line.taxablePaise), 420, y, { align: "right" });
    }

    doc.moveDown(2);
    const row = (labelText: string, value: bigint) => {
      const y = doc.y;
      doc
        .text(labelText, 300, y)
        .text(rupees(value), 420, y, { align: "right" });
      doc.moveDown(0.3);
    };
    row("Taxable value", input.taxablePaise);
    if (input.igstPaise > 0n) row("IGST", input.igstPaise);
    else {
      row("CGST", input.cgstPaise);
      row("SGST", input.sgstPaise);
    }
    doc.font("Helvetica-Bold");
    row("Total", input.totalPaise);
    doc
      .font("Helvetica")
      .moveDown(2)
      .fontSize(8)
      .text("This is a computer-generated invoice.", 50, doc.y, {
        align: "center",
      });
    doc.end();
  });
}
