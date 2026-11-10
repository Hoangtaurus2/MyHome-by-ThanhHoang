// TỰ TẠO từ src/hiu/collector.js bằng scripts/build-extension.mjs — đừng sửa tay.
(function(MYHOME_ORIGIN){// Đoạn mã chạy BÊN TRONG trang student.hiu.vn (qua nút dấu trang "Lấy lịch HIU").
// File này được nhúng nguyên văn (import ?raw) và bọc trong function(MYHOME_ORIGIN){ ... }.
// Không dùng import/biến ngoài. Logic đọc bảng chuyển từ tab-tkb/scraper/scrape_tkb.py.
'use strict';
var TKB_URL = 'https://student.hiu.vn/lich-theo-tuan.html';
var CA_MAP = { 'Sáng': 'morning', 'Chiều': 'afternoon', 'Tối': 'evening' };
var MAX_WEEKS = 20;
var sleep = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };
var D = typeof document !== 'undefined' ? document : null; // trang đang đọc lịch: trang hiện tại, hoặc trang Lịch theo tuần mở trong khung ẩn

function detectType(cls, bg) {
  var c = String(cls || '').toLowerCase();
  if (c.indexOf('color-lichhoctamngung') >= 0) return 'suspended';
  if (c.indexOf('color-lichthichinhthuc') >= 0) return 'official_exam';
  if (c.indexOf('color-lichthi') >= 0) return 'exam';
  if (c.indexOf('color-lichhocthuchanh') >= 0) return 'practical';
  if (c.indexOf('color-lichhoctructuyen') >= 0) return 'online';
  var b = String(bg || '').toLowerCase().replace(/\s/g, '');
  if (b.indexOf('rgb(113,203,53)') >= 0 || b.indexOf('71cb35') >= 0 || b.indexOf('rgb(92,184,92)') >= 0 || b.indexOf('5cb85c') >= 0) return 'practical';
  if (b.indexOf('rgb(91,192,222)') >= 0 || b.indexOf('5bc0de') >= 0 || b.indexOf('rgb(146,214,255)') >= 0 || b.indexOf('92d6ff') >= 0) return 'online';
  if (b.indexOf('rgb(240,230,140)') >= 0) return 'exam';
  if (b.indexOf('rgb(212,237,218)') >= 0) return 'official_exam';
  if (b.indexOf('rgb(192,57,43)') >= 0 || b.indexOf('c0392b') >= 0) return 'suspended';
  return 'theory';
}

function titleCase(value) {
  return String(value || '').trim().split(/\s+/).filter(Boolean).map(function (word) {
    return word.charAt(0).toLocaleUpperCase('vi') + word.slice(1).toLocaleLowerCase('vi');
  }).join(' ');
}

function parseCell(text, thu, dateStr, session, cls, bg) {
  var lines = String(text || '').split(/\n+/).map(function (line) { return line.trim(); }).filter(Boolean);
  if (!lines.length) return null;
  var lesson = { subject: lines[0], classCode: '', tietStart: '', tietEnd: '', timeStart: '', timeEnd: '', room: '', teacher: '', thu: thu, date: '', session: session, lessonType: '' };
  var examTime = false;
  lines.slice(1).forEach(function (line) {
    var parts;
    if (line.indexOf('Tiết:') === 0) { parts = line.slice(5).trim().split(/\s*[-–]\s*/); lesson.tietStart = parts[0] || ''; lesson.tietEnd = parts[1] || lesson.tietStart; }
    else if (line.indexOf('Giờ thi:') === 0) { examTime = true; lesson.timeStart = line.slice(8).trim(); lesson.timeEnd = ''; }
    else if (line.indexOf('Giờ:') === 0) { parts = line.slice(4).trim().split(/\s*[-–]\s*/); lesson.timeStart = parts[0] || ''; lesson.timeEnd = parts[1] || ''; }
    else if (line.indexOf('Phòng:') === 0) lesson.room = line.slice(6).trim();
    else if (line.indexOf('GV:') === 0) lesson.teacher = titleCase(line.slice(3));
    else if (!lesson.classCode) lesson.classCode = line;
  });
  var m = String(dateStr || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) lesson.date = ('0' + m[1]).slice(-2) + '/' + ('0' + m[2]).slice(-2) + '/' + m[3];
  lesson.lessonType = examTime ? 'exam' : detectType(cls, bg);
  return lesson;
}

// tableData: [[{text, cls, bg, blocks:[{text, cls, bg}]}]] — dòng đầu là tiêu đề Thứ/ngày, cột đầu là Ca.
function parseTable(tableData) {
  if (!tableData || !tableData.length) return { weekStart: '', weekEnd: '', thuDates: {}, lessons: [] };
  var headers = tableData[0].slice(1).map(function (cell) {
    var lines = String(cell.text || '').split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
    var date = lines.slice(1).filter(function (line) { return /\d{1,2}\/\d{1,2}\/\d{4}/.test(line); })[0] || '';
    return { thu: lines[0] || '', date: date };
  });
  var lessons = [];
  tableData.slice(1).forEach(function (row) {
    if (!row || !row.length) return;
    var caVn = String(row[0].text || '').trim();
    var session = CA_MAP[caVn] || caVn.toLowerCase();
    headers.forEach(function (header, index) {
      var cell = row[index + 1];
      if (!cell) return;
      var blocks = cell.blocks && cell.blocks.length ? cell.blocks : [cell];
      blocks.forEach(function (block) {
        var lesson = parseCell(block.text, header.thu, header.date, session, block.cls || cell.cls, block.bg || cell.bg);
        if (lesson) lessons.push(lesson);
      });
    });
  });
  var dates = headers.map(function (h) { return h.date; }).filter(Boolean);
  var thuDates = {};
  headers.forEach(function (h) { if (h.date) thuDates[h.thu] = h.date; });
  return { weekStart: dates[0] || '', weekEnd: dates[dates.length - 1] || '', thuDates: thuDates, lessons: lessons };
}

function hasSuspiciousGap(week) {
  var counts = Object.keys(week.thuDates).map(function (thu) {
    var date = week.thuDates[thu];
    return week.lessons.filter(function (lesson) { return lesson.date === date; }).length;
  });
  for (var i = 1; i < counts.length - 1; i += 1) if (counts[i] === 0 && counts[i - 1] > 0 && counts[i + 1] > 0) return true;
  return false;
}

function readTableData() {
  var table = D.querySelector('table');
  if (!table) return null;
  return Array.prototype.map.call(table.querySelectorAll('tr'), function (row) {
    return Array.prototype.map.call(row.querySelectorAll('td, th'), function (cell) {
      var inners = Array.prototype.slice.call(cell.querySelectorAll('div.content'));
      var target = inners[0] || cell;
      var bgOf = function (el) { return el.style.backgroundColor || D.defaultView.getComputedStyle(el).backgroundColor || ''; };
      return {
        text: cell.innerText.trim(),
        cls: [cell.className, inners[0] ? inners[0].className : ''].join(' '),
        bg: bgOf(target),
        blocks: inners.map(function (inner) { return { text: inner.innerText.trim(), cls: [cell.className, inner.className].join(' '), bg: bgOf(inner) }; })
          .filter(function (block) { return block.text; })
      };
    });
  });
}

function clickText(text) {
  var el = Array.prototype.find.call(D.querySelectorAll('a,button,span.k-button,input[type=button]'), function (node) {
    return (node.innerText || node.value || '').trim() === text;
  });
  if (el) el.click();
  return Boolean(el);
}

async function readWeek(previousStart) {
  for (var waited = 0; waited < 15000; waited += 300) {
    var data = readTableData();
    var week = parseTable(data || []);
    if (week.weekStart && week.weekStart !== previousStart) {
      await sleep(600);
      week = parseTable(readTableData() || []);
      if (hasSuspiciousGap(week)) { await sleep(1500); var again = parseTable(readTableData() || []); if (again.lessons.length > week.lessons.length) week = again; }
      return week;
    }
    await sleep(300);
  }
  throw new Error('Trang HIU không tải được tuần tiếp theo. Hãy thử lại.');
}

function panel() {
  var box = document.getElementById('myhome-hiu-panel');
  if (box) return box;
  box = document.createElement('div');
  box.id = 'myhome-hiu-panel';
  box.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;width:min(340px,calc(100vw - 32px));padding:16px;border-radius:14px;background:#fffefa;color:#252722;box-shadow:0 12px 40px rgba(0,0,0,.25);font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif';
  document.body.appendChild(box);
  return box;
}
function show(html) { panel().innerHTML = '<strong style="display:block;margin-bottom:6px">My Home · Lấy lịch HIU</strong>' + html; }
function button(label, primary) { return '<button type="button" style="margin:10px 8px 0 0;padding:8px 12px;border:0;border-radius:9px;cursor:pointer;font:inherit;font-weight:600;' + (primary ? 'background:#252722;color:#fff' : 'background:#eee8dc;color:#252722') + '">' + label + '</button>'; }

function download(data) {
  var blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  var link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'timetable.json';
  document.body.appendChild(link);
  link.click();
  setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 1000);
}

