// Xuat "Phieu de nghi chi" ra file Word de in, theo mau cua truong (PHIEU DE NGHI CHI - Ban Thuong vu Doan truong).
import { Injectable } from '@nestjs/common';
import { AlignmentType, BorderStyle, Document, ExternalHyperlink, Packer, Paragraph, Table, TableCell, TableRow, TextRun, UnderlineType, WidthType } from 'docx';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';
import { formatVnd, moneyToWords } from './budget-rules';
import { ExpenseSignersService, Signer } from './expense-signers.service';
import { ExpenseDto, ExpensesService } from './expenses.service';

// Email nhan minh chung in tren phieu (co dinh theo mau). Nguoi ky khong nam o day: Doan truong chon tren web, luu theo tung phieu.
const EMAIL_MINH_CHUNG = 'vanphongdoanhoi@tdc.edu.vn';

const FONT = 'Times New Roman';
const BODY = 28; // 14pt (don vi nua diem)
const HEAD = 26; // 13pt
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE };
const FIRST_LINE = 567; // thut dong dong dau (1cm)
const SIGN_SPACE = 1500; // cho ky tay giua chuc danh va ho ten (don vi 1/20 diem)
const LINE = 330; // chieu cao mot dong chuc danh, de ho ten cac cot thang hang

type Align = (typeof AlignmentType)[keyof typeof AlignmentType];
interface RunOpts { bold?: boolean; italics?: boolean; underline?: boolean; size?: number }

const run = (text: string, o: RunOpts = {}) =>
  new TextRun({ text, font: FONT, size: o.size ?? BODY, bold: o.bold, italics: o.italics, underline: o.underline ? { type: UnderlineType.SINGLE } : undefined });
const line = (children: (TextRun | ExternalHyperlink)[], o: { align?: Align; after?: number; firstLine?: number; before?: number } = {}) =>
  new Paragraph({ children, alignment: o.align ?? AlignmentType.LEFT, spacing: { before: o.before ?? 0, after: o.after ?? 100 }, indent: o.firstLine ? { firstLine: o.firstLine } : undefined });
const center = (children: TextRun[], after = 0) => line(children, { align: AlignmentType.CENTER, after });

function cell(paragraphs: Paragraph[], pct: number): TableCell {
  return new TableCell({ children: paragraphs, borders: NO_BORDERS, width: { size: pct, type: WidthType.PERCENTAGE } });
}
const borderless = (rows: TableRow[]) =>
  new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { ...NO_BORDERS, insideHorizontal: NONE, insideVertical: NONE }, rows });

// ngay theo gio Viet Nam (+07:00)
function vnDate(d: Date): { day: number; month: number; year: number } {
  const t = new Date(d.getTime() + 7 * 3600_000);
  return { day: t.getUTCDate(), month: t.getUTCMonth() + 1, year: t.getUTCFullYear() };
}

@Injectable()
export class ExpenseDocxService {
  constructor(private readonly expenses: ExpensesService, private readonly signers: ExpenseSignersService) {}

  async build(actor: CurrentUser, id: string): Promise<Buffer> {
    const e = await this.expenses.get(actor, id);
    if (e.status !== 'APPROVED') throw Err.conflict('NOT_APPROVED', 'Chỉ xuất file Word cho đề nghị đã được duyệt.');
    // phieu chua chot nguoi ky (duyet truoc khi co tinh nang nay) thi in theo danh muc hien tai
    return Packer.toBuffer(this.document(e, e.signers ?? (await this.signers.snapshot())));
  }

  private document(e: ExpenseDto, signers: Signer[]): Document {
    const d = vnDate(e.approvedAt ?? new Date());
    const head = borderless([new TableRow({ children: [
      cell([
        center([run('UBND THÀNH PHỐ HỒ CHÍ MINH', { size: HEAD })]),
        center([run('TRƯỜNG CAO ĐẲNG', { bold: true, size: HEAD })]),
        center([run('CÔNG NGHỆ THỦ ĐỨC', { bold: true, size: HEAD })]),
        // gach ngang ngan duoi ten truong
        new Paragraph({ children: [run('', { size: 8 })], indent: { left: 1300, right: 1300 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000', space: 1 } } }),
      ], 46),
      cell([
        center([run('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true, size: HEAD })]),
        center([run('Độc lập - Tự do - Hạnh phúc', { bold: true, underline: true })]),
      ], 54),
    ] })]);
    const sign = this.signatures(signers, e.requesterName);
    const mail = new ExternalHyperlink({ link: `mailto:${EMAIL_MINH_CHUNG}`, children: [new TextRun({ text: EMAIL_MINH_CHUNG, font: FONT, size: BODY, italics: true, color: '0563C1', underline: { type: UnderlineType.SINGLE } })] });

    return new Document({
      creator: 'TDC-QR-Events',
      title: `Phiếu đề nghị chi ${e.code}`,
      sections: [{
        properties: { page: { margin: { top: 1134, bottom: 1134, left: 1417, right: 1134 } } },
        children: [
          head,
          line([run(`Thành phố Hồ Chí Minh, ngày ${d.day} tháng ${d.month} năm ${d.year}`, { italics: true })], { align: AlignmentType.RIGHT, before: 360, after: 240 }),
          center([run('PHIẾU ĐỀ NGHỊ CHI', { bold: true, size: 36 })], 240),
          center([run('Kính gởi', { bold: true, underline: true }), run(':  Ban Thường vụ Đoàn trường Cao đẳng Công nghệ Thủ Đức', { bold: true })], 360),
          line([run(`- Tôi tên là: ${e.requesterName}`)], { firstLine: FIRST_LINE }),
          line([run(`- Thuộc đơn vị: ${e.unit.name}`)], { firstLine: FIRST_LINE }),
          line([run(`- Đề nghị chi số tiền: ${formatVnd(e.amount)}Đ `), run(`(viết bằng chữ): ${moneyToWords(e.amount)} chẵn./.`, { italics: true })], { firstLine: FIRST_LINE }),
          line([run(`- Lí do chi: ${e.content}`)], { firstLine: FIRST_LINE }),
          line([run('- Đính kèm hồ sơ: Kế hoạch số….. ngày')], { firstLine: FIRST_LINE }),
          line([run('*** Minh chứng hồ sơ được gửi qua email: ', { italics: true }), mail], { firstLine: FIRST_LINE }),
          line([run(`Nội dung email: Đề nghị chi ${e.content}`, { italics: true })], { firstLine: FIRST_LINE, after: 360 }),
          sign,
        ],
      }],
    });
  }

  // cac cot ky: nguoi ky da chon (moi cot mot nguoi) + cot "Nguoi de nghi" o cuoi. Ten nam cung do cao du chuc danh 1 hay 2 dong.
  private signatures(signers: Signer[], requester: string): Table {
    const cols = [...signers.map((x) => ({ lines: x.title.split('\n'), name: x.name })), { lines: ['Người đề nghị'], name: requester }];
    const maxLines = Math.max(...cols.map((c) => c.lines.length));
    const size = cols.length >= 5 ? 24 : BODY; // nhieu cot thi thu nho chu de ten khong bi xuong dong
    const pct = Math.floor(100 / cols.length);
    return borderless([new TableRow({
      children: cols.map((c, i) => cell([
        ...c.lines.map((t, j) => center([run(t, { bold: true, size })], j === c.lines.length - 1 ? SIGN_SPACE + (maxLines - c.lines.length) * LINE : 0)),
        center([run(c.name, { bold: true, size })]),
      ], i === cols.length - 1 ? 100 - pct * (cols.length - 1) : pct)),
    })]);
  }
}
