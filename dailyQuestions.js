/*********CONFIGURAÇÔES*************/
// Alteração feita via VS Code

const SPREADSHEET_ID = '1vdfvoie8qtCLO7U_TforzxDchDl7Ultw7wEa76Ip3JE';
const SHEET_QUESTIONS = "Questions";
const SHEET_STUDENTS  = "Students";
const SHEET_RESPONSES = "Responses";
const SHEET_SETUP = "setup";

const WEBAPP_URL = "https://script.google.com/macros/s/AKfycbzB9_MnadXqRnSxzArs7kktsfq0zhogtRptFZFU7SCMuKqEPCcqTx4x5hGa_IaItGIS/exec"; // Após publicar o Web App

/**********************************/
/******************************** */
const ss = SpreadsheetApp.openById(SPREADSHEET_ID)

function sendDailyQuestions() {
  //const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const studentsSheet = ss.getSheetByName(SHEET_STUDENTS);
  const questionsSheet = ss.getSheetByName(SHEET_QUESTIONS);

  const students = getStudentsToSend(studentsSheet);
  if (students.length === 0) {
    Logger.log("⚠️ Nenhum aluno ativo encontrado.");
    return { sentCount: 0, totalActive: 0 };
  }

  let sentCount = 0;
  students.forEach(student => {
    try {
      const question = getRandomQuestionForStudent(student.studentId, questionsSheet);
      if (!question) return;

      const token = generateToken(student.studentId);
      saveToken(student.studentId, token, question.questionId);

      const emailHtml = generateEmailHtml(student, question, token);

      GmailApp.sendEmail(
        student.email,
        "A tua questão diária",
        "O seu cliente de email não suporta HTML.",
        { htmlBody: emailHtml }
      );

      updateStudentLastSent(student.studentId);
      sentCount++;
    } catch (err) {
      Logger.log(`❌ Erro ao enviar para ${student.email}: ${err.message}`);
    }
  });

  Logger.log(`✅ Questões enviadas a ${sentCount} de ${students.length} alunos.`);
  return { sentCount: sentCount, totalActive: students.length };
}


/************** 📜 Histórico de Envios **************/
function logSendAction(type, activeCount, sentCount, notes) {
  //const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName("Logs");

  // Cria a folha se não existir
  if (!sheet) {
    Logger.log("📝 A criar folha Logs...");
    sheet = ss.insertSheet("Logs");
    sheet.appendRow(["Data", "Tipo", "Total Ativos", "Total Enviados", "Observações"]);
  }

  const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
  Logger.log(`🟩 Escrevendo log: ${now}, ${type}, ${activeCount}, ${sentCount}, ${notes}`);

  // Escreve o registo
  sheet.appendRow([now, type, activeCount, sentCount, notes]);
  Logger.log("✅ Log escrito com sucesso!");
}


/************** 📤 Trigger do envio diário **************/

function triggerSendDailyQuestions() {
  try {
    //const ss = SpreadsheetApp.getActive();
    const studentsSheet = ss.getSheetByName(SHEET_STUDENTS);
    const students = getStudentsToSend(studentsSheet);
    const totalActive = students.length;

    const result = sendDailyQuestions();
    const sentCount = result && result.sentCount ? result.sentCount : 0;

    Logger.log(`📊 Chamando logSendAction... (${sentCount}/${totalActive})`);
    logSendAction("Envio Diário", totalActive, sentCount, "Envio manual pelo painel principal");

    return `Questões enviadas a ${sentCount} de ${totalActive} aluno(s) ativos.`;
  } catch (err) {
    Logger.log("❌ Erro no triggerSendDailyQuestions: " + err.message);
    logSendAction("Envio Diário", 0, 0, "Erro: " + err.message);
    throw err;
  }
}

/************** 🧪 Envio de Teste **************/
function triggerTestQuestion(email) {
  try {
    //const ss = SpreadsheetApp.getActive();
    const questionsSheet = ss.getSheetByName(SHEET_QUESTIONS);
    const allQuestions = questionsSheet.getDataRange().getValues();
    allQuestions.shift();

    const activeQuestions = allQuestions.filter(r => r[9] === "YES");
    if (activeQuestions.length === 0) throw new Error("Nenhuma questão ativa.");

    const question = activeQuestions[Math.floor(Math.random() * activeQuestions.length)];
    const qObj = {
      questionId: question[0],
      questionText: question[1],
      A: question[3],
      B: question[4],
      C: question[5],
      D: question[6],
      correct: question[7],
      type: question[8],
      active: question[9]
    };

    const fakeStudent = { name: "Professor (Teste)", email: email };
    const token = "TEST_" + Utilities.getUuid();
    const emailHtml = generateEmailHtml(fakeStudent, qObj, token);

    GmailApp.sendEmail(email, "🧪 Teste de Envio de Questão", "O seu cliente de email não suporta HTML.", { htmlBody: emailHtml });
    logSendAction("Envio de Teste", 1, 1, "Enviado para " + email);
    return "Enviada 1 questão de teste para " + email;
  } catch (err) {
    logSendAction("Envio de Teste", 1, 0, "Erro: " + err.message);
    throw err;
  }
}

/************** 📊 Obter histórico **************/
function getLogs() {
  //const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName("Logs");
  
  // 🧩 Se a folha não existir, devolve lista vazia
  if (!sheet) {
    Logger.log("⚠️ Folha 'Logs' não encontrada");
    return [];
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    Logger.log("⚠️ Nenhum log encontrado");
    return [];
  }

  // Lê apenas as colunas principais
  const range = sheet.getRange(2, 1, lastRow - 1, 5);
  const data = range.getValues();

  // Converte em lista de objetos
  const logs = data
    .filter(r => r[0]) // ignora linhas vazias
    .map(r => ({
      date: r[0] instanceof Date
        ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss")
        : r[0],
      type: r[1] || "",
      active: r[2] || 0,
      sent: r[3] || 0,
      notes: r[4] || ""
    }))
    .reverse(); // mostra o mais recente primeiro

  Logger.log("✅ " + logs.length + " logs carregados");
  return logs;
}

/***************************************** */
function getStudentsToSend(sheet) {
  const rows = sheet.getDataRange().getValues();
  const header = rows.shift();

  return rows
    .map(r => {
      return {
        studentId: r[0],
        name:      r[1],
        email:     r[2],
        sendDaily: r[3],
        lastSentDate: r[7]
      };
    })
    .filter(s => s.sendDaily === "YES");
}

/************************************************* */
function getRandomQuestionForStudent(studentId, questionsSheet) {
  const responsesSheet = SpreadsheetApp.getActive().getSheetByName(SHEET_RESPONSES);
  const lastRow = responsesSheet.getLastRow();

  let answeredIds = new Set();

  // Obter IDs das perguntas já respondidas (corrigido!)
  if (lastRow > 1) {
    const data = responsesSheet.getRange(2, 1, lastRow - 1, 5).getValues();
    data.forEach(row => {
      const sid = String(row[1]).trim();       // studentId
      const qid = String(row[2]).trim();       // questionId
      const answer = row[4];                   // resposta

      // Apenas respostas reais
      if (sid === String(studentId).trim() &&
          answer !== "" &&
          answer !== "SENT") {

        answeredIds.add(qid);
      }
    });
  }

  // Buscar perguntas
  const rows = questionsSheet.getDataRange().getValues();
  rows.shift();

  const availableQuestions = rows
    .map(r => ({
      questionId: String(r[0]).trim(),   // <-- convertido para string
      questionText: r[1],
      media: r[2],  // 👈 nova coluna,
      A: r[3],
      B: r[4],
      C: r[5],
      D: r[6],
      correct: r[7],
      type: r[8],
      active: r[9]

    }))
    .filter(q =>
      q.active === "YES" &&
      !answeredIds.has(q.questionId)
    );

  if (availableQuestions.length === 0) return null;

  return availableQuestions[Math.floor(Math.random() * availableQuestions.length)];
}


/************************************************ */
function generateToken(studentId) {
  return studentId + "_" + Utilities.getUuid();
}

function saveToken(studentId, token, questionId) {
  //const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName(SHEET_STUDENTS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === studentId) {
      sheet.getRange(i + 1, 9).setValue(token);
      sheet.getRange(i + 1, 7).setValue(new Date());
      return;
    }
  }
}

/***************************************************** */
function updateStudentLastSent(studentId) {
  //const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName(SHEET_STUDENTS);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === studentId) {
      sheet.getRange(i + 1, 7).setValue(new Date());
      return;
    }
  }
}

/******************************************** */
/*function generateMediaLinkHTML(mediaUrl) {
  if (!mediaUrl) return "";

  const url = mediaUrl.trim();
  let html = "";

  // 🎧 Áudio (mp3 / Drive)
  if (url.match(/\.(mp3|wav|ogg)$/i) || (url.includes("uc?export=download") && !url.match(/\.(mp4|mov|avi)$/i))) {
    html = `
      <p>
        <a href="${url}" target="_blank"
           style="background:#1a73e8; color:#fff; padding:8px 14px;
                  border-radius:6px; text-decoration:none;">
           Ouvir Áudio
        </a>
      </p>
    `;
  }

  // 🎬 Vídeo YouTube
  else if (url.includes("youtube.com") || url.includes("youtu.be")) {
    const match = url.match(/(?:v=|be\/)([a-zA-Z0-9_-]{11})/);
    const id = match ? match[1] : null;
    if (id) {
      html = `
        <p>
          <a href="https://www.youtube.com/watch?v=${id}" target="_blank"
             style="background:#ea4335; color:#fff; padding:8px 14px;
                    border-radius:6px; text-decoration:none;">
             Ver Vídeo no YouTube
          </a>
        </p>
      `;
    }
  }

  // 🎬 Vídeo Google Drive ou MP4
  else if (url.match(/\.(mp4|mov|avi)$/i) || url.includes("uc?export=download")) {
    html = `
      <p>
        <a href="${url}" target="_blank"
           style="background:#34a853; color:#fff; padding:8px 14px;
                  border-radius:6px; text-decoration:none;">
           Ver Vídeo
        </a>
      </p>
    `;
  }

  // 🖼️ Imagem
  else if (url.match(/\.(jpg|jpeg|png|gif|webp)$/i)) {
    html = `
      <p><a href="${url}" target="_blank">
        <img src="${url}" alt="Imagem da questão"
             style="max-width:250px; border-radius:8px; border:1px solid #ccc;">
      </a></p>
    `;
  }

  return html;
}*/

/**
 * Gera HTML com link clicável para multimédia (Drive, YouTube, sites, imagens).
 * - Detecta tipo de ficheiro: áudio, vídeo, imagem, PDF, genérico.
 * - Suporta Google Drive, YouTube e links externos.
 * - Retorna HTML simples e compatível com emails.
 */
function generateMediaLinkHTML(mediaUrl) {
  if (!mediaUrl || typeof mediaUrl !== "string" || mediaUrl.trim() === "") {
    return "";
  }

  mediaUrl = mediaUrl.trim();

  // 🧩 1. Link do Google Drive
  const driveRegex = /(?:drive\.google\.com\/file\/d\/|drive\.google\.com\/uc\?export=download&id=)([\w-]+)/;
  const driveMatch = mediaUrl.match(driveRegex);
  if (driveMatch && driveMatch[1]) {
    const fileId = driveMatch[1];
    const viewLink = `https://drive.google.com/file/d/${fileId}/view?usp=sharing`;

    // Inferir tipo de conteúdo pelo nome ou extensão
    const lower = mediaUrl.toLowerCase();

    if (lower.includes(".mp3") || lower.includes("audio")) {
      return `<a href="${viewLink}" target="_blank">Ouvir áudio no Google Drive</a>`;
    }
    if (lower.includes(".mp4") || lower.includes("video")) {
      return `<a href="${viewLink}" target="_blank">Ver vídeo no Google Drive</a>`;
    }
    if (lower.includes(".jpg") || lower.includes(".jpeg") || lower.includes(".png") || lower.includes(".gif")) {
      return `<a href="${viewLink}" target="_blank">Ver imagem no Google Drive</a>`;
    }
    if (lower.includes(".pdf")) {
      return `<a href="${viewLink}" target="_blank">Abrir documento PDF no Google Drive</a>`;
    }

    // Caso genérico
    return `<a href="${viewLink}" target="_blank">Abrir ficheiro no Google Drive</a>`;
  }

  // 🧩 2. YouTube
  const youtubeRegex = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com|youtu\.be)\/[\w\-?=&#]+/;
  if (youtubeRegex.test(mediaUrl)) {
    return `<a href="${mediaUrl}" target="_blank">Ver vídeo no YouTube</a>`;
  }

  // 🧩 3. Link de imagem externa (ex: https://site.com/imagem.png)
  const imageRegex = /\.(jpg|jpeg|png|gif)$/i;
  if (imageRegex.test(mediaUrl)) {
    return `<a href="${mediaUrl}" target="_blank">Ver imagem</a>`;
  }

  // 🧩 4. Áudio ou vídeo externo (link direto)
  const audioRegex = /\.(mp3|wav|ogg)$/i;
  if (audioRegex.test(mediaUrl)) {
    return `<a href="${mediaUrl}" target="_blank">Ouvir áudio</a>`;
  }

  const videoRegex = /\.(mp4|webm|mov)$/i;
  if (videoRegex.test(mediaUrl)) {
    return `<a href="${mediaUrl}" target="_blank">Ver vídeo</a>`;
  }

  // 🧩 5. Link genérico
  return `<a href="${mediaUrl}" target="_blank">Ver conteúdo</a>`;
}


