/**
 * The plan sheet as an A4 PDF, made on the phone (loaded only when asked for).
 * Each block (cover, food, every session) is drawn at a fixed page width and placed on
 * A4 pages whole, so a session never splits across two pages.
 */
import { jsPDF } from 'jspdf';
import { domToCanvas } from 'modern-screenshot';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 10;
const GAP = 4;
/** CSS width the blocks are drawn at: A4 content width at 96 dpi. */
const DRAW_W = 720;

export async function sheetPdf(root: HTMLElement, filename: string): Promise<File> {
  root.classList.add('ps-pdf');
  try {
    await document.fonts?.ready;
    const blocks = [...root.querySelectorAll<HTMLElement>('.ps-block')];
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const contentW = PAGE_W - MARGIN * 2;
    let y = MARGIN;
    let first = true;
    for (const b of blocks) {
      const drawn = await domToCanvas(b, { scale: 2, width: DRAW_W });
      // JPEG has no transparency: the rounded corners sit on the page colour, not black.
      const canvas = document.createElement('canvas');
      canvas.width = drawn.width;
      canvas.height = drawn.height;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#F3F5F9';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(drawn, 0, 0);
      let h = (canvas.height / canvas.width) * contentW;
      let w = contentW;
      // A block taller than a page (a very long session) is shrunk to fit one page.
      if (h > PAGE_H - MARGIN * 2) { w = w * ((PAGE_H - MARGIN * 2) / h); h = PAGE_H - MARGIN * 2; }
      if (!first && y + h > PAGE_H - MARGIN) {
        pdf.addPage();
        y = MARGIN;
      }
      if (y === MARGIN) {
        pdf.setFillColor(243, 245, 249);
        pdf.rect(0, 0, PAGE_W, PAGE_H, 'F');
      }
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', MARGIN + (contentW - w) / 2, y, w, h, undefined, 'FAST');
      y += h + GAP;
      first = false;
    }
    const blob = pdf.output('blob');
    return new File([blob], filename.replace(/[\\/:*?"<>|]/g, ''), { type: 'application/pdf' });
  } finally {
    root.classList.remove('ps-pdf');
  }
}