// Kết nối với tab My Home được mở ngay lúc bấm dấu trang.
var link = { target: null, ready: false, received: false, queue: [] };
function connectMyHome() {
  if (!MYHOME_ORIGIN) return;
  link.target = window.open(MYHOME_ORIGIN + '/#living-room', 'myhome-hiu-import');
  window.addEventListener('message', function (event) {
    if (event.origin !== MYHOME_ORIGIN || !event.data) return;
    if (event.data.type === 'myhome-hiu-ready') {
      link.ready = true;
      link.queue.splice(0).forEach(function (message) { link.target.postMessage(message, MYHOME_ORIGIN); });
    }
    if (event.data.type === 'myhome-hiu-received') { link.received = true; show('Xong ✓ Lịch đã gửi sang My Home (' + elapsed() + '). Bạn có thể đóng trang này.'); }
  });
}
function post(message) {
  if (!link.target) return;
  if (link.ready) link.target.postMessage(message, MYHOME_ORIGIN); else link.queue.push(message);
}
function offerDownload(data, reason) {
  show(reason + button('Tải file lịch', true));
  panel().querySelector('button').onclick = function () { download(data); };
}
function sendToMyHome(data) {
  if (!link.target) return offerDownload(data, 'Trình duyệt chặn mở tab My Home. Bạn có thể tải file lịch rồi chọn file ở nút Cập nhật.');
  post({ type: 'myhome-hiu-timetable', data: data });
  setTimeout(function () {
    if (!link.received) offerDownload(data, 'My Home chưa nhận được lịch. Bạn có thể tải file lịch rồi chọn file ở nút Cập nhật.');
  }, 20000);
}