/****************************************************** */
function generateEmailHtml(student, question, token) {
  // Gera o link HTML do media
  const mediaHTML = generateMediaLinkHTML(question.media);

  let body = `
    <p>Olá <b>${student.name}</b>,</p>
    <p>A tua questão para hoje:</p>
    <div>${question.questionText}</div>
    ${mediaHTML}
  `;

  // Opções de resposta
  if (question.type === "MCQ") {
    body += `
      <p>Seleciona uma opção:</p>
      <a href="${WEBAPP_URL}?t=${token}&q=${question.questionId}&a=A">
        <button>A) ${question.A}</button></a><br><br>
      <a href="${WEBAPP_URL}?t=${token}&q=${question.questionId}&a=B">
        <button>B) ${question.B}</button></a><br><br>
      <a href="${WEBAPP_URL}?t=${token}&q=${question.questionId}&a=C">
        <button>C) ${question.C}</button></a><br><br>
      <a href="${WEBAPP_URL}?t=${token}&q=${question.questionId}&a=D">
        <button>D) ${question.D}</button></a><br><br>
    `;
  } else {
    body += `
      <p>Responde na caixa abaixo e envia:</p>
      <form action="${WEBAPP_URL}" method="get">
        <input type="hidden" name="t" value="${token}">
        <input type="hidden" name="q" value="${question.questionId}">
        <textarea name="text" rows="5" cols="40"></textarea><br><br>
        <button type="submit">Enviar resposta</button>
      </form>
    `;
  }

  return body;
}

/*********************************************** */
function doGet(e) {
  // 🟩 1️⃣ Se nenhum parâmetro for passado, mostra o menu principal
  if (!e || !e.parameter || Object.keys(e.parameter).length === 0) {
    return renderHomeScreen();
  }

  // 🟦 2️⃣ Roteamento dos painéis administrativos e de visualização
  const p = e.parameter;

  // Painel de Gestão de Questões
  if (p.admin == "questions") {
    return renderQuestionManager();
  }

  // Painel de Gestão de Alunos
  if (p.admin == "students") {
    return renderStudentManager();
  }

  // Painel do aluno
  if (p.panel == "1") {
    return renderStudentPanel(p.studentId);
  }

  // Painel do professor (se existir)
  if (p.panel == "teacher") {
    return renderTeacherDashboard();
  }

  // Ranking Geral
  if (p.ranking == "general") {
    return renderGeneralRanking();
  }

  // Ranking por Grupo
  if (p.ranking == "group") {
    return renderGroupRanking(p.group);
  }

  if (p.panel == "relatorios") {
  return renderReportDashboard();
  }

  if (e.parameter.schedule == "1") {
  return renderSchedulePanel();
  }

if (e.parameter.test == "1") {
  const num = e.parameter.num;
  return generateRandomTest(Number(num));
}

if (e.parameter.admin == "openReview") {
  return renderOpenReviewPanel();
}

if (e.parameter.admin == "testEvaluation") {
  return renderTestEvaluationGrid();
}
  // 🟧 3️⃣ Lógica de resposta às perguntas por email (token, questionId)
  const token = p.t;
  const qId = p.q;
  const ansButton = p.a;
  const textAnswer = p.text;

  if (!token || !qId) {
    return htmlError("Acesso inválido.");
  }

  const student = getStudentByToken(token);
  if (!student) {
    return htmlError("Já respondeu a esta questão ou token inválido/expirado.");
  }

  if (hasAlreadyReplied(student.studentId, qId)) {
    return htmlError("Você já respondeu a esta questão.");
  }

  const question = getQuestionById(qId);
  const answer = ansButton || textAnswer;
  const correct = checkCorrectness(question, answer);

  storeResponse(student.studentId, question, answer, correct);
  invalidateToken(student.studentId);
  updateLastResponse(student.studentId);

  if (question.type === "OPEN") {
    return htmlPendingReview(question, answer);
  }

  if (correct === true) {
    return htmlCorrect(question, answer);
  }

  return htmlIncorrect(question, answer, question.correct);
}

/*********************************************** */
function getStudentByToken(token) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (rows[i][8] === token) {
      return {
        studentId: rows[i][0],
        name: rows[i][1]
      };
    }
  }
  return null; // token inválido
}

/*********************************************** */
function hasAlreadyReplied(studentId, questionId) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_RESPONSES);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (rows[i][1] === studentId &&
        rows[i][2] === questionId &&
        rows[i][4] !== "" &&
        rows[i][4] !== "SENT") {

      return true;
    }
  }
  return false;
}


/*********************************************** */
function getQuestionById(id) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_QUESTIONS);
  const rows = sheet.getDataRange().getValues();

  //(rows[i][0]) === id) // se a coparação falhar voltar a esta
  
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === String(id).trim()) {
      return {
        questionId: rows[i][0],
        questionText: rows[i][1],
        A: rows[i][3],
        B: rows[i][4],
        C: rows[i][5],
        D: rows[i][6],
        correct: rows[i][7],
        type: rows[i][8]
      };
    }
  }
}


/*********************************************** */
function checkCorrectness(question, answer) {
  if (question.type === "MCQ") {
    return answer === question.correct;
  }
  return null; // Questões abertas não têm avaliação automática
}

/*********************************************** */
function storeResponse(studentId, question, answer, correct) {
  
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_RESPONSES);
  // gradedBy só se aplica a MCQ
  const gradedBy = question.type === "MCQ" ? "auto" : "";

  // grade = 10 se correta (MCQ), vazio caso contrário
  const grade = question.type === "MCQ" ? (correct === true ? 10 : 0) : "";

  sheet.appendRow([
    new Date(),
    studentId,
    question.questionId,
    question.type,
    answer,
    correct,
    gradedBy,
    grade,
    question.questionText,
    "DAILY" // 👈 nova coluna: origem da resposta
  ]);

  updateGamification(studentId, question.type, correct);
}

/*********************************************** */
function updateLastResponse(studentId) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === studentId) {
      sheet.getRange(i + 1, 8).setValue(new Date());
      return;
    }
  }
}

/*********************************************** */
function html(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.HTML);
}

/************************************************** */
function htmlCorrect(question, answer) {
  const html =
    `
    <div style="font-family: Arial; text-align:center; margin-top:60px;">
      <h2 style="color:#28a745;">🎉 Resposta Correta!</h2>
      <p style="font-size:18px;">Excelente! Respondeste corretamente:</p>
      <p style="color:#155724;">${question.questionText}</p>
      <p><b>A tua resposta:</b> ${answer}</p>
    </div>
    `;
  return HtmlService.createHtmlOutput(html)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/******************************************************** */
function htmlIncorrect(question, given, correct) {
  const html =
    `
    <div style="font-family: Arial; text-align:center; margin-top:60px;">
      <h2 style="color:#dc3545;">❌ Oh, a tua resposta está incorreta</h2>
      <p style="font-size:18px;">Não foi desta vez…</p>

      <p style="color:#721c24;">${question.questionText}</p>

      <p><b>A tua resposta:</b> ${given}</p>
      <p><b>Resposta correta:</b> ${correct}</p>

      <p style="margin-top:20px; color:#6c757d;">
        Continua a praticar — estás no caminho certo! 💪
      </p>
    </div>
    `;
  return HtmlService.createHtmlOutput(html)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/************************************************* */
function htmlError(text) {
  const html =
    `
    <div style="font-family: Arial; text-align:center; margin-top:60px;">
      <h2 style="color:#dc3545;">⚠️ Erro</h2>
      <p>${text}</p>
    </div>
    `;
  return HtmlService.createHtmlOutput(html)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/****************************************************** */
function htmlPendingReview(question, answer) {
  const html =
    `
    <div style="font-family: Arial; text-align:center; margin-top:60px;">
      <h2 style="color:#007bff;">✏️ Resposta Recebida</h2>

      <p style="font-size:18px;">
        A tua resposta foi enviada com sucesso e será corrigida em breve.
      </p>

      <h3 style="margin-top:25px;">${question.questionText}</h3>

      <p><b>A tua resposta:</b></p>
      <div style="background:#f8f9fa; padding:10px; border-radius:5px; display:inline-block; max-width:80%;">
        ${answer}
      </div>

      <p style="margin-top:20px; color:#6c757d;">
        Obrigado pela tua excelente participação! 😊
      </p>
    </div>
    `;
  return HtmlService.createHtmlOutput(html)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/***************************************************** */
function updateGamification(studentId, type, correct) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === studentId) {

      let points = data[i][9] || 0;
      let stars  = data[i][10] || 0;

      if (type === "MCQ") {
        if (correct === true) {
          points += 10;
          stars  += 1;
        }
      } else if (type === "OPEN") {
        points += 5; // recompensa por participar
      }

      // cálculo do nível
      const level = calculateLevel(points);

      sheet.getRange(i + 1, 10).setValue(points);
      sheet.getRange(i + 1, 11).setValue(stars);
      sheet.getRange(i + 1, 12).setValue(level);

      return;
    }
  }
}

/***************************************** */
function calculateLevel(points) {
  if (points >= 500) return 5;
  if (points >= 300) return 4;
  if (points >= 150) return 3;
  if (points >= 50)  return 2;
  return 1;
}

/**************************************** */
function renderStudentPanel(studentId) {
  const student = getStudentData(studentId);
  if (!student) return htmlError("Aluno não encontrado.");

  const history = getStudentHistory(studentId);

  // Gerar linhas da tabela
  let historyHtml = "";
  history.forEach(h => {
    historyHtml += `
      <tr>
        <td>${h.timestamp}</td>
        <td><div>${h.question}</div></td>
        <td><div>${h.answer}</div></td>
        <td>${h.correct === true ? "✔️" : h.correct === false ? "❌" : "⏳"}</td>
      </tr>
    `;
  });

  // HTML MODERNO (CSS incluído)
  const html = `
    <div class="container">

      <h1>Painel do Aluno</h1>
      <h2>${student.name}</h2>

      <div class="stats">
        <div class="card">
          <h3>Nível</h3>
          <p>${student.level}</p>
        </div>
        <div class="card">
          <h3>Pontos</h3>
          <p>${student.points}</p>
        </div>
        <div class="card">
          <h3>Estrelas</h3>
          <p>${"⭐".repeat(student.stars)}</p>
        </div>
      </div>

      <h2>Histórico de Respostas</h2>

      <table class="history-table">
        <thead>
          <tr>
            <th>Data</th>
            <th>Questão</th>
            <th>Resposta</th>
            <th>Resultado</th>
          </tr>
        </thead>
        <tbody>
          ${historyHtml}
        </tbody>
      </table>
    </div>

    <style>
      body {
        font-family: Arial, sans-serif;
        background: #f4f6f9;
        margin: 0;
        padding: 20px;
      }

      .container {
        max-width: 900px;
        margin: auto;
        background: white;
        padding: 30px;
        border-radius: 12px;
        box-shadow: 0 4px 10px rgba(0,0,0,0.1);
      }

      h1 {
        margin-bottom: 5px;
        color: #333;
      }

      h2 {
        margin-top: 5px;
        color: #555;
      }

      .stats {
        display: flex;
        justify-content: space-between;
        margin: 20px 0;
      }

      .card {
        background: #007bff;
        color: white;
        width: 30%;
        padding: 15px;
        border-radius: 8px;
        text-align: center;
        box-shadow: 0 2px 6px rgba(0,0,0,0.15);
      }

      .card h3 {
        margin: 0 0 10px 0;
        font-size: 18px;
      }

      .card p {
        font-size: 22px;
        font-weight: bold;
      }

      .history-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 20px;
      }

      .history-table th {
        background: #007bff;
        color: white;
        padding: 10px;
      }

      .history-table td {
        background: #f8f9fa;
        padding: 10px;
        border-bottom: 1px solid #ddd;
        vertical-align: top;
      }

      tr:nth-child(even) td {
        background: #eef1f5;
      }

      td div {
        max-width: 400px;
        overflow-wrap: break-word;
      }
    </style>
  `;

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/******************************************** */
function getStudentData(studentId) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === studentId) {
      return {
        studentId: rows[i][0],
        name: rows[i][1],
        points: rows[i][9] || 0,
        stars: rows[i][10] || 0,
        level: rows[i][11] || 1
      };
    }
  }
  return null;
}

