import { toDate } from '../admin/config/adminNavigation.js';
import { normalizeRole } from '../utils/auth.js';
import { statuses } from '../utils/shop.js';

const COLOR = {
  green: '10271F',
  gold: 'D4AF37',
  pale: 'F0F5F2',
  ink: '20362D',
  muted: '66776F',
  white: 'FFFFFF',
};
const MONEY = '#,##0 "₫";[Red](#,##0 "₫");0 "₫"';
const NUMBER = '#,##0;[Red](#,##0);0';
const DATE = 'dd/mm/yyyy hh:mm';
const names = {
  products: 'May anh',
  accessories: 'Phu kien',
  orders: 'Don hang',
  users: 'Nguoi dung',
};
const labels = {
  products: 'Máy ảnh',
  accessories: 'Phụ kiện',
  orders: 'Đơn hàng',
  users: 'Người dùng',
};
const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const text = (value) => String(value ?? '');
const excelDate = (value) => {
  const date = toDate(value);
  return date ? new Date(date.getTime() + 7 * 3600000) : null;
};
const statusLabel = (value) => statuses[value]?.[0] || text(value);
const font = { name: 'Arial', size: 10, color: { argb: COLOR.ink } };
function baseSheet(book, name, title, columns, options) {
  const sheet = book.addWorksheet(name, {
    properties: { tabColor: { argb: COLOR.gold } },
    views: [{ showGridLines: false, state: 'frozen', xSplit: 1, ySplit: 7 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:7',
      margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
  });
  sheet.columns = columns.map((column) => ({ width: column.width || 22 }));
  sheet.mergeCells(1, 1, 1, columns.length);
  sheet.getCell('A1').value = 'MYFCAM  /  BÁO CÁO QUẢN TRỊ';
  sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.green } };
  sheet.getCell('A1').font = { ...font, bold: true, size: 16, color: { argb: COLOR.gold } };
  sheet.getRow(1).height = 38;
  sheet.mergeCells(2, 1, 2, columns.length);
  sheet.getCell('A2').value = title;
  sheet.getCell('A2').font = { ...font, size: 14, bold: true };
  sheet.getRow(2).height = 29;
  sheet.mergeCells(3, 1, 3, columns.length);
  sheet.getCell('A3').value =
    `Thời điểm xuất: ${new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' }).format(options.now)} (UTC+7)  •  ${options.reporter || 'Quản trị viên'}`;
  sheet.mergeCells(4, 1, 4, columns.length);
  sheet.getCell('A4').value = `Phạm vi: ${options.scope || 'Toàn bộ dữ liệu hiện tại'}`;
  for (const row of [3, 4]) {
    sheet.getRow(row).height = 23;
    sheet.getCell(row, 1).font = { ...font, color: { argb: COLOR.muted }, italic: true };
    sheet.getCell(row, 1).alignment = { vertical: 'middle', wrapText: true };
  }
  sheet.headerFooter.oddFooter = '&LMYFCam — Báo cáo nội bộ&RTrang &P / &N';
  return sheet;
}
function tableSheet(book, name, title, columns, rows, options) {
  const sheet = baseSheet(book, name, title, columns, options);
  sheet.mergeCells(5, 1, 5, columns.length);
  sheet.getCell('A5').value =
    `${rows.length.toLocaleString('vi-VN')} bản ghi  •  Giá trị tiền: VND  •  Ngày giờ: UTC+7`;
  sheet.getCell('A5').font = { ...font, color: { argb: COLOR.muted } };
  if (rows.length)
    sheet.addTable({
      name: `MYFCam_${name.replace(/ /g, '')}`,
      ref: 'A7',
      headerRow: true,
      totalsRow: false,
      style: { theme: 'TableStyleMedium4', showRowStripes: true },
      columns: columns.map((column) => ({ name: column.label, filterButton: true })),
      rows,
    });
  else {
    sheet.getRow(7).values = columns.map((column) => column.label);
    sheet.autoFilter = { from: { row: 7, column: 1 }, to: { row: 7, column: columns.length } };
    sheet.getCell('A9').value = 'Không có dữ liệu trong phạm vi đã chọn.';
    sheet.getCell('A9').font = { ...font, italic: true, color: { argb: COLOR.muted } };
  }
  sheet.getRow(7).height = 31;
  columns.forEach((column, index) => {
    const header = sheet.getCell(7, index + 1);
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.green } };
    header.font = { ...font, bold: true, color: { argb: COLOR.white } };
    header.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    rows.forEach((_row, offset) => {
      const cell = sheet.getCell(offset + 8, index + 1);
      cell.font = { ...font };
      cell.alignment = {
        vertical: 'middle',
        horizontal: column.format ? 'right' : 'left',
        wrapText: true,
      };
      if (column.format) cell.numFmt = column.format;
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: offset % 2 ? COLOR.pale : COLOR.white },
      };
    });
  });
  rows.forEach((values, index) => {
    const lines = Math.max(
      1,
      ...values.map((value, column) => {
        if (typeof value !== 'string') return 1;
        return value
          .split('\n')
          .reduce(
            (count, line) =>
              count +
              Math.max(1, Math.ceil(line.length / Math.max(10, (columns[column].width || 22) - 3))),
            0,
          );
      }),
    );
    sheet.getRow(index + 8).height = Math.min(409, Math.max(34, lines * 14 + 10));
  });
  const totals = columns
    .map((column, index) => ({ ...column, index }))
    .filter((column) => column.total);
  if (rows.length && totals.length) {
    const row = rows.length + 9;
    sheet.getCell(row, 1).value = 'TỔNG CỘNG';
    totals.forEach((column) => {
      const letter = sheet.getColumn(column.index + 1).letter;
      sheet.getCell(row, column.index + 1).value = {
        formula: `SUM(${letter}8:${letter}${rows.length + 7})`,
        result: rows.reduce(
          (sum, values) =>
            sum +
            number(
              typeof values[column.index] === 'object'
                ? values[column.index]?.result
                : values[column.index],
            ),
          0,
        ),
      };
      sheet.getCell(row, column.index + 1).numFmt = column.format || NUMBER;
    });
    sheet.getRow(row).eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { ...font, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F8EFCF' } };
    });
    sheet.getRow(row).height = 29;
  }
  return sheet;
}
function statusRules(sheet, column, count, values) {
  if (!count) return;
  sheet.addConditionalFormatting({
    ref: `${column}8:${column}${count + 7}`,
    rules: values.map(([value, color]) => ({
      type: 'expression',
      formulae: [`${column}8="${value}"`],
      style: { font: { bold: true, color: { argb: color } } },
    })),
  });
}
export async function createAdminWorkbook(
  data,
  {
    selected = Object.keys(names),
    now = new Date(),
    reporter = '',
    scope = 'Toàn bộ dữ liệu hiện tại',
  } = {},
) {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  book.creator = 'MYFCam';
  book.lastModifiedBy = reporter || 'MYFCam';
  book.created = now;
  book.modified = now;
  book.subject = 'Báo cáo vận hành cửa hàng';
  book.title = 'MYFCam — Báo cáo quản trị';
  book.calcProperties.fullCalcOnLoad = true;
  const options = { now, reporter, scope };
  const picked = Object.keys(names).filter((key) => selected.includes(key));
  if (!picked.length) throw new Error('Vui lòng chọn ít nhất một bảng dữ liệu.');
  const summary = baseSheet(
    book,
    'Tong quan',
    'BÁO CÁO TỔNG HỢP',
    [{ width: 8 }, { width: 25 }, { width: 20 }, { width: 30 }, { width: 24 }, { width: 16 }],
    options,
  );
  summary.views = [{ showGridLines: false }];
  summary.getRow(7).values = ['STT', 'Nhóm dữ liệu', 'Số bản ghi', 'Chỉ số', 'Giá trị', 'Đơn vị'];
  const countFormula = (key, result) => ({
    formula: `COUNTA('${names[key]}'!A8:A${Math.max(8, result + 7)})`,
    result,
  });
  picked.forEach((key, index) => {
    const items = data[key] || [];
    const sum =
      key === 'orders'
        ? items.reduce((value, item) => value + number(item.totalAmount), 0)
        : key === 'users'
          ? items.filter((item) => normalizeRole(item.role) === 'admin').length
          : items.reduce((value, item) => value + number(item.purchases), 0);
    const end = Math.max(8, items.length + 7);
    const formula =
      key === 'users'
        ? `COUNTIF('${names[key]}'!D8:D${end},"ADMIN")`
        : `SUM('${names[key]}'!${key === 'orders' ? 'G' : 'E'}8:${key === 'orders' ? 'G' : 'E'}${end})`;
    summary.getRow(8 + index).values = [
      index + 1,
      labels[key],
      countFormula(key, items.length),
      key === 'orders'
        ? 'Tổng giá trị đơn hàng'
        : key === 'users'
          ? 'Tài khoản quản trị'
          : 'Tổng lượt mua',
      { formula, result: sum },
      key === 'orders' ? 'VND' : key === 'users' ? 'người' : 'lượt',
    ];
    summary.getCell(8 + index, 5).numFmt = key === 'orders' ? MONEY : NUMBER;
    summary.getCell(8 + index, 3).numFmt = NUMBER;
    summary.getCell(8 + index, 2).value = { text: labels[key], hyperlink: `#'${names[key]}'!A1` };
  });
  if (picked.includes('orders')) {
    const orders = data.orders || [];
    const row = picked.length + 10;
    const end = Math.max(8, orders.length + 7);
    summary.mergeCells(row, 1, row, 4);
    summary.getCell(row, 1).value = 'DOANH THU ĐƠN ĐÃ HOÀN TẤT';
    summary.getCell(row, 5).value = {
      formula: `SUMIF('Don hang'!H8:H${end},"Đã giao thành công",'Don hang'!G8:G${end})`,
      result: orders
        .filter((order) => order.status === 'completed')
        .reduce((sum, order) => sum + number(order.totalAmount), 0),
    };
    summary.getCell(row, 5).numFmt = MONEY;
    summary.mergeCells(row + 2, 1, row + 2, 6);
    summary.getCell(row + 2, 1).value =
      'Tổng giá trị đơn hàng gồm mọi trạng thái. Doanh thu chỉ gồm đơn đã giao thành công.';
    summary.getCell(row + 2, 1).alignment = { wrapText: true };
    summary.getRow(row + 2).height = 32;
  }
  for (const key of picked) {
    const items = data[key] || [];
    if (key === 'products' || key === 'accessories') {
      const sheet = tableSheet(
        book,
        names[key],
        `DANH MỤC ${labels[key].toUpperCase()}`,
        [
          { label: 'Mã sản phẩm', width: 30 },
          { label: 'Tên sản phẩm', width: 42 },
          { label: 'Giá bán', width: 22, format: MONEY },
          { label: 'Giá cũ', width: 22, format: MONEY },
          { label: 'Lượt mua', width: 16, format: NUMBER, total: true },
          { label: 'Nổi bật', width: 16 },
          { label: 'Tình trạng', width: 18 },
          { label: 'URL ảnh gốc', width: 50 },
        ],
        items.map((item) => [
          text(item.id),
          text(item.title),
          number(item.currentPrice),
          item.oldPrice === '' || item.oldPrice == null ? null : number(item.oldPrice),
          number(item.purchases),
          item.isBestSeller ? 'Best Seller' : 'Thông thường',
          item.isOutOfStock ? 'Hết hàng' : 'Còn hàng',
          text(item.img),
        ]),
        options,
      );
      statusRules(sheet, 'G', items.length, [
        ['Hết hàng', 'BC403C'],
        ['Còn hàng', '25704C'],
      ]);
    } else if (key === 'orders') {
      const sheet = tableSheet(
        book,
        names[key],
        'DANH SÁCH ĐƠN HÀNG',
        [
          { label: 'Mã đơn hàng', width: 30 },
          { label: 'Khách hàng', width: 26 },
          { label: 'Email', width: 32 },
          { label: 'Điện thoại', width: 20 },
          { label: 'Địa chỉ', width: 44 },
          { label: 'Số lượng', width: 16, format: NUMBER, total: true },
          { label: 'Tổng tiền', width: 24, format: MONEY, total: true },
          { label: 'Trạng thái', width: 26 },
          { label: 'Ngày đặt (UTC+7)', width: 24, format: DATE },
          { label: 'Ghi chú', width: 40 },
          { label: 'Mã người dùng', width: 32 },
        ],
        items.map((order) => [
          text(order.id),
          text(order.customerInfo?.fullName),
          text(order.userEmail),
          text(order.customerInfo?.phone),
          text(order.customerInfo?.address),
          (order.items || []).reduce((sum, item) => sum + number(item.qty), 0),
          number(order.totalAmount),
          statusLabel(order.status),
          excelDate(order.createdAt),
          text(order.customerInfo?.note),
          text(order.userId),
        ]),
        options,
      );
      statusRules(sheet, 'H', items.length, [
        ['Chờ xác nhận', 'A96B16'],
        ['Đang giao hàng', '276BA3'],
        ['Đã giao thành công', '25704C'],
        ['Đã hủy', 'BC403C'],
      ]);
      const lines = items.flatMap((order) =>
        (order.items || []).map((item) => [
          text(order.id),
          text(item.id),
          item.collectionType === 'accessories' ? 'Phụ kiện' : 'Máy ảnh',
          text(item.title),
          number(item.qty),
          number(item.currentPrice),
          number(item.qty) * number(item.currentPrice),
        ]),
      );
      const details = tableSheet(
        book,
        'Chi tiet don',
        'CHI TIẾT SẢN PHẨM TRONG ĐƠN',
        [
          { label: 'Mã đơn hàng', width: 30 },
          { label: 'Mã sản phẩm', width: 30 },
          { label: 'Phân loại', width: 18 },
          { label: 'Tên sản phẩm', width: 42 },
          { label: 'Số lượng', width: 16, format: NUMBER, total: true },
          { label: 'Đơn giá', width: 24, format: MONEY },
          { label: 'Thành tiền', width: 24, format: MONEY, total: true },
        ],
        lines,
        options,
      );
      lines.forEach((values, index) => {
        details.getCell(index + 8, 7).value = {
          formula: `E${index + 8}*F${index + 8}`,
          result: values[6],
        };
      });
    } else if (key === 'users') {
      tableSheet(
        book,
        names[key],
        'HỒ SƠ NGƯỜI DÙNG',
        [
          { label: 'Mã hồ sơ', width: 32 },
          { label: 'UID', width: 32 },
          { label: 'Email', width: 36 },
          { label: 'Quyền', width: 18 },
          { label: 'Tên hiển thị', width: 30 },
          { label: 'Ngày tham gia (UTC+7)', width: 26, format: DATE },
        ],
        items.map((user) => [
          text(user.id),
          text(user.uid || user.id),
          text(user.email),
          normalizeRole(user.role) === 'admin' ? 'ADMIN' : 'USER',
          text(user.displayName || user.fullName),
          excelDate(user.createdAt),
        ]),
        options,
      );
    }
  }
  summary.eachRow((row) => {
    row.height = Math.max(row.height || 23, 25);
    row.eachCell((cell) => {
      if (!cell.font) cell.font = font;
      cell.alignment = { vertical: 'middle', wrapText: true, ...cell.alignment };
    });
  });
  summary.getRow(7).eachCell((cell) => {
    cell.font = { ...font, bold: true, color: { argb: COLOR.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.green } };
  });
  for (let row = 8; row < 8 + picked.length; row++)
    summary.getRow(row).eachCell((cell) => {
      cell.font = { ...font, bold: cell.col === 5 };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: row % 2 ? COLOR.pale : COLOR.white },
      };
    });
  return book;
}
export async function downloadAdminReport(data, options) {
  const book = await createAdminWorkbook(data, options);
  const buffer = await book.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `MYFCam_Bao-cao_${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(options?.now || new Date())}.xlsx`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