// Mở trang Lịch theo tuần trong khung ẩn (cùng tên miền HIU nên đọc được), dùng khi đang ở trang HIU khác.
function loadTkbFrame(url) {
  return new Promise(function (resolve) {
    var frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:1280px;height:900px;border:0;visibility:visible';
    frame.setAttribute('aria-hidden', 'true');
    frame.src = url;
    document.body.appendChild(frame);
    var started = Date.now();
    (function poll() {
      try {
        var doc = frame.contentDocument;
        if (doc && doc.readyState !== 'loading' && /lich-theo-tuan/.test(doc.location.pathname) && doc.querySelector('table tr')) return resolve(doc);
        if (doc && /dang-nhap|login/i.test(doc.location.href)) return resolve('login');
      } catch (error) { return resolve(null); }
      if (Date.now() - started > 20000) return resolve(null);
      setTimeout(poll, 300);
    })();
  });
}

var startedAt = Date.now();
function elapsed() {
  var seconds = Math.round((Date.now() - startedAt) / 1000);
  return Math.floor(seconds / 60) + ':' + ('0' + (seconds % 60)).slice(-2);
}
function progress(weeks) {
  var lessons = weeks.reduce(function (sum, week) { return sum + week.lessons.length; }, 0);
  var text = 'Đang đọc lịch HIU… đã đọc ' + weeks.length + ' tuần, ' + lessons + ' buổi · ' + elapsed();
  show(text + '<div style="margin-top:6px;color:#77776f;font-size:12px">Thường mất 20–40 giây. Đừng đóng trang này.</div>');
  post({ type: 'myhome-hiu-progress', text: text });
}