/******************************************** */
function getStudentHistory(studentId) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_RESPONSES);
  const rows = sheet.getDataRange().getValues();
  const header = rows.shift();

  const history = rows
    .filter(r => 
      r[1] === studentId &&
      (r[9] || "").toUpperCase() === "DAILY" // 👈 só respostas diárias
    )
    .map(r => ({
      timestamp: r[0],
      question: r[8],
      answer: r[4],
      correct: r[5]
    }))
    .reverse(); // mais recentes primeiro

  return history;
}


/*********************RANKING GERAL****************/
function renderGeneralRanking() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const turma = getSetupValue("TURMA");
  const escola = getSetupValue("ESCOLA");
  const rows = sheet.getDataRange().getValues();
  rows.shift(); // remove cabeçalho

  const students = rows
    .filter(r => r[1] && r[9] !== "")
    .map(r => ({
      name: r[1],
      group: r[4],
      points: Number(r[9]) || 0,
      stars: Number(r[10]) || 0,
      level: Number(r[11]) || 1
    }))
    .sort((a, b) => b.points - a.points);

  const top3 = students.slice(0, 3);
  const total = students.length;
  const avgPoints = students.reduce((sum, s) => sum + s.points, 0) / total || 0;

  // gerar linhas da tabela
  let tableRows = "";
  students.forEach((s, i) => {
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1;
    const progress = (s.points / (students[0]?.points || 1)) * 100;
    tableRows += `
      <tr>
        <td class="rank">${medal}</td>
        <td class="name">${s.name}</td>
        <td class="group">${s.group || "-"}</td>
        <td class="points">
          <div class="bar"><div class="fill" style="width:${progress}%"></div></div>
          <span>${s.points}</span>
        </td>
        <td class="stars">${"⭐".repeat(s.stars)}</td>
        <td class="level">${s.level}</td>
      </tr>
    `;
  });

  const html = `
  <html>
  <head>
    <style>
      body {
        font-family: 'Segoe UI', Arial, sans-serif;
        background: linear-gradient(180deg, #e8f0fe, #f8f9fa);
        margin: 0;
        padding: 30px;
      }

      .container {
        max-width: 950px;
        margin: auto;
        background: white;
        padding: 30px;
        border-radius: 15px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        animation: fadeIn 0.5s ease;
      }

      @keyframes fadeIn {
        from {opacity: 0; transform: translateY(10px);}
        to {opacity: 1; transform: translateY(0);}
      }

      h1 {
        text-align: center;
        margin-bottom: 10px;
        color: #1a73e8;
      }

      .summary {
        text-align: center;
        margin-bottom: 25px;
        color: #444;
      }

      .summary span {
        display: inline-block;
        margin: 0 15px;
        font-size: 16px;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 10px;
      }

      th {
        background: #1a73e8;
        color: white;
        padding: 10px;
        text-align: left;
        font-weight: 500;
        letter-spacing: 0.5px;
      }

      td {
        background: #f9fafb;
        padding: 10px;
        border-bottom: 1px solid #eee;
        vertical-align: middle;
      }

      tr:nth-child(even) td {
        background: #f1f3f5;
      }

      .rank {
        font-weight: bold;
        text-align: center;
      }

      .bar {
        width: 100%;
        height: 8px;
        background: #e9ecef;
        border-radius: 4px;
        overflow: hidden;
        margin-bottom: 4px;
      }

      .fill {
        height: 8px;
        background: linear-gradient(90deg, #1a73e8, #00c6ff);
      }

      .points span {
        font-weight: bold;
        font-size: 13px;
        color: #333;
      }

      .top3 {
        display: flex;
        justify-content: center;
        margin: 20px 0;
      }

      .top-card {
        background: #f8f9fa;
        border-radius: 10px;
        padding: 15px;
        width: 28%;
        text-align: center;
        margin: 0 10px;
        box-shadow: 0 3px 10px rgba(0,0,0,0.1);
        transition: 0.3s;
      }

      .top-card:hover {
        transform: translateY(-5px);
        background: #fff;
      }

      .top-card h3 {
        color: #1a73e8;
        margin: 5px 0;
      }

      .top-card p {
        color: #333;
        margin: 0;
      }

      .stars {
        text-align: center;
      }

      .level {
        text-align: center;
        font-weight: bold;
      }

    </style>
  </head>
  <body>
    <div class="container">
      <h2 style="text-align:center; color:#1565c0;">🏆 Ranking Geral de Alunos</h2>
        <p style="text-align:center; color:#555;">
          <b>${escola}</b><br>
          Turma: <b>${turma}</b>
        </p>
      <div class="summary">
        <span><b>Total de alunos:</b> ${total}</span>
        <span><b>Média de pontos:</b> ${avgPoints.toFixed(1)}</span>
        <span><b>Melhor pontuação:</b> ${students[0]?.points || 0}</span>
      </div>

      <div class="top3">
        ${top3.map((s, i) => `
          <div class="top-card">
            <h3>${i === 0 ? "🥇 1º Lugar" : i === 1 ? "🥈 2º Lugar" : "🥉 3º Lugar"}</h3>
            <p><b>${s.name}</b></p>
            <p>Pontos: ${s.points}</p>
            <p>Nível: ${s.level}</p>
            <p>${"⭐".repeat(s.stars)}</p>
          </div>
        `).join('')}
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Nome</th>
            <th>Grupo</th>
            <th>Pontos</th>
            <th>Estrelas</th>
            <th>Nível</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    </div>
  </body>
  </html>
  `;

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/*************RANQUING POR GRUPO *********** */
function renderGroupRanking(groupName) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const turma = getSetupValue("TURMA");
  const escola = getSetupValue("ESCOLA");
  const rows = sheet.getDataRange().getValues();
  rows.shift(); // remove cabeçalho

  const students = rows
    .filter(r => r[4] === groupName)
    .map(r => ({
      name: r[1],
      group: r[4],
      points: Number(r[9]) || 0,
      stars: Number(r[10]) || 0,
      level: Number(r[11]) || 1
    }))
    .sort((a, b) => b.points - a.points);

  if (students.length === 0) {
    return htmlError("Nenhum aluno encontrado no grupo: " + groupName);
  }

  const top3 = students.slice(0, 3);
  const total = students.length;
  const avgPoints = students.reduce((sum, s) => sum + s.points, 0) / total || 0;

  let tableRows = "";
  students.forEach((s, i) => {
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1;
    const progress = (s.points / (students[0]?.points || 1)) * 100;
    tableRows += `
      <tr>
        <td class="rank">${medal}</td>
        <td class="name">${s.name}</td>
        <td class="points">
          <div class="bar"><div class="fill" style="width:${progress}%"></div></div>
          <span>${s.points}</span>
        </td>
        <td class="stars">${"⭐".repeat(s.stars)}</td>
        <td class="level">${s.level}</td>
      </tr>
    `;
  });

  const html = `
  <html>
  <head>
    <style>
      body {
        font-family: 'Segoe UI', Arial, sans-serif;
        background: linear-gradient(180deg, #f3f7ff, #ffffff);
        margin: 0;
        padding: 30px;
      }

      .container {
        max-width: 900px;
        margin: auto;
        background: white;
        padding: 30px;
        border-radius: 15px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        animation: fadeIn 0.6s ease;
      }

      @keyframes fadeIn {
        from {opacity: 0; transform: translateY(10px);}
        to {opacity: 1; transform: translateY(0);}
      }

      h1 {
        text-align: center;
        margin-bottom: 10px;
        color: #007bff;
      }

      .summary {
        text-align: center;
        margin-bottom: 25px;
        color: #444;
      }

      .summary span {
        display: inline-block;
        margin: 0 15px;
        font-size: 16px;
      }

      .top3 {
        display: flex;
        justify-content: center;
        margin: 20px 0;
      }

      .top-card {
        background: #f8f9fa;
        border-radius: 10px;
        padding: 15px;
        width: 28%;
        text-align: center;
        margin: 0 10px;
        box-shadow: 0 3px 10px rgba(0,0,0,0.1);
        transition: 0.3s;
      }

      .top-card:hover {
        transform: translateY(-5px);
        background: #fff;
      }

      .top-card h3 {
        color: #007bff;
        margin: 5px 0;
      }

      .top-card p {
        color: #333;
        margin: 0;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 10px;
      }

      th {
        background: #007bff;
        color: white;
        padding: 10px;
        text-align: left;
        font-weight: 500;
        letter-spacing: 0.5px;
      }

      td {
        background: #f9fafb;
        padding: 10px;
        border-bottom: 1px solid #eee;
        vertical-align: middle;
      }

      tr:nth-child(even) td {
        background: #f1f3f5;
      }

      .rank {
        font-weight: bold;
        text-align: center;
      }

      .bar {
        width: 100%;
        height: 8px;
        background: #e9ecef;
        border-radius: 4px;
        overflow: hidden;
        margin-bottom: 4px;
      }

      .fill {
        height: 8px;
        background: linear-gradient(90deg, #007bff, #00c6ff);
      }

      .points span {
        font-weight: bold;
        font-size: 13px;
        color: #333;
      }

      .stars {
        text-align: center;
      }

      .level {
        text-align: center;
        font-weight: bold;
      }
    </style>
  </head>
  <body>
    <div class="container">
      <h2 style="text-align:center; color:#1565c0;">🏫 Ranking do Grupo: ${groupName}</h2>
        <p style="text-align:center; color:#555;">
          <b>${escola}</b><br>
          Turma: <b>${turma}</b>
        </p>

      <div class="summary">
        <span><b>Total de alunos:</b> ${total}</span>
        <span><b>Média de pontos:</b> ${avgPoints.toFixed(1)}</span>
        <span><b>Melhor pontuação:</b> ${students[0]?.points || 0}</span>
      </div>

      <div class="top3">
        ${top3.map((s, i) => `
          <div class="top-card">
            <h3>${i === 0 ? "🥇 1º Lugar" : i === 1 ? "🥈 2º Lugar" : "🥉 3º Lugar"}</h3>
            <p><b>${s.name}</b></p>
            <p>Pontos: ${s.points}</p>
            <p>Nível: ${s.level}</p>
            <p>${"⭐".repeat(s.stars)}</p>
          </div>
        `).join('')}
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Nome</th>
            <th>Pontos</th>
            <th>Estrelas</th>
            <th>Nível</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    </div>
  </body>
  </html>
  `;

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/*********************PÀGINA DE ERRO CASO FALTE O GRUPO */
function htmlError(text) {
  const html =
    `
    <div style="font-family: Arial; text-align:center; margin-top:60px;">
      <h2 style="color:#dc3545;">⚠️ Erro</h2>
      <p>${text}</p>
    </div>
    `;
  return HtmlService.createHtmlOutput(html)
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/******************************************** */
function invalidateToken(studentId) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === studentId) {
      sheet.getRange(i + 1, 9).setValue(""); // limpa lastSentToken
      return;
    }
  }
}

