/**
 * GenCaption – Google Apps Script Web App
 * Dán vào Extensions > Apps Script của Google Sheets của bạn.
 * Triển khai: Deploy > New deployment > Web app
 *   Execute as: Me
 *   Who has access: Anyone
 */

var TEMPLATE_SHEET = 'Templates';
var DATA_SHEET = 'Data';

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureTemplatesSheet_(ss) {
  var sheet = ss.getSheetByName(TEMPLATE_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(TEMPLATE_SHEET);
    sheet.getRange(1, 1, 1, 4).setValues([['id', 'name', 'json', 'updatedAt']]);
    sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doGet(e) {
  var params = e && e.parameter ? e.parameter : {};
  var action = params.action || 'ping';
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  try {
    if (action === 'ping') {
      return jsonResponse({ ok: true, message: 'GenCaption API hoạt động' });
    }

    if (action === 'templates') {
      var tSheet = ensureTemplatesSheet_(ss);
      var lastRow = tSheet.getLastRow();
      var list = [];
      if (lastRow >= 2) {
        var rows = tSheet.getRange(2, 1, lastRow, 4).getValues();
        for (var i = 0; i < rows.length; i++) {
          var id = String(rows[i][0] || '').trim();
          if (!id) continue;
          list.push({
            id: id,
            name: String(rows[i][1] || ''),
            json: String(rows[i][2] || '{}'),
            updatedAt: rows[i][3] ? String(rows[i][3]) : ''
          });
        }
      }
      return jsonResponse({ ok: true, templates: list });
    }

    if (action === 'data') {
      var dSheet = ss.getSheetByName(DATA_SHEET);
      if (!dSheet) {
        return jsonResponse({ ok: true, columns: [], rows: [] });
      }
      var dLast = dSheet.getLastRow();
      var dCol = dSheet.getLastColumn();
      if (dLast < 1 || dCol < 1) {
        return jsonResponse({ ok: true, columns: [], rows: [] });
      }
      var header = dSheet.getRange(1, 1, 1, dCol).getValues()[0].map(function (h) {
        return String(h || '').trim();
      });
      var rowsOut = [];
      if (dLast >= 2) {
        var dataRows = dSheet.getRange(2, 1, dLast, dCol).getValues();
        for (var r = 0; r < dataRows.length; r++) {
          var obj = { _row: r + 2 };
          var hasValue = false;
          for (var c = 0; c < header.length; c++) {
            var key = header[c];
            if (!key) continue;
            var val = dataRows[r][c];
            obj[key] = val === null || val === undefined ? '' : String(val);
            if (obj[key] !== '') hasValue = true;
          }
          if (hasValue) rowsOut.push(obj);
        }
      }
      return jsonResponse({ ok: true, columns: header.filter(function (x) { return x; }), rows: rowsOut });
    }

    return jsonResponse({ ok: false, error: 'action không hợp lệ' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var body = {};
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    body = JSON.parse(raw);
  } catch (parseErr) {
    return jsonResponse({ ok: false, error: 'JSON không hợp lệ' });
  }

  var action = body.action;

  try {
    if (action === 'saveTemplate') {
      var id = String(body.id || '').trim();
      var name = String(body.name || 'Mẫu không tên');
      var jsonStr = typeof body.json === 'string' ? body.json : JSON.stringify(body.json || {});
      if (!id) {
        id = Utilities.getUuid();
      }
      var tSheet = ensureTemplatesSheet_(ss);
      var lastRow = tSheet.getLastRow();
      var now = new Date().toISOString();
      var foundRow = -1;
      if (lastRow >= 2) {
        var ids = tSheet.getRange(2, 1, lastRow, 1).getValues();
        for (var i = 0; i < ids.length; i++) {
          if (String(ids[i][0]).trim() === id) {
            foundRow = i + 2;
            break;
          }
        }
      }
      if (foundRow > 0) {
        tSheet.getRange(foundRow, 1, foundRow, 4).setValues([[id, name, jsonStr, now]]);
      } else {
        tSheet.appendRow([id, name, jsonStr, now]);
      }
      return jsonResponse({ ok: true, id: id, updatedAt: now });
    }

    if (action === 'deleteTemplate') {
      var delId = String(body.id || '').trim();
      if (!delId) {
        return jsonResponse({ ok: false, error: 'Thiếu id' });
      }
      var sheet = ensureTemplatesSheet_(ss);
      var lr = sheet.getLastRow();
      if (lr >= 2) {
        var allIds = sheet.getRange(2, 1, lr, 1).getValues();
        for (var j = allIds.length - 1; j >= 0; j--) {
          if (String(allIds[j][0]).trim() === delId) {
            sheet.deleteRow(j + 2);
            break;
          }
        }
      }
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'action không hợp lệ' });
  } catch (err2) {
    return jsonResponse({ ok: false, error: String(err2.message || err2) });
  }
}