async function run() {
  startedAt = Date.now();
  var mock = Boolean(document.querySelector('[data-mock-hiu]'));
  if (!/(^|\.)hiu\.vn$/.test(location.hostname) && !mock) {
    alert('Hãy đăng nhập student.hiu.vn trước, rồi bấm “Lấy lịch HIU” khi đang ở trang HIU.');
    return;
  }
  connectMyHome(); // phải gọi ngay khi bấm, trước mọi bước chờ, để trình duyệt cho mở tab
  show('Đang mở lịch HIU…');
  post({ type: 'myhome-hiu-progress', text: 'Đang đọc lịch HIU…' });
  var onTkbPage = /lich-theo-tuan/.test(location.pathname) && document.querySelector('table');
  if (!onTkbPage) {
    var frameDoc = await loadTkbFrame(mock ? new URL('lich-theo-tuan.html', location.href).href : TKB_URL);
    if (frameDoc === 'login') { show('Bạn chưa đăng nhập HIU (hoặc phiên đã hết hạn). Hãy đăng nhập rồi bấm lại.'); post({ type: 'myhome-hiu-progress', text: 'Chưa đăng nhập HIU. Hãy đăng nhập rồi bấm lại “Lấy lịch HIU”.' }); return; }
    if (!frameDoc) { location.href = TKB_URL; return; }
    D = frameDoc;
  }
  show('Đang đọc lịch tuần này…');
  try {
    clickText('Hiện tại');
    await sleep(1500);
    var weeks = [await readWeek('')];
    progress(weeks);
    var emptyRun = 0;
    for (var i = 1; i < MAX_WEEKS; i += 1) {
      if (!clickText('Tiếp')) break;
      var week = await readWeek(weeks[weeks.length - 1].weekStart);
      weeks.push(week);
      progress(weeks);
      emptyRun = week.lessons.length ? 0 : emptyRun + 1;
      if (emptyRun >= 4) break; // đọc qua được kỳ nghỉ dài (Tết 2–3 tuần)
    }
    clickText('Hiện tại');
    var total = weeks.reduce(function (sum, week) { return sum + week.lessons.length; }, 0);
    var data = { source: 'student.hiu.vn', scrapedAt: new Date().toISOString(), weeks: weeks };
    show('Xong ✓ Đọc ' + weeks.length + ' tuần (' + weeks[0].weekStart + ' → ' + weeks[weeks.length - 1].weekEnd + '), ' + total + ' buổi học · ' + elapsed() + '. Đang gửi sang My Home…');
    sendToMyHome(data);
  } catch (error) {
    var message = error && error.message ? error.message : String(error);
    show('Lỗi: ' + message);
    post({ type: 'myhome-hiu-progress', text: 'Không lấy được lịch HIU: ' + message });
  }
}

if (!globalThis.__HIU_COLLECTOR_TEST__) run();
return { parseTable: parseTable, parseCell: parseCell, detectType: detectType, hasSuspiciousGap: hasSuspiciousGap };

})("https://thanhhoang.web.app");