/*********************************** */
function renderTeacherDashboard() {
  //const ss = SpreadsheetApp.getActiveSpreadsheet();
  const studentsSheet = ss.getSheetByName(SHEET_STUDENTS);
  const responsesSheet = ss.getSheetByName(SHEET_RESPONSES);
  const turma = getSetupValue("TURMA");
  const escola = getSetupValue("ESCOLA");
  
  const students = studentsSheet.getDataRange().getValues();
  const responses = responsesSheet.getDataRange().getValues();
  const dailyresponses = responses.filter(r => (r[9] || "").toUpperCase() === "DAILY");

  const totalStudents = students.length - 1;
  const totalResponses = dailyresponses.length - 1;

  let correctCount = 0;
  let openCount = 0;

  for (let i = 1; i < dailyresponses.length; i++) {
    if (dailyresponses[i][5] === true) correctCount++;
    if (dailyresponses[i][3] === "OPEN") openCount++;
  }

  const correctPct = totalResponses > 0
    ? ((correctCount / totalResponses) * 100).toFixed(1)
    : 0;

  // Contagem de níveis
  const levelCounts = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0};
  for (let i = 1; i < students.length; i++) {
    const lvl = students[i][11] || 1;
    levelCounts[lvl]++;
  }

  // Contagem de respostas por data
  const dateCounts = {};
  for (let i = 1; i < dailyresponses.length; i++) {
    const ts = dailyresponses[i][0];
    if (ts) {
      const d = new Date(ts);
      const key = d.toISOString().split('T')[0];
      dateCounts[key] = (dateCounts[key] || 0) + 1;
    }
  }

  // Pontuação média por grupo
  const groupScores = {};
  for (let i = 1; i < students.length; i++) {
    const group = students[i][4] || "Sem Grupo";
    const points = students[i][9] || 0;
    if (!groupScores[group]) groupScores[group] = [];
    groupScores[group].push(points);
  }

  const groupAverages = Object.entries(groupScores).map(([g, arr]) => [g, arr.reduce((a, b) => a + b, 0) / arr.length]);

  // Alunos inativos
  const inactive = [];
  const today = new Date();
  for (let i = 1; i < students.length; i++) {
    const lastResp = students[i][7];
    if (!lastResp || (today - new Date(lastResp)) / (1000 * 60 * 60 * 24) > 7) {
      inactive.push(students[i][1]);
    }
  }

  const html = `
  <html>
  <head>
    <script src="https://www.gstatic.com/charts/loader.js"></script>
    <script>
      google.charts.load('current', {'packages':['corechart','bar']});
      google.charts.setOnLoadCallback(drawCharts);

      function drawCharts() {
        // Gráfico 1: Distribuição de níveis
        var data1 = google.visualization.arrayToDataTable([
          ['Nível', 'Alunos'],
          ['1', ${levelCounts[1]}],
          ['2', ${levelCounts[2]}],
          ['3', ${levelCounts[3]}],
          ['4', ${levelCounts[4]}],
          ['5', ${levelCounts[5]}]
        ]);
        var chart1 = new google.visualization.PieChart(document.getElementById('levelsChart'));
        chart1.draw(data1, {
          title: 'Distribuição de Níveis',
          pieHole: 0.4,
          colors: ['#8ecae6','#219ebc','#023047','#ffb703','#fb8500']
        });

        // Gráfico 2: Atividade Diária
        var data2 = google.visualization.arrayToDataTable([
          ['Data', 'Respostas'],
          ${Object.entries(dateCounts).map(d => `['${d[0]}', ${d[1]}]`).join(',')}
        ]);
        var chart2 = new google.visualization.ColumnChart(document.getElementById('activityChart'));
        chart2.draw(data2, {
          title: 'Atividade Diária de Respostas',
          legend: {position: 'none'},
          colors: ['#1a73e8']
        });

        // Gráfico 3: Média de Pontos por Grupo
        var data3 = google.visualization.arrayToDataTable([
          ['Grupo', 'Pontuação Média'],
          ${groupAverages.map(g => `['${g[0]}', ${g[1].toFixed(1)}]`).join(',')}
        ]);
        var chart3 = new google.visualization.BarChart(document.getElementById('groupChart'));
        chart3.draw(data3, {
          title: 'Pontuação Média por Grupo',
          legend: {position: 'none'},
          colors: ['#00c6ff']
        });
      }
    </script>

    <style>
      body {
        font-family: 'Segoe UI', Arial, sans-serif;
        background: linear-gradient(180deg, #e8f0fe, #f8f9fa);
        margin: 0;
        padding: 30px;
      }

      .container {
        max-width: 1100px;
        margin: auto;
        background: white;
        padding: 30px;
        border-radius: 15px;
        box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        animation: fadeIn 0.5s ease;
      }

      @keyframes fadeIn {
        from {opacity: 0; transform: translateY(10px);}
        to {opacity: 1; transform: translateY(0);}
      }

      h1 {
        text-align: center;
        color: #1a73e8;
      }

      .stats {
        display: flex;
        justify-content: space-between;
        margin-bottom: 30px;
        flex-wrap: wrap;
      }

      .card {
        background: #1a73e8;
        color: white;
        width: 23%;
        min-width: 200px;
        padding: 20px;
        border-radius: 10px;
        text-align: center;
        box-shadow: 0 3px 8px rgba(0,0,0,0.15);
        margin-bottom: 15px;
      }

      .card h2 {
        margin: 0;
        font-size: 24px;
      }

      .card p {
        margin: 8px 0 0;
        font-size: 14px;
      }

      .chart {
        width: 100%;
        height: 350px;
        margin-top: 30px;
      }

      .inactive {
        margin-top: 30px;
        padding: 15px;
        background: #fff3cd;
        border: 1px solid #ffeeba;
        border-radius: 8px;
        color: #856404;
      }

      .inactive h3 {
        margin-top: 0;
        color: #856404;
      }

      footer {
        text-align: center;
        color: #777;
        margin-top: 40px;
        font-size: 13px;
      }
    </style>
  </head>
  <body>
    <div class="container">
      <h2 style="text-align:center; color:#1565c0;">📊  Painel do Professor</h2>
      <p style="text-align:center; color:#555;">
          <b>${escola}</b><br>
          Turma: <b>${turma}</b>
      </p>

      <div class="stats">
        <div class="card"><h2>${totalStudents}</h2><p>Alunos</p></div>
        <div class="card"><h2>${totalResponses}</h2><p>Respostas</p></div>
        <div class="card"><h2>${correctPct}%</h2><p>Taxa de Acerto</p></div>
        <div class="card"><h2>${openCount}</h2><p>Questões Abertas</p></div>
      </div>

      <div id="levelsChart" class="chart"></div>
      <div id="activityChart" class="chart"></div>
      <div id="groupChart" class="chart"></div>

      <div class="inactive">
        <h3>⚠️ Alunos Inativos (7+ dias sem responder)</h3>
        ${inactive.length ? inactive.join(", ") : "<i>Todos os alunos estão ativos.</i>"}
      </div>

      <footer>© ${new Date().getFullYear()} Sistema de Questões Diárias — Professor Dashboard</footer>
    </div>
  </body>
  </html>
  `;

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/***************************************
 *  Painel de Gestão de Questões       *
 **************************************/
function renderQuestionManager() {
  const turma = getSetupValue("TURMA");
  const escola = getSetupValue("ESCOLA");
  const html = `
  <html>
  <head>
    <title>Questões</title>
    <style>
      body {
        font-family: 'Segoe UI', Arial;
        background: linear-gradient(180deg,#f3f7ff,#ffffff);
        padding: 20px;
      }
      .container {
        max-width: 1100px;
        margin: auto;
        background: #fff;
        padding: 25px;
        border-radius: 12px;
        box-shadow: 0 4px 10px rgba(0,0,0,0.1);
      }
      h1 { text-align: center; color: #1a73e8; }
      button {
        background: #1a73e8;
        color: white;
        border: none;
        border-radius: 6px;
        padding: 8px 14px;
        cursor: pointer;
        transition: background 0.3s;
      }
      button:hover { background: #1558b0; }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 15px;
      }
      th, td {
        border-bottom: 1px solid #e0e0e0;
        padding: 8px;
        vertical-align: middle;
      }
      th {
        background: #f8f9fa;
        color: #333;
      }
      tr:hover td {
        background: #f1f3f5;
      }
      .actions {
        display: flex;
        gap: 6px;
      }
      .btn-edit {
        background: #28a745;
      }
      .btn-edit:hover {
        background: #218838;
      }
      .btn-delete {
        background: #dc3545;
      }
      .btn-delete:hover {
        background: #c82333;
      }
      input, select, textarea {
        width: 100%;
        padding: 6px;
        margin-bottom: 8px;
        border: 1px solid #ccc;
        border-radius: 5px;
      }
      #editor {
        display: none;
        background: #f8f9fa;
        padding: 15px;
        border-radius: 10px;
        margin-bottom: 20px;
        border: 1px solid #e0e0e0;
      }
      label {
        font-weight: bold;
      }
    </style>
  </head>
  <body>
    <div class="container">
      <h2 style="text-align:center; color:#1565c0;">📚 Questões</h2>
        <p style="text-align:center; color:#555;">
          <b>${escola}</b><br>
          Turma: <b>${turma}</b>
        </p>
      
      <button onclick="newQuestion()">➕ Nova Questão</button>

      <div id="editor">
        <h3 id="editorTitle">Nova Questão</h3>
        <input id="questionId" type="hidden">

        <label>Texto da Questão:</label>
        <textarea id="questionText"></textarea>

        <label>Média (Áudio, Vídeo, Imagem - link direto):</label>
        <input id="questionMedia" placeholder="https://drive.google.com/... ou https://youtube.com/...">

        <label>Opção A:</label>
        <input id="optionA">
        <label>Opção B:</label>
        <input id="optionB">
        <label>Opção C:</label>
        <input id="optionC">
        <label>Opção D:</label>
        <input id="optionD">

        <label>Opção Correta:</label>
        <select id="correctOption">
          <option value="">--</option>
          <option value="A">A</option>
          <option value="B">B</option>
          <option value="C">C</option>
          <option value="D">D</option>
        </select>

        <label>Tipo:</label>
        <select id="questionType">
          <option value="MCQ">Múltipla Escolha</option>
          <option value="OPEN">Aberta</option>
        </select>

        <label>Ativa:</label>
        <select id="active">
          <option value="YES">Sim</option>
          <option value="NO">Não</option>
        </select>

        <button onclick="saveQuestion()">💾 Guardar</button>
        <button onclick="cancelEdit()">Cancelar</button>
      </div>

      <table id="questionsTable">
        <thead>
          <tr>
            <th>ID</th>
            <th>Pergunta</th>
            <th>Média</th>
            <th>Tipo</th>
            <th>Ativa</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody id="tableBody"></tbody>
      </table>
    </div>

    <script>
      google.script.run.withSuccessHandler(renderQuestions).getAllQuestions();

      function renderQuestions(data) {
        const tbody = document.getElementById('tableBody');
        tbody.innerHTML = data.map(q => \`
          <tr>
            <td>\${q.id}</td>
            <td>\${q.text}</td>
            <td>\${q.media ? '<a href="' + q.media + '" target="_blank">🔗 Ver Média</a>' : '-'}</td>
            <td>\${q.type}</td>
            <td>\${q.active}</td>
            <td class="actions">
              <button class="btn-edit" onclick="editQuestion('\${q.id}')">✏️ Editar</button>
              <button class="btn-delete" onclick="deleteQuestion('\${q.id}')">🗑️ Eliminar</button>
            </td>
          </tr>\`).join('');
      }

      function newQuestion() {
        document.getElementById('editor').style.display = 'block';
        document.getElementById('editorTitle').innerText = 'Nova Questão';
        document.querySelectorAll('#editor input, #editor textarea').forEach(el => el.value = '');
        document.getElementById('questionType').value = 'MCQ';
        document.getElementById('active').value = 'YES';
      }

      function editQuestion(id) {
        google.script.run.withSuccessHandler(fillEditor).getQuestionByIdForEdit(id);
      }

      function fillEditor(q) {
        document.getElementById('editor').style.display = 'block';
        document.getElementById('editorTitle').innerText = 'Editar Questão';
        document.getElementById('questionId').value = q.id;
        document.getElementById('questionText').value = q.text;
        document.getElementById('questionMedia').value = q.media || '';
        document.getElementById('optionA').value = q.A;
        document.getElementById('optionB').value = q.B;
        document.getElementById('optionC').value = q.C;
        document.getElementById('optionD').value = q.D;
        document.getElementById('correctOption').value = q.correct;
        document.getElementById('questionType').value = q.type;
        document.getElementById('active').value = q.active;
      }

      function saveQuestion() {
        const q = {
          id: document.getElementById('questionId').value,
          text: document.getElementById('questionText').value,
          media: document.getElementById('questionMedia').value,
          A: document.getElementById('optionA').value,
          B: document.getElementById('optionB').value,
          C: document.getElementById('optionC').value,
          D: document.getElementById('optionD').value,
          correct: document.getElementById('correctOption').value,
          type: document.getElementById('questionType').value,
          active: document.getElementById('active').value
        };
        google.script.run.withSuccessHandler(refresh).saveQuestionData(q);
      }

      function deleteQuestion(id) {
        if (confirm('Eliminar esta questão?')) {
          google.script.run.withSuccessHandler(refresh).deleteQuestionData(id);
        }
      }

      function cancelEdit() {
        document.getElementById('editor').style.display = 'none';
      }

      function refresh() {
        document.getElementById('editor').style.display = 'none';
        google.script.run.withSuccessHandler(renderQuestions).getAllQuestions();
      }
    </script>
  </body>
  </html>
  `;
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// === Backend Functions ===
/******************************************** */
function getAllQuestions() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_QUESTIONS);
  const data = sheet.getDataRange().getValues();
  data.shift(); // remove o cabeçalho

  return data.map(r => ({
    id: r[0],
    text: r[1],
    media: r[2] || "",     // <-- campo questionMedia
    A: r[3],
    B: r[4],
    C: r[5],
    D: r[6],
    correct: r[7],
    type: r[8],
    active: r[9]
  }));
}

/******************************************** */
function getQuestionByIdForEdit(id) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_QUESTIONS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      return {
        id: data[i][0],
        text: data[i][1],
        media: data[i][2] || "",
        A: data[i][3],
        B: data[i][4],
        C: data[i][5],
        D: data[i][6],
        correct: data[i][7],
        type: data[i][8],
        active: data[i][9]
      };
    }
  }
  return null;
}

/******************************************** */
function saveQuestionData(q) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_QUESTIONS);
  const data = sheet.getDataRange().getValues();

  // Atualizar questão existente
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(q.id)) {
      sheet.getRange(i + 1, 2, 1, 9).setValues([
        [q.text, q.media, q.A, q.B, q.C, q.D, q.correct, q.type, q.active]
      ]);
      return true;
    }
  }

  // Criar nova questão
  const newId = new Date().getTime().toString();
  sheet.appendRow([newId, q.text, q.media, q.A, q.B, q.C, q.D, q.correct, q.type, q.active]);
  return true;
}

