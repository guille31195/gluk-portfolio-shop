/**
 * Google Apps Script for the Gluk sales register Sheet.
 * Paste into the Sheet: Extensions > Apps Script. See docs/sales-register.md.
 *
 * When a row on the Sales tab has Source = "In person", an artwork slug in column D and a
 * format (Large or Small) in column E, this takes the next edition number from the website
 * (so the site's "remaining" count drops), then fills the title, edition and costs.
 */
var SITE = 'https://glukart.com';
var SALES = 'Sales';
var COSTS = 'Costs';

// Run once from the editor: installs the edit trigger. Then set IN_PERSON_SALE_SECRET under
// Project Settings > Script properties (the same value as in Netlify).
function install() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onSaleEdit').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
}

function onSaleEdit(e) {
  var sheet = e.range.getSheet();
  if (sheet.getName() !== SALES) return;
  for (var row = Math.max(2, e.range.getRow()); row <= e.range.getLastRow(); row++) processRow(sheet, row);
}

function processRow(sheet, row) {
  var v = sheet.getRange(row, 1, 1, 12).getValues()[0]; // A to L
  var source = String(v[2]).trim().toLowerCase();
  var slug = String(v[3]).trim();
  var format = String(v[4]).trim().toLowerCase();
  if (source !== 'in person' || !slug || !format || String(v[5]).trim()) return; // F set = already numbered
  var note = sheet.getRange(row, 15); // O: messages for you

  // The sale id is created once, so a retry can never take a second edition number.
  var saleId = String(v[0]).trim();
  if (!saleId) {
    saleId = 'ip-' + Utilities.getUuid();
    sheet.getRange(row, 1).setValue(saleId);
  }

  var res = UrlFetchApp.fetch(SITE + '/api/in-person-sale', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('IN_PERSON_SALE_SECRET') },
    payload: JSON.stringify({ saleId: saleId, slug: slug, format: format }),
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  var body = {};
  try { body = JSON.parse(res.getContentText()); } catch (err) {}

  if (code !== 200) {
    var reasons = {
      'sold-out': 'Sold out: all editions of this format are taken.',
      'unknown-print': 'No print offered for that slug and format. Check the slug (from the artwork URL) and Large/Small.',
      unauthorized: 'Wrong or missing IN_PERSON_SALE_SECRET.',
      invalid: 'Check the slug and format.',
    };
    note.setValue(reasons[body.error] || 'Could not reach the site (' + code + '). Edit the format cell again to retry.');
    return;
  }

  var costs = lookupCosts(slug, format);
  sheet.getRange(row, 2).setValue(v[1] || new Date());
  sheet.getRange(row, 4).setValue(body.artworkTitle);
  sheet.getRange(row, 5).setValue(format === 'large' ? 'Large' : 'Small');
  sheet.getRange(row, 6).setValue(body.editionNumber + '/' + body.editionSize);
  if (v[10] === '' && costs.production !== null) sheet.getRange(row, 11).setValue(costs.production);
  if (v[11] === '' && costs.shipping !== null) sheet.getRange(row, 12).setValue(costs.shipping);
  note.clearContent();
}

function lookupCosts(slug, format) {
  var tab = SpreadsheetApp.getActive().getSheetByName(COSTS);
  var rows = tab ? tab.getRange(2, 1, Math.max(1, tab.getLastRow() - 1), 5).getValues() : [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === slug && String(rows[i][1]).trim().toLowerCase() === format) {
      var printing = rows[i][2], packaging = rows[i][3];
      var blank = printing === '' && packaging === '';
      return { production: blank ? null : Number(printing || 0) + Number(packaging || 0), shipping: rows[i][4] === '' ? null : Number(rows[i][4]) };
    }
  }
  return { production: null, shipping: null };
}
