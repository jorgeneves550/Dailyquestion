/********************************************** */
/*******UTILS********************************* */

function debugSheets() {
  const ss = SpreadsheetApp.getActive();

  const q  = ss.getSheetByName("Questions");
  const s  = ss.getSheetByName("Students");
  const r  = ss.getSheetByName("Responses");

  Logger.log("Questions: " + (q ? "OK" : "NOT FOUND"));
  Logger.log("Students: " + (s ? "OK" : "NOT FOUND"));
  Logger.log("Responses: " + (r ? "OK" : "NOT FOUND"));
}

function debugResponsesColumns() {
  const sheet = SpreadsheetApp.getActive().getSheetByName("Responses");
  const header = sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0];
  Logger.log(header);
}

function debugQuestionTextRead() {
  const q = getQuestionById("ALGUM_ID_DE_PERGUNTA_JA_RESPONDIDA");
  Logger.log(q);
}

/******************************************** */
function getSetupValue(paramName) {
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName("Setup");
  if (!sheet) throw new Error("❌ Aba 'Setup' não encontrada.");

  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    const key = (data[i][0] || "").toString().trim().toUpperCase();
    if (key === paramName.toUpperCase()) {
      return (data[i][2] || "").toString().trim(); // valor da coluna C
    }
  }

  return ""; // se não encontrar
}