/******************************************** */
function deleteQuestionData(id) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_QUESTIONS);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] == id) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

/******************************************** */
function renderStudentManager() {
  const turma = getSetupValue("TURMA");
  const escola = getSetupValue("ESCOLA");
  const html = `
  <html>
  <head>
    <title>Gestão</title>
    <style>
      body {
        font-family: 'Segoe UI', Arial, sans-serif;
        background: linear-gradient(180deg, #f3f7ff, #ffffff);
        padding: 20px;
      }
      .container {
        max-width: 1100px;
        margin: auto;
        background: #fff;
        padding: 25px;
        border-radius: 12px;
        box-shadow: 0 4px 10px rgba(0,0,0,0.1);
      }
      h1 { text-align: center; color: #1a73e8; }
      button {
        background: #1a73e8;
        color: white;
        border: none;
        border-radius: 6px;
        padding: 8px 14px;
        cursor: pointer;
        transition: background 0.3s;
      }
      button:hover { background: #1558b0; }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 15px;
      }
      th, td {
        border-bottom: 1px solid #e0e0e0;
        padding: 8px;
        vertical-align: middle;
      }
      th {
        background: #f8f9fa;
        color: #333;
      }
      tr:hover td {
        background: #f1f3f5;
      }
      .actions {
        display: flex;
        gap: 8px;
      }
      .btn-edit {
        background: #28a745;
      }
      .btn-edit:hover { background: #218838; }
      .btn-delete {
        background: #dc3545;
      }
      .btn-delete:hover { background: #c82333; }
      input, select, textarea {
        width: 100%;
        padding: 6px;
        margin-bottom: 8px;
        border: 1px solid #ccc;
        border-radius: 5px;
      }
      #editor {
        display: none;
        background: #f8f9fa;
        padding: 15px;
        border-radius: 10px;
        margin-bottom: 20px;
        border: 1px solid #e0e0e0;
      }
      label {
        font-weight: bold;
        margin-top: 8px;
        display: inline-block;
      }
    </style>
  </head>
  <body>
    <div class="container">
       <h2 style="text-align:center; color:#1565c0;">👩‍🎓 Alunos</h2>
        <p style="text-align:center; color:#555;">
          <b>${escola}</b><br>
          Turma: <b>${turma}</b>
        </p>
      <button onclick="newStudent()">➕ Novo Aluno</button>

      <div id="editor">
        <h3 id="editorTitle">Novo Aluno</h3>
        <input id="studentId" type="hidden">

        <label>Nome:</label>
        <input id="name">

        <label>Email:</label>
        <input id="email" type="email">

        <label>Enviar Questões Diariamente?</label>
        <select id="sendDaily">
          <option value="YES">Sim</option>
          <option value="NO">Não</option>
        </select>

        <label>Grupo/Turma:</label>
        <input id="group">

        <label>Notas:</label>
        <textarea id="notes"></textarea>

        <button onclick="saveStudent()">💾 Guardar</button>
        <button onclick="cancelEdit()">Cancelar</button>
      </div>

      <table id="studentsTable">
        <thead>
          <tr>
            <th>ID</th>
            <th>Nome</th>
            <th>Email</th>
            <th>Enviar?</th>
            <th>Grupo</th>
            <th>Último Envio</th>
            <th>Última Resposta</th>
            <th>Nível</th>
            <th>Pontos</th>
            <th>Estrelas</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody id="tableBody"></tbody>
      </table>
    </div>

    <script>
      google.script.run.withSuccessHandler(renderStudents).getAllStudents();

      function renderStudents(data) {
        console.log("Recebidos:", data); // opcional
        const tbody = document.getElementById('tableBody');
        tbody.innerHTML = data.map(s => \`
          <tr>
            <td>\${s.id}</td>
            <td>\${s.name}</td>
            <td>\${s.email}</td>
            <td>\${s.sendDaily}</td>
            <td>\${s.group || '-'}</td>
            <td>\${s.lastSent || '-'}</td>
            <td>\${s.lastResponse || '-'}</td>
            <td>\${s.level || 1}</td>
            <td>\${s.points || 0}</td>
            <td>\${'⭐'.repeat(Number(s.stars || 0))}</td>
            <td class="actions">
              <button class="btn-edit" onclick="editStudent('\${s.id}')">✏️ Editar</button>
              <button class="btn-delete" onclick="deleteStudent('\${s.id}')">🗑️ Eliminar</button>
            </td>
          </tr>\`).join('');
      }

      function newStudent() {
        document.getElementById('editor').style.display = 'block';
        document.getElementById('editorTitle').innerText = 'Novo Aluno';
        document.querySelectorAll('#editor input, #editor textarea').forEach(el => el.value = '');
        document.getElementById('sendDaily').value = 'YES';
      }

      function editStudent(id) {
        google.script.run.withSuccessHandler(fillEditor).getStudentByIdForEdit(id);
      }

      function fillEditor(s) {
        document.getElementById('editor').style.display = 'block';
        document.getElementById('editorTitle').innerText = 'Editar Aluno';
        document.getElementById('studentId').value = s.id;
        document.getElementById('name').value = s.name;
        document.getElementById('email').value = s.email;
        document.getElementById('sendDaily').value = s.sendDaily;
        document.getElementById('group').value = s.group;
        document.getElementById('notes').value = s.notes;
      }

      function saveStudent() {
        const s = {
          id: document.getElementById('studentId').value,
          name: document.getElementById('name').value,
          email: document.getElementById('email').value,
          sendDaily: document.getElementById('sendDaily').value,
          group: document.getElementById('group').value,
          notes: document.getElementById('notes').value
        };
        google.script.run.withSuccessHandler(refresh).saveStudentData(s);
      }

      function deleteStudent(id) {
        if (confirm('Eliminar este aluno?')) {
          google.script.run.withSuccessHandler(refresh).deleteStudentData(id);
        }
      }

      function cancelEdit() {
        document.getElementById('editor').style.display = 'none';
      }

      function refresh() {
        document.getElementById('editor').style.display = 'none';
        google.script.run.withSuccessHandler(renderStudents).getAllStudents();
      }
    </script>
  </body>
  </html>
  `;
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/************************************************ */
function getAllStudents() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  if (!sheet) return [];

  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];

  data.shift(); // remove cabeçalho

  return data.map(r => ({
    id: r[0],
    name: r[1],
    email: r[2],
    sendDaily: r[3],
    group: r[4],
    notes: r[5],
    // 🟢 Converte datas em texto (ou mostra vazio)
    lastSent: r[6] instanceof Date ? Utilities.formatDate(r[6], Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm") : (r[6] || ""),
    lastResponse: r[7] instanceof Date ? Utilities.formatDate(r[7], Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm") : (r[7] || ""),
    token: r[8],
    points: Number(r[9]) || 0,
    stars: Number(r[10]) || 0,
    level: Number(r[11]) || 1
  }));
}

/***************************************************** */
function getStudentByIdForEdit(id) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      return {
        id: data[i][0],
        name: data[i][1],
        email: data[i][2],
        sendDaily: data[i][3],
        group: data[i][4],
        notes: data[i][5]
      };
    }
  }
  return null;
}

/****************************************** */
function saveStudentData(s) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const data = sheet.getDataRange().getValues();

  // Editar se existir
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(s.id)) {
      sheet.getRange(i + 1, 2, 1, 5).setValues([
        [s.name, s.email, s.sendDaily, s.group, s.notes]
      ]);
      return true;
    }
  }

  // Nova entrada
  const newId = new Date().getTime().toString();
  sheet.appendRow([newId, s.name, s.email, s.sendDaily, s.group, s.notes, "", "", "", 0, 0, 1]);
  return true;
}

/*********************************************** */
function deleteStudentData(id) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_STUDENTS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

/************ RELATÓRIO AGREGADO (versão com coluna Correct) ************/
function renderReportDashboard() {
  try {
    //const ss = SpreadsheetApp.getActive();
    const responsesSheet = ss.getSheetByName("Responses");
    const studentsSheet = ss.getSheetByName("Students");

    if (!responsesSheet || !studentsSheet) {
      return htmlError("As folhas 'Responses' e/ou 'Students' não foram encontradas.");
    }

    const turma = getSetupValue("TURMA");
    const escola = getSetupValue("ESCOLA");
    const responses = responsesSheet.getDataRange().getValues();
    const dailyResponses = responses.filter(r => (r[9] || "").toUpperCase() === "DAILY");
    const students = studentsSheet.getDataRange().getValues();
    
    if (dailyResponses.length <= 1) {
      return htmlInfo("Ainda não há respostas registadas.");
    }
     
    // Cabeçalhos
    const rHeader =responses.shift();
    const sHeader = students.shift(); 

    const colMapR = {
      studentId: rHeader.indexOf("studentId"),
      questionType: rHeader.indexOf("questionType"),
      correct: rHeader.indexOf("correct")
    };
    const colMapS = {
      studentId: sHeader.indexOf("studentId"),
      name: sHeader.indexOf("name")
    };
  
      Logger.log(colMapR);
      
    // 🔹 Agregar contagens
    const stats = {};

    dailyResponses.forEach(r => {
      const sId = r[colMapR.studentId];
      const qType = (r[colMapR.questionType] || "").toString().trim().toUpperCase();
      const isCorrect = String(r[colMapR.correct]).toUpperCase() === "TRUE";

      if (!sId) return;

      if (!stats[sId]) {
        stats[sId] = { total: 0, MCQ: 0, OPEN: 0, TRUE: 0 };
      }

      stats[sId].total++;

      if (qType.includes("MCQ")) stats[sId].MCQ++;
      else if (qType.includes("OPEN")) stats[sId].OPEN++;

      if (isCorrect) stats[sId].TRUE++;
    });

    // 🔹 Montar tabela HTML
    let tableRows = "";
    students.forEach(s => {
      const sid = s[colMapS.studentId];
      const name = s[colMapS.name];
      const st = stats[sid] || { total: 0, MCQ: 0, OPEN: 0, TRUE: 0 };



      tableRows += `
        <tr>
          <td>${sid}</td>
          <td>${name}</td>
          <td>${st.total}</td>
          <td>${st.OPEN}</td>
          <td>${st.MCQ}</td>
          <td>${st.TRUE}</td>
        </tr>
      `;

    });

    const html = `
    <style>
            table {
        border-collapse: collapse;
        width: 100%;
      }
      th, td {
        border: 1px solid #ddd;
        padding: 8px;
      }
      th {
        background-color: #007bff;
        color: white;
      }
      tr:nth-child(even){background-color: #f2f2f2;}
      </style>
      
      <div style="font-family:Arial; max-width:1000px; margin:auto;">
        <h2 style="text-align:center; color:#1565c0;">📊 Relatório de Respostas dos Alunos</h2>
        <p style="text-align:center; color:#555;">
          <b>${escola}</b><br>
          Turma: <b>${turma}</b>
        </p>

        <table border="1" cellpadding="6" cellspacing="0" 
               style="width:100%; border-collapse:collapse; text-align:center;">
          <tr style="background:#f1f3f5;">
            <th>Student ID</th>
            <th>Nome</th>
            <th>Total Respondidas</th>
            <th>Total OPEN</th>
            <th>Total MCQ</th>
            <th>Total TRUE (Corretas)</th>
          </tr>
          ${tableRows}
        </table>

        ${renderBackToTeacherDashboardButton()}
      </div>
    `;

    return HtmlService.createHtmlOutput(html)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

  } catch (err) {
    return htmlError("Erro ao gerar relatório: " + err);
  }
}

/************ BOTÃO DE VOLTAR AO PAINEL DO PROFESSOR ************/
function renderBackToTeacherDashboardButton() {
  return `
    <div style="text-align:center; margin-top:30px;">
      <a href="${ScriptApp.getService().getUrl()}" style="
        display:inline-block;
        background-color:#28a745;
        color:white;
        padding:10px 20px;
        border-radius:6px;
        text-decoration:none;
        font-family:Arial;
        font-size:14px;">
        ⬅️ Voltar ao Painel do Professor
      </a>
    </div>
  `;
}


/************ TRIGGERS AUTOMÁTICOS PARA ENVIO DE QUESTÕES ************/
/**
 * Cria um trigger para enviar questões diárias automaticamente
 * a uma hora específica todos os dias.
 * @param {number} hour - hora (0-23) em que o envio deve ocorrer
 */
function createDailyTrigger(hour) {
  // Verifica e apaga triggers duplicados antes de criar novo
  deleteAllTriggers();

  // Cria trigger diário
  ScriptApp.newTrigger("sendDailyQuestions")
    .timeBased()
    .everyDays(1)
    .atHour(hour) // 0 = meia-noite, 8 = 08:00, etc.
    .create();

  Logger.log(`✅ Trigger criado para enviar as questões diariamente às ${hour}:00.`);
}

/**
 * Apaga todos os triggers existentes relacionados com este projeto
 */
function deleteAllTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(trigger => {
    ScriptApp.deleteTrigger(trigger);
  });
  Logger.log("🗑️ Todos os triggers existentes foram removidos.");
}

/**
 * Lista todos os triggers atuais (para verificar o agendamento)
 */
function listTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  if (triggers.length === 0) {
    Logger.log("⚠️ Nenhum trigger ativo.");
    return;
  }
  triggers.forEach(t => {
    Logger.log(`⏰ Trigger ativo: ${t.getHandlerFunction()}`);
  });
}


/************ AGENDAMENTO AUTOMÁTICO ************/
function renderSchedulePanel() {
  const triggers = ScriptApp.getProjectTriggers();
  const currentTrigger = triggers.find(t => t.getHandlerFunction() === "sendDailyQuestions");

  const currentTime = currentTrigger ? getTriggerTimeDescription(currentTrigger) : "⏰ Nenhum agendamento ativo";

  const html = `
    <div style="font-family:Arial; max-width:600px; margin:auto;">
      <h2 style="text-align:center;">🕒 Agendar Envio Automático</h2>

      <p>Define a hora em que as questões diárias serão enviadas automaticamente.</p>

      <form onsubmit="google.script.run.withSuccessHandler(showSuccess).setDailyTrigger(this.hour.value); return false;">
        <label for="hour"><b>Hora do envio:</b></label><br>
        <input type="number" name="hour" id="hour" min="0" max="23" required style="width:80px; padding:6px; margin-top:5px;">
        <span> (0–23, por exemplo: 8 = 08:00 da manhã)</span><br><br>
        <button type="submit" style="
          background-color:#007bff;
          color:white;
          border:none;
          padding:8px 16px;
          border-radius:6px;
          cursor:pointer;
        ">💾 Guardar Agendamento</button>
      </form>

      <p style="margin-top:20px;">Agendamento atual: <b>${currentTime}</b></p>

      <button onclick="google.script.run.withSuccessHandler(showRemoved).removeDailyTrigger();" style="
        background-color:#dc3545;
        color:white;
        border:none;
        padding:8px 16px;
        border-radius:6px;
        cursor:pointer;
        margin-top:10px;
      ">🗑️ Remover Agendamento</button>

      ${renderBackToTeacherDashboardButton()}

      <script>
        function showSuccess() {
          alert('✅ Trigger criado com sucesso!');
          location.reload();
        }
        function showRemoved() {
          alert('🗑️ Agendamento removido!');
          location.reload();
        }
      </script>
    </div>
  `;
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Retorna uma descrição legível do trigger atual (hora de execução)
 */
function getTriggerTimeDescription(trigger) {
  try {
    const triggerInfo = trigger.getTriggerSourceId ? trigger.getTriggerSourceId() : "";
    return "Diariamente (hora definida no Apps Script)";
  } catch (e) {
    return "⏰ Agendamento ativo (hora não disponível para leitura)";
  }
}

/************ CRIAR E REMOVER TRIGGERS ************/
function setDailyTrigger(hour) {
  deleteAllTriggers();

  ScriptApp.newTrigger("sendDailyQuestions")
    .timeBased()
    .everyDays(1)
    .atHour(Number(hour))
    .create();

  Logger.log(`✅ Trigger criado para ${hour}:00`);
}

function removeDailyTrigger() {
  deleteAllTriggers();
  Logger.log("🗑️ Trigger removido pelo utilizador");
}

/************ CABEÇALHO DO TESTE ************/
function renderTestHeader(disciplina, escola, turma, showDate = true) {
  const today = new Date();
  const dateStr = showDate
    ? today.toLocaleDateString("pt-PT", { year: "numeric", month: "long", day: "numeric" })
    : "";

  return `
    <div style="text-align:center; border-bottom:2px solid #333; margin-bottom:20px; padding-bottom:10px;">
      <img src="https://zarco.pt/site/wp-content/uploads/2024/01/cropped-ZarcoLOGO_APP_1024_72-1-100x100-1.png" 
           width="60" style="float:left; margin-top:-5px;">
      <h1 style="margin:0;">${disciplina}</h1>
      <h3 style="margin:0; color:#555;">${escola}</h3>
      <h3 style="margin:0; color:#555;">Turma: ${turma}</h3>
      <p style="font-size:14px; color:#666; margin-top:5px;">${dateStr}</p>
    </div>
  `;
}

/************ GERAR TESTE AUTOMÁTICO (ONLINE + CABEÇALHO + ID ALUNO) ************/

function generateRandomTest(numQuestions, studentId = "") {
  const sheet = SpreadsheetApp.getActive().getSheetByName("Questions");
  const rows = sheet.getDataRange().getValues();
  rows.shift(); // remove cabeçalhos

  // ⚙️ Lê parâmetros do Setup
  const disciplina = getSetupValue("DISCIPLINA");
  const turma = getSetupValue("TURMA");
  const escola = getSetupValue("ESCOLA");

  const setupTotal = parseInt(getSetupValue("TESTE_QUESTOES"), 10) || 5;
  const setupOpen = parseInt(getSetupValue("TESTE_OPEN"), 10) || 0;

  // Se não for passado, usa o total do Setup
  const totalQuestions = (!numQuestions || isNaN(numQuestions) || numQuestions <= 0)
    ? setupTotal
    : parseInt(numQuestions, 10);

  // ⚙️ Selecionar apenas questões ativas
  const activeQuestions = rows.filter(r => (r[9] || "").toString().toUpperCase() === "YES");
  if (activeQuestions.length === 0) {
    return HtmlService.createHtmlOutput(`<p style='color:red;'>⚠️ Não existem questões ativas.</p>`);
  }

  // 🧠 Separar por tipo
  const openQuestions = activeQuestions.filter(r => (r[8] || "").toUpperCase() === "OPEN");
  const mcqQuestions = activeQuestions.filter(r => (r[8] || "").toUpperCase() === "MCQ");

  // Determinar quantas de cada tipo incluir
  const numOpen = Math.min(setupOpen, openQuestions.length, totalQuestions);
  const numMCQ = Math.min(totalQuestions - numOpen, mcqQuestions.length);

  // Embaralhar e escolher aleatoriamente
  const shuffledOpen = openQuestions.sort(() => Math.random() - 0.5).slice(0, numOpen);
  const shuffledMCQ = mcqQuestions.sort(() => Math.random() - 0.5).slice(0, numMCQ);

  // Juntar as duas listas e embaralhar novamente
  const selected = [...shuffledOpen, ...shuffledMCQ].sort(() => Math.random() - 0.5);

  // Gera HTML
  let html = `
  <div style="font-family:Arial; max-width:800px; margin:auto;">
    ${renderTestHeader(disciplina, escola, turma, true)}

    <form id="testForm">
      <div style="margin-bottom:20px;">
        <label><b>ID do Aluno:</b></label><br>
        <input type="text" id="studentId" name="studentId" value="${studentId}" 
               placeholder="Introduz o teu número de aluno" required
               style="padding:6px; width:60%; border-radius:4px; border:1px solid #ccc;">
      </div>

      <p style="color:#555;">
        Este teste contém <b>${selected.length}</b> questões:
        ${numMCQ} de escolha múltipla e ${numOpen} abertas.
      </p>

      <ol style="margin-top:30px;">
  `;

  selected.forEach((q) => {
    const questionId = q[0];
    const questionText = q[1];
    const questionMedia = q[2];
    const A = q[3];
    const B = q[4];
    const C = q[5];
    const D = q[6];
    const correct = q[7];
    const questionType = (q[8] || "").toUpperCase();

    html += `<li style="margin-bottom:25px; line-height:1.6;">`;
    html += `<div style="margin-bottom:10px;"><b>${questionText}</b></div>`;
    if (questionMedia) html += renderMediaHTML(questionMedia);

    // Guardar tipo e ID da pergunta
    html += `<input type="hidden" name="${questionId}_type" value="${questionType}">`;

    if (questionType === "MCQ") {
      html += `
        <label><input type="radio" name="${questionId}" value="A"> A) ${A}</label><br>
        <label><input type="radio" name="${questionId}" value="B"> B) ${B}</label><br>
        <label><input type="radio" name="${questionId}" value="C"> C) ${C}</label><br>
        <label><input type="radio" name="${questionId}" value="D"> D) ${D}</label><br>
      `;
    } else if (questionType === "OPEN") {
      html += `
        <textarea name="${questionId}" rows="4" cols="70" placeholder="Escreve a tua resposta aqui..."
          style="width:95%; padding:8px; border:1px solid #ccc; border-radius:5px;"></textarea>
      `;
    }

    html += `</li>`;
  });

  html += `
      </ol>

      <div style="text-align:center; margin-top:30px;">
        <button type="button" onclick="submitTest()" style="
          background-color:#28a745; color:white; border:none; padding:10px 16px; 
          border-radius:6px; cursor:pointer;">✅ Submeter Teste</button>

        <button type="button" onclick="exportPDF()" style="
          background-color:#007bff; color:white; border:none; padding:10px 16px;
          border-radius:6px; cursor:pointer; margin-left:10px;">📄 Gerar PDF</button>
      </div>
    </form>

    <div id="resultArea" style="margin-top:20px; text-align:center; color:#28a745;"></div>

    <script>
      const totalQuestions = ${selected.length};

      function submitTest() {
        const form = document.getElementById('testForm');
        const studentId = document.getElementById('studentId').value.trim();
        const status = document.getElementById('resultArea');

        if (!studentId) {
          alert('Por favor, introduz o teu número de aluno antes de submeter.');
          return;
        }

        // ✅ Verificar se todas as perguntas foram respondidas
        const allQuestions = [...form.querySelectorAll("li")];
        let unanswered = [];

        allQuestions.forEach((q, index) => {
          const radios = q.querySelectorAll('input[type="radio"]');
          const textarea = q.querySelector('textarea');
          let answered = false;

          if (radios.length > 0) {
            answered = [...radios].some(r => r.checked);
          } else if (textarea) {
            answered = textarea.value.trim() !== "";
          }

          if (!answered) unanswered.push(index + 1);
        });

        if (unanswered.length > 0) {
          alert("⚠️ Faltam respostas nas seguintes questões: " + unanswered.join(", "));
          return;
        }

        status.innerHTML = "⏳ A enviar as tuas respostas, aguarda por favor...";
        const btns = form.querySelectorAll("button");
        btns.forEach(b => b.disabled = true);

        const data = new FormData(form);
        const answers = {};
        for (const [k, v] of data.entries()) answers[k] = v;

        google.script.run
          .withSuccessHandler((summary) => {
            btns.forEach(b => b.disabled = false);
            showResults(summary);
          })
          .withFailureHandler((err) => {
            btns.forEach(b => b.disabled = false);
            status.innerHTML = "❌ Erro ao enviar: " + err.message;
          })
          .storeTestSubmission(JSON.stringify(answers));
      }

      function showResults(summary) {
        if (!summary) {
          document.getElementById('resultArea').innerHTML = 
            "<p style='color:red;'>Erro ao processar o teste.</p>";
          return;
        }

        let html = "<h3>✅ Teste submetido!</h3>";
        html += "<p><b>Aluno:</b> " + summary.studentId + "</p>";
        html += "<p><b>Questões MCQ:</b> " + summary.total + "</p>";
        html += "<p><b>Corretas:</b> " + summary.correctCount + "</p>";
        html += "<p><b>Questões Abertas:</b> " + summary.openCount + "</p>";
        html += "<h2 style='color:#007bff;'>Pontuação Final: " + summary.finalScore + "%</h2>";
        document.getElementById('resultArea').innerHTML = html;
      }

      function exportPDF() {
        const studentId = document.getElementById('studentId').value.trim();
        if (!studentId) {
          alert('Por favor, introduz o teu número de aluno antes de gerar o PDF.');
          return;
        }
        google.script.run.withSuccessHandler(showPDF).exportTestToPDF(totalQuestions, studentId);
      }

      function showPDF(url) {
        if (url) window.open(url, '_blank');
        else alert('Erro ao gerar PDF');
      }
    </script>
  </div>`;

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}



/************ RENDERIZADOR UNIVERSAL DE MEDIA ************/
function renderMediaHTML(url) {
  if (!url) return "";

  const cleanUrl = url.trim();

  // Extrair ID se for um link do Google Drive
  let driveId = null;
  const match = cleanUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match) driveId = match[1];

  // 🧠 Funções auxiliares
  const makeDirectLink = id => `https://drive.google.com/uc?export=download&id=${id}`;
  const makeEmbedLink = id => `https://drive.google.com/file/d/${id}/preview`;

  // 🎧 ÁUDIO (.mp3 ou Drive com áudio)
  if (cleanUrl.endsWith(".mp3") || (driveId && cleanUrl.includes("audio"))) {
    const src = driveId ? makeDirectLink(driveId) : cleanUrl;
    return `
      <audio controls style="width:100%; margin:10px 0;">
        <source src="${src}" type="audio/mpeg">
        O seu navegador não suporta áudio.
      </audio>
    `;
  }

  // 🎥 VÍDEO (YouTube, MP4, ou Drive)
  if (cleanUrl.includes("youtube.com") || cleanUrl.includes("youtu.be")) {
    const embed = cleanUrl
      .replace("watch?v=", "embed/")
      .replace("youtu.be/", "youtube.com/embed/");
    return `
      <iframe width="420" height="240" src="${embed}"
        frameborder="0" allowfullscreen
        style="display:block; margin:10px auto;">
      </iframe>
    `;
  }

  if (cleanUrl.endsWith(".mp4") || (driveId && cleanUrl.includes("video"))) {
    const src = driveId ? makeDirectLink(driveId) : cleanUrl;
    return `
      <video width="420" height="240" controls style="display:block; margin:10px auto;">
        <source src="${src}" type="video/mp4">
      </video>
    `;
  }

  // 🖼️ IMAGENS
  if (/\.(jpg|jpeg|png|gif)$/i.test(cleanUrl)) {
    return `
      <img src="${cleanUrl}" 
           style="max-width:400px; display:block; margin:10px auto; border-radius:6px;">
    `;
  }

  // 📄 PDF e DOCUMENTOS DO DRIVE
  if (driveId && (cleanUrl.includes(".pdf") || cleanUrl.includes("drive.google.com"))) {
    return `
      <iframe src="${makeEmbedLink(driveId)}" 
              width="100%" height="480"
              style="border:none; margin:10px 0;">
      </iframe>
      <p style="text-align:center;">
        <a href="${cleanUrl}" target="_blank" style="color:#007bff;">🔗 Abrir no Google Drive</a>
      </p>
    `;
  }

  // 🌐 LINKS GENÉRICOS
  return `
    <a href="${cleanUrl}" target="_blank" style="color:#007bff; text-decoration:none;">
      🔗 Ver conteúdo adicional
    </a>
  `;
}

