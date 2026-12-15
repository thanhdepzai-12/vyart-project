import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { createAdminWorkbook } from '../src/services/adminReports.js';
import { dashboardStats, filterRecords, inDateRange } from '../src/admin/config/adminNavigation.js';

const camera = {
  id: 'camera-1',
  title: '=HYPERLINK("https://example.test","text")',
  currentPrice: 1200000,
  oldPrice: '',
  purchases: 3,
  isBestSeller: true,
  isOutOfStock: false,
  img: 'https://example.test/camera.png',
};
const completed = {
  id: 'complete-1',
  userId: 'user-1',
  userEmail: 'member@example.test',
  customerInfo: {
    fullName: 'Nguyễn Văn A',
    phone: '0900123456',
    address: 'Hà Nội',
    note: 'Giao giờ hành chính',
  },
  items: [{ ...camera, qty: 2, collectionType: 'products' }],
  status: 'completed',
  totalAmount: 2400000,
  createdAt: new Date('2026-11-01T02:00:00Z'),
};
const data = {
  products: [camera],
  accessories: [],
  orders: [
    completed,
    {
      ...completed,
      id: 'pending-1',
      status: 'pending',
      totalAmount: 1200000,
      items: [{ ...camera, qty: 1 }],
    },
  ],
  users: [
    {
      id: 'user-1',
      uid: 'user-1',
      email: 'member@example.test',
      role: 'admin ',
      createdAt: new Date('2026-10-01T00:00:00Z'),
    },
  ],
};

test('Excel export preserves every dataset, typed values, safe text and reconciled formula results after saving', async () => {
  const book = await createAdminWorkbook(data, {
    now: new Date('2026-11-01T06:00:00Z'),
    reporter: 'admin@example.test',
  });
  const buffer = await book.xlsx.writeBuffer();
  const loaded = new ExcelJS.Workbook();
  await loaded.xlsx.load(buffer);
  assert.deepEqual(
    loaded.worksheets.map((sheet) => sheet.name),
    ['Tong quan', 'May anh', 'Phu kien', 'Don hang', 'Chi tiet don', 'Nguoi dung'],
  );
  const summary = loaded.getWorksheet('Tong quan');
  assert.equal(summary.getCell('C8').result, 1);
  assert.equal(summary.getCell('C9').result, 0);
  assert.equal(summary.getCell('C10').result, 2);
  assert.equal(summary.getCell('E10').result, 3600000);
  assert.equal(summary.getCell('E14').result, 2400000);
  assert.match(summary.getCell('E14').value.formula, /SUMIF/);
  const products = loaded.getWorksheet('May anh');
  assert.equal(products.getCell('B8').value, camera.title);
  assert.equal(products.getCell('B8').type, ExcelJS.ValueType.String);
  assert.equal(products.getCell('C8').value, 1200000);
  assert.equal(products.getCell('D8').value, null);
  assert.equal(products.getCell('A7').fill.fgColor.argb, '10271F');
  assert.equal(products.getCell('A7').font.color.argb, 'FFFFFF');
  assert.equal(products.views[0].ySplit, 7);
  assert.ok(products.getTable('MYFCam_Mayanh'));
  assert.equal(products.views[0].showGridLines, false);
  const orders = loaded.getWorksheet('Don hang');
  assert.equal(orders.getCell('D8').value, '0900123456');
  assert.ok(orders.getCell('I8').value instanceof Date);
  assert.equal(orders.getCell('I8').value.toISOString(), '2026-11-01T09:00:00.000Z');
  assert.equal(loaded.getWorksheet('Chi tiet don').getCell('G8').result, 2400000);
  assert.equal(loaded.getWorksheet('Nguoi dung').getCell('D8').value, 'ADMIN');
});
test('empty exports and selected datasets remain valid workbooks', async () => {
  const book = await createAdminWorkbook(
    { users: [] },
    { selected: ['users'], scope: 'Không có hồ sơ phù hợp' },
  );
  assert.deepEqual(
    book.worksheets.map((sheet) => sheet.name),
    ['Tong quan', 'Nguoi dung'],
  );
  assert.equal(book.getWorksheet('Tong quan').getCell('C8').result, 0);
  assert.equal(book.getWorksheet('Nguoi dung').getCell('A8').value, null);
  assert.ok((await book.xlsx.writeBuffer()).byteLength > 1000);
  await assert.rejects(() => createAdminWorkbook(data, { selected: [] }), /ít nhất một bảng/);
});
test('dashboard and date filters keep cancelled/pending values separate from completed revenue', () => {
  const stats = dashboardStats(data, new Date('2026-11-01T06:00:00Z'));
  assert.equal(stats.revenue, 2400000);
  assert.equal(stats.pending, 1);
  assert.equal(stats.months.length, 6);
  assert.equal(stats.months.at(-1).value, 2400000);
  assert.equal(inDateRange(new Date('2026-10-31T18:00:00Z'), '2026-11-01', '2026-11-01'), true);
  assert.equal(inDateRange(null, '2026-11-01', ''), false);
  assert.equal(filterRecords('orders', data.orders, { status: 'pending' }).length, 1);
  assert.equal(filterRecords('orders', data.orders, { search: 'nguyen van a' }).length, 2);
  assert.equal(filterRecords('orders', data.orders, { from: '2026-11-02' }).length, 0);
  assert.equal(filterRecords('users', data.users, { status: 'admin' }).length, 1);
});