/******************************************* */
function renderHomeScreen() {
  const baseUrl = ScriptApp.getService().getUrl();
  const turma = getSetupValue("TURMA");
  const escola = getSetupValue("ESCOLA");

  const html = `
  <html>
  <head>
    <title>Painel Principal</title>
    <style>
      body {
        font-family: 'Segoe UI', Arial, sans-serif;
        background: linear-gradient(180deg, #f5f7ff, #ffffff);
        margin: 0;
        padding: 0;
      }
      .container {
        max-width: 1000px;
        margin: 40px auto;
        text-align: center;
      }
      h1 { color: #1a73e8; margin-bottom: 10px; }
      h3 { color: #555; margin-bottom: 40px; }

      .card-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 20px;
        padding: 10px;
      }
      .card {
        background: white;
        border-radius: 10px;
        padding: 25px;
        box-shadow: 0 4px 8px rgba(0,0,0,0.1);
        transition: transform 0.2s, box-shadow 0.2s;
        cursor: pointer;
      }
      .card:hover {
        transform: translateY(-5px);
        box-shadow: 0 6px 15px rgba(0,0,0,0.15);
      }
      .card-icon { font-size: 40px; margin-bottom: 10px; }
      .card-title { font-size: 18px; color: #333; margin-bottom: 5px; }
      .card-desc { font-size: 14px; color: #666; }

      button {
        background: #1a73e8;
        color: white;
        border: none;
        border-radius: 8px;
        padding: 12px 20px;
        margin: 10px;
        cursor: pointer;
        font-size: 16px;
        transition: background 0.3s;
      }
      button:hover { background: #0c59c3; }

      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 30px;
      }
      th, td {
        border-bottom: 1px solid #eee;
        padding: 8px;
      }
      th {
        background: #f8f9fa;
        color: #333;
      }
      footer {
        margin-top: 40px;
        color: #999;
        font-size: 13px;
      }
      a { text-decoration: none; color: inherit; }
    </style>
  </head>
  <body>
    <div class="container">

     <h2 style="text-align:center; color:#1565c0;">🎓 Questão Diária & Testes Automáticos</h2>
        <p style="text-align:center; color:#555;">
          <b>${escola}</b><br>
          Turma: <b>${turma}</b>
        </p>

      <div class="card-grid">
        <a href="${baseUrl}?admin=questions " target="_blank">
          <div class="card">
            <div class="card-icon">❓</div>
            <div class="card-title">Questões</div>
            <div class="card-desc">Adicionar, editar ou eliminar perguntas.</div>
          </div>
        </a>

        <a href="${baseUrl}?admin=students " target="_blank">
          <div class="card">
            <div class="card-icon">👩‍🎓</div>
            <div class="card-title">Alunos</div>
            <div class="card-desc">Gerir informações e grupos dos alunos.</div>
          </div>
        </a>

        <a href="${baseUrl}?ranking=general " target="_blank">
          <div class="card">
            <div class="card-icon">🏆</div>
            <div class="card-title">Ranking Geral</div>
            <div class="card-desc">Ver classificação de todos os alunos.</div>
          </div>
        </a>

        <a href="${baseUrl}?ranking=group&group=Grupo 1 " target="_blank">
          <div class="card">
            <div class="card-icon">🏫</div>
            <div class="card-title">Ranking de grupo</div>
            <div class="card-desc">Ver classificações de grupos de alunos</div>
          </div>
        </a>

        <a href="${baseUrl}?panel=teacher " target="_blank">
          <div class="card">
            <div class="card-icon">🏫</div>
            <div class="card-title">Painel do professor</div>
            <div class="card-desc">Estatísticas de respostas, taxas de acerto, etc.  </div>
          </div>
        </a>

        <a href="${baseUrl}?panel=relatorios " target="_blank">
          <div class="card">
            <div class="card-icon">🏫</div>
            <div class="card-title">Totais de Respostas</div>
            <div class="card-desc">Totais de respostas por aluno e acertos</div>
          </div>
        </a>

        <a href="${baseUrl}?panel=1&studentId=39308 " target="_blank">
          <div class="card">
            <div class="card-icon">🏫</div>
            <div class="card-title">Painel do aluno</div>
            <div class="card-desc">Registo de respostas do aluno</div>
          </div>
        </a>

      </div>

      <div style="margin-top: 40px;">
        <button id="sendBtn" onclick="sendQuestions()">📤 Enviar Questões Diárias</button>
        <button id="testBtn" onclick="testQuestions()">🧪 Envio de Teste (Professor)</button>
        <button onclick="window.open('${ScriptApp.getService().getUrl()}?schedule=1', '_blank')"
          style="background-color:#17a2b8;">
          📅 Configurar Agendamento
        </button>
        <button onclick="window.open('${ScriptApp.getService().getUrl()}?test=1', '_blank')"
          style="background-color:#17a2b8;">
          🧮 Gerar Teste Automático
        </button>

        <button onclick="window.open('${ScriptApp.getService().getUrl()}?admin=openReview', '_blank')"
            style="background-color:#ff9800;">
            📝 Corrigir Questões Abertas
        </button>

        <button onclick="window.open('${ScriptApp.getService().getUrl()}?admin=testEvaluation', '_blank')" 
            style="background-color:#9c27b0;">
            📊 Grelha de Avaliação (Testes)
        </button>

      </div>

      <h3 style="margin-top:50px;">📜 Histórico de Envios</h3>
      <div id="logContainer">A carregar...</div>

      <!-- 💬 Mensagem de estado -->
      <div id="sendStatus" style="margin-top:15px; font-weight:bold; color:#555;"></div>

      <footer>© ${new Date().getFullYear()} Sistema Diário de Questões</footer>
    </div>

    <script>
      // ✅ Envio diário normal
 
        function sendQuestions() {
          if (!confirm('Enviar questões diárias para todos os alunos ativos?')) return;

          const status = document.getElementById('sendStatus');
          const btn = document.getElementById('sendBtn');
          btn.disabled = true;
          status.style.color = '#555';
          status.innerHTML = "📤 A enviar questões, aguarde…";

          google.script.run
            .withSuccessHandler(msg => { 
              btn.disabled = false;
              status.style.color = '#28a745';
              status.innerHTML = "✅ " + msg;
              loadLogs(); 
            })
            .withFailureHandler(err => {
              btn.disabled = false;
              status.style.color = '#dc3545';
              status.innerHTML = "❌ Erro ao enviar: " + err.message;
            })
            .triggerSendDailyQuestions();
        }


      // 🧪 Envio de teste
      function testQuestions() {
        const email = prompt('Digite o seu email para receber uma questão de teste:');
        if (!email) return;
        google.script.run
          .withSuccessHandler(msg => { alert('✅ ' + msg); loadLogs(); })
          .withFailureHandler(err => alert('❌ Erro: ' + err.message))
          .triggerTestQuestion(email);
      }


      // 📜 Carrega logs
      function loadLogs() {
        google.script.run
          .withSuccessHandler(renderLogs)
          .getLogs();
      }

      function renderLogs(logs) {
        if (!logs || logs.length === 0) {
          document.getElementById('logContainer').innerHTML = '<p>Nenhum envio registado ainda.</p>';
          return;
        }
        let html = '<table><tr><th>Data</th><th>Tipo</th><th>Ativos</th><th>Enviados</th><th>Observações</th></tr>';
        logs.forEach(l => {
          html += \`<tr><td>\${l.date}</td><td>\${l.type}</td><td>\${l.active}</td><td>\${l.sent}</td><td>\${l.notes}</td></tr>\`;
        });
        html += '</table>';
        document.getElementById('logContainer').innerHTML = html;
      }
      loadLogs();

    </script>

    </a>

  </body>
  </html>
  `;
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}


/************ EXPORTAR TESTE PARA PDF (com ID do aluno) ************/
function exportTestToPDF(numQuestions, studentId = "SEM_ID") {
  const htmlContent = generateRandomTest(numQuestions, studentId).getContent();
  const blob = Utilities.newBlob(htmlContent, "text/html", "teste.html");
  const pdf = blob.getAs("application/pdf");

  let folder = DriveApp.getFoldersByName("Testes PDF").hasNext()
    ? DriveApp.getFoldersByName("Testes PDF").next()
    : DriveApp.createFolder("Testes PDF");

  const pdfFile = folder.createFile(pdf).setName(
    `Teste_${studentId}_${new Date().toISOString().slice(0, 10)}.pdf`
  );

  return pdfFile.getUrl();
}

/************ GUARDAR RESPOSTAS DO TESTE (com correção automática) ************/

/*function storeTestSubmission(json) {
  const data = JSON.parse(json);
  const sheetResp = SpreadsheetApp.getActive().getSheetByName("Responses");
  const sheetQ = SpreadsheetApp.getActive().getSheetByName("Questions");
  const sheetStudents = SpreadsheetApp.getActive().getSheetByName("Students");

  const timestamp = new Date();
  const studentId = (data.studentId || "").trim();


  // ⚠️ Verificar se o ID foi preenchido
  if (!studentId) {
    throw new Error("O número de aluno é obrigatório.");
  }

  // 🧠 Verificar se o studentId existe na aba Students
  const studentData = sheetStudents.getDataRange().getValues();
  studentData.shift(); // remove cabeçalho

  const validIds = studentData.map(r => r[0].toString().trim());
  const studentExists = validIds.includes(studentId);

  if (!studentExists) {
    throw new Error("ID de aluno inválido. Por favor, verifica o número e tenta novamente.");
  }

  // ✅ Se for válido, continua com o processo
  const questions = {};
  const qData = sheetQ.getDataRange().getValues();
  qData.shift();
  qData.forEach(r => {
    questions[r[0]] = {
      type: (r[8] || "").toUpperCase(),
      correct: (r[7] || "").toUpperCase(),
      text: r[1]
    };
  });

  let total = 0;
  let correctCount = 0;
  let openCount = 0;

  Object.keys(data).forEach(key => {
    if (key === "studentId" || key.endsWith("_type")) return;

    const qId = key;
    const answer = data[qId];
    const qInfo = questions[qId];
    if (!qInfo) return;

    let isCorrect = "";
    let grade = "";

    if (qInfo.type === "MCQ") {
      isCorrect = answer.toUpperCase() === qInfo.correct;
      grade = isCorrect ? 10 : 0;
      gradedBy = "auto";
      if (isCorrect) correctCount++;
      total++;
    } else if (qInfo.type === "OPEN") {
      openCount++;
      gradedBy = "";
    }

    sheetResp.appendRow([
      timestamp,
      studentId,
      qId,
      qInfo.type,
      answer,
      isCorrect,
      gradedBy,
      grade,
      qInfo.text,
      "TEST" // Origem do teste
    ]);
  });

  const finalScore = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  return {
    studentId,
    correctCount,
    total,
    openCount,
    finalScore
  };
}*/

function storeTestSubmission(jsonData) {
  const ss = SpreadsheetApp.getActive();
  const responses = ss.getSheetByName("Responses");
  const students = ss.getSheetByName("Students");

  const data = JSON.parse(jsonData);
  const studentId = data.studentId;

  // Verificar se o aluno já submeteu
  if (hasAlreadySubmittedTest(studentId)) {
    throw new Error("❌ Este aluno já submeteu o teste e não pode reenviar.");
  }

  const questionIds = Object.keys(data).filter(k => !k.endsWith("_type") && k !== "studentId");
  let total = 0, correctCount = 0, openCount = 0;

  questionIds.forEach(qid => {
    const answer = data[qid];
    const type = data[qid + "_type"];

    const question = getQuestionById(qid);
    const correct = checkCorrectness(question, answer);

    responses.appendRow([
      new Date(),
      studentId,
      qid,
      type,
      answer,
      correct,
      "",
      correct ? 10 : 0,
      question.questionText,
      "TEST", // gradedBy para MCQ, TEST para origem
    ]);

    total++;
    if (type === "OPEN") openCount++;
    if (correct) correctCount++;
  });

  // ✅ Atualiza o aluno como "teste submetido"
  const studentRows = students.getDataRange().getValues();
  for (let i = 1; i < studentRows.length; i++) {
    if (studentRows[i][0] === studentId) {
      students.getRange(i + 1, 13).setValue("TEST_SUBMITTED"); // Ex: Coluna M = Status Teste
      students.getRange(i + 1, 14).setValue(new Date()); // Data de submissão
      break;
    }
  }

  const finalScore = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  return {
    studentId,
    total,
    correctCount,
    openCount,
    finalScore
  };
}


/********************************************* */
function renderOpenReviewPanel() {
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName(SHEET_RESPONSES);
  const data = sheet.getDataRange().getValues();
  const header = data.shift();

  // 🔹 Filtrar apenas respostas abertas pendentes
  const openResponses = data
    .map((r, i) => ({
      timestamp: r[0],
      studentId: r[1],
      questionId: r[2],
      questionType: r[3],
      answer: r[4],
      correct: r[5],
      gradedBy: r[6],
      grade: r[7],
      questionText: r[8],
      origin: r[9],
      rowIndex: i + 2
    }))
    .filter(r => (r.questionType || "").toUpperCase() === "OPEN" && (!r.gradedBy || r.gradedBy === ""));

  let html = `
  <style>
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      background: #f9fafb;
      color: #333;
      margin: 0;
      padding: 20px;
    }
    h2 {
      text-align: center;
      color: #1565c0;
      margin-bottom: 10px;
    }
    p.subtitle {
      text-align: center;
      color: #666;
      font-size: 14px;
      margin-bottom: 25px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      background: white;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      overflow: hidden;
    }
    th {
      background: #1976d2;
      color: white;
      padding: 10px;
      text-align: center;
      font-size: 14px;
    }
    td {
      padding: 8px 10px;
      border-bottom: 1px solid #ddd;
      font-size: 13px;
      vertical-align: top;
    }
    tr:nth-child(even) {
      background: #f1f8ff;
    }
    .answer-box {
      background: #f8f9fa;
      border: 1px solid #ccc;
      border-radius: 6px;
      padding: 8px;
      white-space: pre-wrap;
      max-height: 130px;
      overflow-y: auto;
    }
    input[type="number"] {
      width: 70px;
      padding: 4px;
      border: 1px solid #ccc;
      border-radius: 4px;
      text-align: center;
    }
    input[type="text"] {
      width: 180px;
      padding: 4px;
      border: 1px solid #ccc;
      border-radius: 4px;
    }
    button {
      background: #1565c0;
      color: white;
      border: none;
      padding: 6px 12px;
      border-radius: 5px;
      cursor: pointer;
      transition: background 0.3s;
    }
    button:hover {
      background: #0d47a1;
    }
    .btn-refresh { background: #6c757d; }
    .btn-home { background: #009688; }
    .no-results {
      text-align: center;
      padding: 30px;
      color: #777;
      font-size: 15px;
      background: #fff3cd;
      border: 1px solid #ffeeba;
      border-radius: 8px;
    }
    .top-buttons {
      text-align: center;
      margin-bottom: 25px;
    }
    .top-buttons button {
      margin: 0 5px;
      padding: 8px 16px;
      font-size: 14px;
    }
  </style>

  <div class="container">
    <h2>📝 Correção Manual de Questões Abertas</h2>
    <p class="subtitle">${openResponses.length} respostas pendentes de avaliação</p>

    <div class="top-buttons">
      <button class="btn-refresh" onclick="location.reload()">🔄 Atualizar Lista</button>
      <button class="btn-home" onclick="window.open('${ScriptApp.getService().getUrl()}','_self')">🏠 Painel Principal</button>
    </div>
  `;

  if (openResponses.length === 0) {
    html += `<div class="no-results">✅ Todas as questões abertas foram avaliadas!</div>`;
  } else {
    html += `
      <table>
        <tr>
          <th>Data</th>
          <th>ID Aluno</th>
          <th>Questão</th>
          <th>Resposta do Aluno</th>
          <th>Avaliação</th>
        </tr>
    `;

    openResponses.forEach((resp, i) => {
      const safeAnswer = (resp.answer || "(sem resposta)").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const safeQuestion = (resp.questionText || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");

      html += `
        <tr>
          <td>${Utilities.formatDate(new Date(resp.timestamp), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm")}</td>
          <td>${resp.studentId}</td>
          <td style="width:30%;">${safeQuestion}</td>
          <td style="width:35%;">
            <div class="answer-box">${safeAnswer}</div>
          </td>
          <td style="text-align:center;">
            <input type="number" min="0" max="1" step="0.1" id="grade_${i}" placeholder="Nota (0–1)">
            <br>
            <input type="text" id="comment_${i}" placeholder="Comentário (opcional)" style="margin-top:4px;">
            <br>
            <button id="btn_${i}" onclick="submitGrade(${resp.rowIndex}, ${i})">💾 Guardar</button>
          </td>
        </tr>
      `;
    });

    html += `</table>`;
  }

  html += `
    <div style="text-align:center; margin-top:25px; color:#777; font-size:13px;">
      © ${new Date().getFullYear()} Sistema Diário de Questões — Correção Manual
    </div>

    <script>
      function submitGrade(rowIndex, i) {
        const grade = document.getElementById('grade_' + i).value;
        const comment = document.getElementById('comment_' + i).value;
        const btn = document.getElementById('btn_' + i);

        if (grade === '') {
          alert('⚠️ Introduz uma nota antes de guardar.');
          return;
        }

        btn.disabled = true;
        btn.innerText = '💾 A guardar...';

        google.script.run
          .withSuccessHandler(msg => {
            alert('✅ ' + msg);
            btn.innerText = '✅ Guardado';
          })
          .withFailureHandler(err => {
            alert('❌ Erro: ' + err.message);
            btn.disabled = false;
            btn.innerText = '💾 Guardar';
          })
          .gradeOpenResponse(rowIndex, grade, comment);
      }
    </script>
  </div>
  `;

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}



/******************************************************** */
function gradeOpenResponse(rowIndex, grade, comment) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_RESPONSES);

  sheet.getRange(rowIndex, 7).setValue(Session.getActiveUser().getEmail() || "professor");
  sheet.getRange(rowIndex, 8).setValue(grade);
  //sheet.getRange(rowIndex, 10).setValue("DAILY"); // garante que não perde o tipo de origem

  // opcionalmente podes gravar comentário na coluna 11 se quiseres criar
  const commentsCol = 11; // adiciona manualmente se a tua folha tiver esta coluna
  if (sheet.getLastColumn() >= commentsCol) {
    sheet.getRange(rowIndex, commentsCol).setValue(comment);
  }

  return "Correção registada com sucesso!";
}

/********************************************* */
function renderTestEvaluationGrid() {
  //const ss = SpreadsheetApp.getActive();
  const sheetResp = ss.getSheetByName("Responses");
  const sheetStudents = ss.getSheetByName("Students");

  const respData = sheetResp.getDataRange().getValues();
  const studData = sheetStudents.getDataRange().getValues();
  respData.shift(); // cabeçalho Responses
  studData.shift(); // cabeçalho Students

  // 🔹 Filtrar apenas TEST
  const testResponses = respData.filter(r => (r[9] || "").toUpperCase() === "TEST");

  if (testResponses.length === 0) {
    return HtmlService.createHtmlOutput("<p style='color:red; text-align:center;'>⚠️ Não existem respostas de TESTES registadas.</p>");
  }

  // 🔹 Dicionário de nomes
  const studentNames = {};
  studData.forEach(r => { studentNames[r[0]] = r[1]; });

  // 🔹 Agrupar respostas por aluno e por data
  const resultsByStudent = {};
  testResponses.forEach(r => {
    const timestamp = new Date(r[0]);
    const date = Utilities.formatDate(timestamp, Session.getScriptTimeZone(), "yyyy-MM-dd");
    const studentId = r[1];
    const questionId = r[2];
    const grade = parseFloat(r[7]) || 0;

    if (!resultsByStudent[studentId]) resultsByStudent[studentId] = {};
    if (!resultsByStudent[studentId][date]) resultsByStudent[studentId][date] = [];

    resultsByStudent[studentId][date].push({
      questionId,
      grade,
      questionText: r[8]
    });
  });

  // 🔹 Criar HTML
  let html = `
  <style>
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      background: #f9fafb;
      color: #333;
      margin: 0;
      padding: 20px;
    }

    h2 {
      text-align: center;
      color: #4a148c;
      margin-bottom: 5px;
    }

    p.subtitle {
      text-align: center;
      color: #666;
      font-size: 14px;
      margin-bottom: 25px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      background: white;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      overflow: hidden;
    }

    th {
      background: #6a1b9a;
      color: white;
      padding: 10px;
      text-align: center;
      font-size: 14px;
    }

    td {
      padding: 8px 10px;
      text-align: left;
      border-bottom: 1px solid #ddd;
      font-size: 13px;
    }

    tr:nth-child(even) {
      background: #f3e5f5;
    }

    .progress-bar {
      background: #ddd;
      border-radius: 5px;
      overflow: hidden;
      height: 14px;
      width: 100%;
      max-width: 140px;
    }

    .progress {
      height: 100%;
      background: #6a1b9a;
      text-align: right;
      color: white;
      font-size: 10px;
      padding-right: 4px;
      border-radius: 5px 0 0 5px;
    }

    .top-buttons {
      text-align: center;
      margin-bottom: 25px;
    }

    .btn {
      display: inline-block;
      padding: 8px 14px;
      margin: 4px;
      border: none;
      border-radius: 5px;
      color: white;
      font-size: 14px;
      cursor: pointer;
    }

    .btn-home { background: #6c757d; }
    .btn-pdf { background: #007bff; }
  </style>

  <div class="container">
    <h2>📊 Grelha de Avaliação - Testes Online</h2>
    <p class="subtitle">Avaliação agregada por aluno e data dos testes realizados.</p>

    <div class="top-buttons">
      <button class="btn btn-pdf" onclick="window.print()">🖨️ Exportar para PDF</button>
      <button class="btn btn-home" onclick="window.open('${ScriptApp.getService().getUrl()}','_self')">🏠 Painel Principal</button>
    </div>

    <table>
      <tr>
        <th>ID Aluno</th>
        <th>Nome</th>
        <th>Data</th>
        <th>Questões e Notas</th>
        <th>Total</th>
        <th>Média</th>
      </tr>
  `;

  Object.keys(resultsByStudent).forEach(studentId => {
    const student = resultsByStudent[studentId];
    Object.keys(student).forEach(date => {
      const questions = student[date];
      const total = questions.reduce((sum, q) => sum + q.grade, 0);
      const avg = (questions.length > 0) ? Math.round((total / (questions.length) * 10)) : 0;

      const questionsList = questions.map(q => 
        `<li><b>${q.questionId}</b>: ${q.grade.toFixed(2)}</li>`
      ).join("");

      html += `
        <tr>
          <td>${studentId}</td>
          <td>${studentNames[studentId] || "(sem nome)"}</td>
          <td>${date}</td>
          <td><ul style="padding-left:16px; margin:0;">${questionsList}</ul></td>
          <td style="text-align:center;"><b>${total.toFixed(2)}</b></td>
          <td style="text-align:center;">
            <div class="progress-bar">
              <div class="progress" style="width:${avg}%; background:${avg >= 70 ? '#4caf50' : avg >= 50 ? '#ff9800' : '#f44336'};">
                ${avg}%
              </div>
            </div>
          </td>
        </tr>
      `;
    });
  });

  html += `
    </table>
    <div style="text-align:center; margin-top:25px; color:#777; font-size:13px;">
      © ${new Date().getFullYear()} Sistema Diário de Questões — Avaliação Automática
    </div>
  </div>
  `;

  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/******************************************************* */
function hasAlreadySubmittedTest(studentId) {
  const sheet = SpreadsheetApp.getActive().getSheetByName("Students");
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === studentId) {
      const status = (rows[i][12] || "").toString().trim().toUpperCase(); // Coluna 13 (M)
      if (status === "TEST_SUBMITTED") return true;
    }
  }
  return false;
}



