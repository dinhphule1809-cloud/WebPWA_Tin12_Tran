let questions = [];
let currentIndex = 0;
let userAnswers = {};
let totalScore = 0;
let isAnswerSubmitted = false;

// Trạng thái nạp đề thi
let activeImportTab = 'docx';
let loadedDocxText = '';
let currentExamTitle = 'Ngân hàng mặc định';
let lastImportFocus = null;
const MAX_DOCX_BYTES = 20 * 1024 * 1024;
const MAX_DOCX_XML_BYTES = 40 * 1024 * 1024;

document.addEventListener("DOMContentLoaded", () => {
  initNetworkStatusListener();
  registerServiceWorker();
  initExamData();
  setupModalEvents();
});

// 1. Kiểm tra trạng thái mạng
function initNetworkStatusListener() {
  const badge = document.getElementById("connection-badge");
  function updateStatus() {
    if (navigator.onLine) {
      badge.textContent = "Trực tuyến";
      badge.className = "badge-online";
    } else {
      badge.textContent = "Ngoại tuyến (Offline)";
      badge.className = "badge-offline";
    }
  }
  window.addEventListener("online", updateStatus);
  window.addEventListener("offline", updateStatus);
  updateStatus();
}

// 2. Đăng ký Service Worker
function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js")
      .then(reg => console.log("Service Worker đã sẵn sàng!", reg.scope))
      .catch(err => console.warn("Lỗi đăng ký Service Worker:", err));
  }
}

// 3. Kiểm tra cấu trúc dữ liệu trước khi sử dụng hoặc lưu trữ.
function validateQuestionSet(data) {
  const errors = [];
  if (!Array.isArray(data) || data.length === 0) {
    return { valid: false, errors: ['Ngân hàng câu hỏi phải là một mảng không rỗng.'] };
  }

  const seenIds = new Set();
  data.forEach((q, index) => {
    const label = `Câu ${index + 1}`;
    if (!q || typeof q !== 'object' || Array.isArray(q)) {
      errors.push(`${label}: dữ liệu câu hỏi không hợp lệ.`);
      return;
    }
    if (!Number.isInteger(q.id) || q.id < 1 || seenIds.has(q.id)) {
      errors.push(`${label}: ID phải là số nguyên dương và không trùng.`);
    } else {
      seenIds.add(q.id);
    }
    if (typeof q.question !== 'string' || !q.question.trim()) {
      errors.push(`${label}: nội dung câu hỏi đang trống.`);
    }
    if (q.topic !== undefined && typeof q.topic !== 'string') {
      errors.push(`${label}: chủ đề phải là văn bản.`);
    }
    if (q.explanation !== undefined && typeof q.explanation !== 'string') {
      errors.push(`${label}: lời giải phải là văn bản.`);
    }

    if (q.type === 'multiple_choice') {
      if (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some(v => typeof v !== 'string' || !v.trim())) {
        errors.push(`${label}: câu trắc nghiệm phải có đúng 4 phương án không rỗng.`);
      }
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) {
        errors.push(`${label}: đáp án trắc nghiệm phải là chỉ số từ 0 đến 3.`);
      }
    } else if (q.type === 'true_false') {
      const expectedLabels = ['a', 'b', 'c', 'd'];
      if (!Array.isArray(q.items) || q.items.length !== 4) {
        errors.push(`${label}: câu Đúng/Sai phải có đúng 4 nhận định.`);
      } else {
        q.items.forEach((item, itemIndex) => {
          if (!item || item.label !== expectedLabels[itemIndex] || typeof item.statement !== 'string' || !item.statement.trim() || typeof item.answer !== 'boolean') {
            errors.push(`${label}: nhận định ${expectedLabels[itemIndex]} thiếu nội dung, sai nhãn hoặc thiếu đáp án Đúng/Sai.`);
          }
        });
      }
    } else {
      errors.push(`${label}: loại câu hỏi không được hỗ trợ.`);
    }
  });

  return { valid: errors.length === 0, errors };
}

async function loadDefaultQuestionBank() {
  const res = await fetch('questions.json');
  if (!res.ok) throw new Error(`Không tải được questions.json (HTTP ${res.status}).`);
  const data = await res.json();
  const validation = validateQuestionSet(data);
  if (!validation.valid) throw new Error(`Ngân hàng mặc định không hợp lệ: ${validation.errors.join(' ')}`);
  return data;
}

function loadCustomExamFromStorage() {
  try {
    const bundleRaw = localStorage.getItem('tin12_custom_exam_bundle');
    if (bundleRaw) {
      const bundle = JSON.parse(bundleRaw);
      if (!bundle || bundle.version !== 1) throw new Error('Phiên bản dữ liệu đề tùy chỉnh không được hỗ trợ.');
      const validation = validateQuestionSet(bundle.questions);
      if (!validation.valid) throw new Error(validation.errors.join(' '));
      return {
        questions: bundle.questions,
        title: typeof bundle.title === 'string' && bundle.title.trim() ? bundle.title : `Đề thi đã nạp (${bundle.questions.length} câu)`
      };
    }
  } catch (error) {
    console.warn('Không đọc được gói đề tùy chỉnh mới; thử định dạng lưu cũ.', error);
  }

  try {
    const legacyRaw = localStorage.getItem('tin12_custom_exam');
    if (!legacyRaw) return null;
    const legacyQuestions = JSON.parse(legacyRaw);
    const validation = validateQuestionSet(legacyQuestions);
    if (!validation.valid) throw new Error(validation.errors.join(' '));
    const legacyTitle = localStorage.getItem('tin12_custom_exam_title');
    return {
      questions: legacyQuestions,
      title: legacyTitle || `Đề thi đã nạp (${legacyQuestions.length} câu)`
    };
  } catch (error) {
    console.warn('Đề thi cũ trong localStorage không hợp lệ.', error);
    return null;
  }
}

function saveCustomExamToStorage(customQuestions, title) {
  // Một khóa duy nhất giúp thao tác ghi có tính nguyên tử ở mức localStorage.
  localStorage.setItem('tin12_custom_exam_bundle', JSON.stringify({ version: 1, title, questions: customQuestions }));
}

function clearCustomExamStorage() {
  const keys = ['tin12_custom_exam_bundle', 'tin12_custom_exam', 'tin12_custom_exam_title'];
  const previous = {};
  keys.forEach(key => { previous[key] = localStorage.getItem(key); });
  try {
    keys.forEach(key => localStorage.removeItem(key));
  } catch (error) {
    keys.forEach(key => {
      try {
        if (previous[key] !== null) localStorage.setItem(key, previous[key]);
      } catch (rollbackError) {
        console.error(`Không thể phục hồi khóa ${key}.`, rollbackError);
      }
    });
    throw error;
  }
}

// Khởi tạo dữ liệu: ưu tiên đề tùy chỉnh hợp lệ, nếu không thì tải ngân hàng mặc định.
async function initExamData() {
  let customExam = null;
  try {
    customExam = loadCustomExamFromStorage();
  } catch (storageError) {
    console.warn('Không thể truy cập localStorage; sẽ tải ngân hàng mặc định.', storageError);
  }

  if (customExam) {
    questions = customExam.questions;
    currentExamTitle = customExam.title;
    updateExamStatusBar(true);
    renderQuestion(currentIndex);
    return true;
  }

  try {
    questions = await loadDefaultQuestionBank();
    currentIndex = 0;
    currentExamTitle = `Ngân hàng mặc định (${questions.length} câu)`;
    updateExamStatusBar(false);
    renderQuestion(currentIndex);
    return true;
  } catch (err) {
    console.error(err);
    questions = [];
    document.getElementById('question-text').textContent = `Không thể tải dữ liệu câu hỏi. ${err.message}`;
    document.getElementById('btn-submit').disabled = true;
    return false;
  }
}

function updateExamStatusBar(isCustom) {
  document.getElementById("exam-source-title").textContent = `Đề thi: ${currentExamTitle}`;
  const btnReset = document.getElementById("btn-reset-default");
  if (isCustom) {
    btnReset.classList.remove("hidden");
  } else {
    btnReset.classList.add("hidden");
  }
}

async function resetToDefaultExam() {
  if (!confirm('Bạn có muốn xóa đề thi đã nạp và quay lại ngân hàng câu hỏi mặc định không?')) return;

  try {
    // Tải và kiểm tra ngân hàng mặc định trước khi xóa đề tùy chỉnh.
    const defaultQuestions = await loadDefaultQuestionBank();
    clearCustomExamStorage();
    questions = defaultQuestions;
    currentExamTitle = `Ngân hàng mặc định (${questions.length} câu)`;
    updateExamStatusBar(false);
    restartQuiz();
  } catch (err) {
    console.error(err);
    alert(`Không thể khôi phục ngân hàng mặc định. Đề hiện tại vẫn được giữ. ${err.message}`);
  }
}

// 4. Hiển thị câu hỏi
function renderQuestion(index) {
  if (!Array.isArray(questions) || questions.length === 0 || !questions[index]) return;
  isAnswerSubmitted = false;
  const q = questions[index];
  const container = document.getElementById("options-container");
  const expBox = document.getElementById("explanation-box");
  const btnSubmit = document.getElementById("btn-submit");
  const btnNext = document.getElementById("btn-next");

  document.getElementById('progress-text').textContent = `Câu ${index + 1} / ${questions.length}`;
  const progressPercent = Math.round(((index + 1) / questions.length) * 100);
  document.getElementById('progress-bar-fill').style.width = `${progressPercent}%`;
  document.querySelector('.progress-bar-bg').setAttribute('aria-valuenow', String(progressPercent));
  document.getElementById("question-topic").textContent = q.topic || "Tin học 12";
  document.getElementById("question-text").textContent = q.question;

  expBox.classList.add("hidden");
  btnSubmit.classList.remove("hidden");
  btnNext.classList.add("hidden");

  if (q.type === "true_false") {
    document.getElementById("question-type-badge").textContent = "Đúng / Sai";
    renderTrueFalseOptions(q, container, index);
  } else {
    document.getElementById("question-type-badge").textContent = "Trắc nghiệm";
    renderMultipleChoiceOptions(q, container, index);
  }
}

// 4a. Hiển thị dạng Trắc nghiệm 4 chọn 1
function renderMultipleChoiceOptions(q, container, qIndex) {
  container.replaceChildren();
  q.options.forEach((optText, optIdx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-option';
    const label = document.createElement('strong');
    label.textContent = `${String.fromCharCode(65 + optIdx)}. `;
    btn.appendChild(label);
    btn.appendChild(document.createTextNode(optText));
    if (userAnswers[qIndex] === optIdx) btn.classList.add('selected');

    btn.onclick = () => {
      if (isAnswerSubmitted) return;
      container.querySelectorAll('.btn-option').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      userAnswers[qIndex] = optIdx;
    };
    container.appendChild(btn);
  });
}

// 4b. Hiển thị dạng Đúng / Sai
function renderTrueFalseOptions(q, container, qIndex) {
  container.replaceChildren();
  const group = document.createElement('div');
  group.className = 'tf-group';

  if (!Array.isArray(userAnswers[qIndex]) || userAnswers[qIndex].length !== 4) {
    userAnswers[qIndex] = [null, null, null, null];
  }

  q.items.forEach((item, itemIdx) => {
    const card = document.createElement('div');
    card.className = 'tf-item-card';

    const stmt = document.createElement('div');
    stmt.className = 'tf-statement';
    const label = document.createElement('strong');
    label.textContent = `${item.label}) `;
    stmt.appendChild(label);
    stmt.appendChild(document.createTextNode(item.statement));
    card.appendChild(stmt);

    const btnGroup = document.createElement('div');
    btnGroup.className = 'tf-btn-group';

    const btnTrue = document.createElement('button');
    btnTrue.type = 'button';
    btnTrue.className = `btn-tf ${userAnswers[qIndex][itemIdx] === true ? 'active-true' : ''}`;
    btnTrue.textContent = 'Đúng';
    btnTrue.setAttribute('aria-pressed', String(userAnswers[qIndex][itemIdx] === true));
    btnTrue.onclick = () => {
      if (isAnswerSubmitted) return;
      userAnswers[qIndex][itemIdx] = true;
      btnTrue.classList.add('active-true');
      btnTrue.setAttribute('aria-pressed', 'true');
      btnFalse.classList.remove('active-false');
      btnFalse.setAttribute('aria-pressed', 'false');
    };

    const btnFalse = document.createElement('button');
    btnFalse.type = 'button';
    btnFalse.className = `btn-tf ${userAnswers[qIndex][itemIdx] === false ? 'active-false' : ''}`;
    btnFalse.textContent = 'Sai';
    btnFalse.setAttribute('aria-pressed', String(userAnswers[qIndex][itemIdx] === false));
    btnFalse.onclick = () => {
      if (isAnswerSubmitted) return;
      userAnswers[qIndex][itemIdx] = false;
      btnFalse.classList.add('active-false');
      btnFalse.setAttribute('aria-pressed', 'true');
      btnTrue.classList.remove('active-true');
      btnTrue.setAttribute('aria-pressed', 'false');
    };

    btnGroup.appendChild(btnTrue);
    btnGroup.appendChild(btnFalse);
    card.appendChild(btnGroup);
    group.appendChild(card);
  });

  container.appendChild(group);
}

// 5. Kiểm tra đáp án
function handleSubmitAnswer() {
  const q = questions[currentIndex];
  const userAns = userAnswers[currentIndex];

  if (q.type === "true_false") {
    if (!userAns || userAns.some(val => val === null)) {
      alert("Vui lòng trả lời đầy đủ [Đúng] hoặc [Sai] cho cả 4 ý a, b, c, d!");
      return;
    }
  } else {
    if (userAns === undefined || userAns === null) {
      alert("Vui lòng chọn một đáp án!");
      return;
    }
  }

  isAnswerSubmitted = true;
  document.getElementById("btn-submit").classList.add("hidden");
  document.getElementById("btn-next").classList.remove("hidden");

  let earnedScore = (q.type === "true_false") ? gradeTrueFalse(q, userAns) : gradeMultipleChoice(q, userAns);
  totalScore += earnedScore;
  document.getElementById("current-score-text").textContent = `Điểm: ${totalScore.toFixed(2)}`;

  const expBox = document.getElementById("explanation-box");
  document.getElementById("explanation-text").textContent = q.explanation || "Không có giải thích thêm.";
  expBox.classList.remove("hidden");
}

function gradeMultipleChoice(q, userChoice) {
  const buttons = document.querySelectorAll(".btn-option");
  buttons.forEach((btn, idx) => {
    if (idx === q.answer) btn.classList.add("correct");
    else if (idx === userChoice) btn.classList.add("wrong");
  });
  return userChoice === q.answer ? 0.25 : 0;
}

// Thuật toán tính điểm bậc thang Đúng / Sai của Bộ GD&ĐT
function gradeTrueFalse(q, userChoices) {
  let correctCount = 0;
  const cards = document.querySelectorAll(".tf-item-card");

  q.items.forEach((item, idx) => {
    if (userChoices[idx] === item.answer) correctCount++;
    const buttons = cards[idx].querySelectorAll(".btn-tf");
    const [btnTrue, btnFalse] = buttons;

    if (item.answer === true) {
      btnTrue.classList.add("is-correct");
      if (userChoices[idx] === false) btnFalse.classList.add("is-wrong");
    } else {
      btnFalse.classList.add("is-correct");
      if (userChoices[idx] === true) btnTrue.classList.add("is-wrong");
    }
  });

  switch (correctCount) {
    case 1: return 0.1;
    case 2: return 0.25;
    case 3: return 0.5;
    case 4: return 1.0;
    default: return 0.0;
  }
}

function handleNextQuestion() {
  if (currentIndex < questions.length - 1) {
    currentIndex++;
    renderQuestion(currentIndex);
  } else {
    showFinalResults();
  }
}

function showFinalResults() {
  document.getElementById('quiz-card').classList.add('hidden');
  document.getElementById('quiz-footer').classList.add('hidden');
  document.getElementById('result-screen').classList.remove('hidden');

  const maxScore = questions.reduce((sum, q) => sum + (q.type === 'true_false' ? 1.0 : 0.25), 0);
  const normalized = maxScore > 0 ? (totalScore / maxScore) * 10 : 0;
  const percent = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
  document.getElementById('final-score').textContent = normalized.toFixed(1);
  document.getElementById('stat-percent').textContent = `${percent}%`;
  document.getElementById('stat-total-q').textContent = questions.length;
  // Không tự đặt ngưỡng xếp loại khi tài liệu dự án chưa quy định.
  document.getElementById('result-evaluation').textContent = 'Bạn đã hoàn thành bài ôn tập!';
}

function restartQuiz() {
  if (!Array.isArray(questions) || questions.length === 0) return;
  currentIndex = 0;
  totalScore = 0;
  userAnswers = {};
  document.getElementById("current-score-text").textContent = "Điểm: 0.00";
  document.getElementById('btn-submit').disabled = false;
  document.getElementById("result-screen").classList.add("hidden");
  document.getElementById("quiz-card").classList.remove("hidden");
  document.getElementById("quiz-footer").classList.remove("hidden");
  renderQuestion(currentIndex);
}

function restartWithShuffle() {
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  restartQuiz();
}

// ==========================================
// MÔ-ĐUN TỰ ĐỘNG NẠP ĐỀ THI TỪ WORD & VĂN BẢN
// ==========================================

function setupModalEvents() {
  document.getElementById('btn-open-import').onclick = openImportModal;
  const modal = document.getElementById('import-modal');
  modal.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeImportModal();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(modal.querySelectorAll('button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'))
      .filter(element => !element.classList.contains('hidden') && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

function openImportModal() {
  lastImportFocus = document.activeElement;
  const modal = document.getElementById('import-modal');
  modal.classList.remove('hidden');
  clearImportStatus();
  document.getElementById('btn-close-modal').focus();
}

function closeImportModal() {
  document.getElementById('import-modal').classList.add('hidden');
  if (lastImportFocus && typeof lastImportFocus.focus === 'function') lastImportFocus.focus();
}

function switchImportTab(tab) {
  activeImportTab = tab;
  document.getElementById("tab-btn-docx").classList.toggle("active", tab === 'docx');
  document.getElementById("tab-btn-text").classList.toggle("active", tab === 'text');
  document.getElementById("tab-content-docx").classList.toggle("hidden", tab !== 'docx');
  document.getElementById("tab-content-text").classList.toggle("hidden", tab !== 'text');
  clearImportStatus();
}

function clearImportStatus() {
  const msgBox = document.getElementById("import-msg");
  msgBox.className = "import-msg hidden";
  msgBox.textContent = "";
}

// Đọc DOCX trực tiếp trên trình duyệt; nội dung không được tải lên máy chủ.
async function handleDocxFileSelect(event) {
  const file = event.target.files && event.target.files[0];
  loadedDocxText = '';
  document.getElementById('docx-filename-text').textContent = '';
  document.getElementById('docx-filename-badge').classList.add('hidden');
  clearImportStatus();
  if (!file) return;

  if (!/\.docx$/i.test(file.name)) {
    showImportStatus('Chỉ hỗ trợ tệp Word có định dạng .docx.', 'error');
    event.target.value = '';
    return;
  }
  if (file.size > MAX_DOCX_BYTES) {
    showImportStatus('Tệp vượt quá giới hạn 20 MB. Vui lòng chọn tệp nhỏ hơn.', 'error');
    event.target.value = '';
    return;
  }

  document.getElementById('docx-filename-text').textContent = file.name;
  document.getElementById('docx-filename-badge').classList.remove('hidden');

  try {
    const arrayBuffer = await file.arrayBuffer();
    const extractedXml = await extractDocxDocumentXml(arrayBuffer);
    loadedDocxText = extractTextFromWordXml(extractedXml);
    if (!loadedDocxText.trim()) throw new Error('Tệp Word không có nội dung văn bản đọc được.');
    const lineCount = loadedDocxText.split('\n').filter(line => line.trim()).length;
    showImportStatus(`Đã đọc ${lineCount} dòng từ "${file.name}". Bấm "Phân tích & Bắt đầu làm bài" để kiểm tra đề.`, 'success');
    event.target.value = ''; // Cho phép chọn lại chính tệp này nếu cần.
  } catch (err) {
    loadedDocxText = '';
    document.getElementById('docx-filename-badge').classList.add('hidden');
    document.getElementById('docx-filename-text').textContent = '';
    event.target.value = '';
    console.error(err);
    showImportStatus(`Lỗi đọc tệp Word: ${err.message}`, 'error');
  }
}

const ZIP_CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) value = (value & 1) ? (0xEDB88320 ^ (value >>> 1)) : (value >>> 1);
    table[n] = value >>> 0;
  }
  return table;
})();

function calculateZipCrc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc = ZIP_CRC32_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Đọc central directory của ZIP để tìm đúng word/document.xml; không quét nhị phân tùy tiện.
async function extractDocxDocumentXml(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 22) throw new Error('Tệp không phải gói DOCX/ZIP hợp lệ.');

  const minEocd = Math.max(0, bytes.byteLength - 22 - 0xFFFF);
  let eocdOffset = -1;
  for (let offset = bytes.byteLength - 22; offset >= minEocd; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      const commentLength = view.getUint16(offset + 20, true);
      if (offset + 22 + commentLength === bytes.byteLength) {
        eocdOffset = offset;
        break;
      }
    }
  }
  if (eocdOffset < 0) throw new Error('Không tìm thấy cấu trúc ZIP hợp lệ trong tệp DOCX.');

  const diskNumber = view.getUint16(eocdOffset + 4, true);
  const centralDisk = view.getUint16(eocdOffset + 6, true);
  const entriesOnDisk = view.getUint16(eocdOffset + 8, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralSize = view.getUint32(eocdOffset + 12, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  if (diskNumber !== 0 || centralDisk !== 0 || entriesOnDisk !== totalEntries) {
    throw new Error('Không hỗ trợ DOCX dạng ZIP chia nhiều đĩa.');
  }
  if (totalEntries === 0xFFFF || centralOffset === 0xFFFFFFFF || centralSize === 0xFFFFFFFF) {
    throw new Error('DOCX sử dụng ZIP64; định dạng này chưa được hỗ trợ.');
  }
  if (totalEntries > 10000) throw new Error('DOCX có quá nhiều mục ZIP; tệp bị từ chối để bảo vệ thiết bị.');
  if (centralOffset + centralSize > eocdOffset) throw new Error('Bảng chỉ mục ZIP bị lỗi hoặc không đầy đủ.')

  let cursor = centralOffset;
  const decoder = new TextDecoder('utf-8');
  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > bytes.byteLength || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('Bảng chỉ mục ZIP chứa bản ghi không hợp lệ.');
    }
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const expectedCrc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const recordEnd = cursor + 46 + nameLength + extraLength + commentLength;
    if (recordEnd > bytes.byteLength) throw new Error('Bản ghi ZIP bị cắt cụt.');

    const fileName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor = recordEnd;
    if (fileName !== 'word/document.xml') continue;
    if (flags & 0x0001) throw new Error('Tệp DOCX được mã hóa bằng mật khẩu; ứng dụng chưa hỗ trợ.');
    if (uncompressedSize > MAX_DOCX_XML_BYTES) throw new Error('Nội dung XML trong DOCX vượt giới hạn an toàn.');
    if (compressedSize === 0 && uncompressedSize > 0) throw new Error('Kích thước dữ liệu nén không hợp lệ.');
    if (compressedSize > 0 && uncompressedSize / compressedSize > 200) {
      throw new Error('Tỷ lệ giải nén bất thường; tệp bị từ chối để bảo vệ thiết bị.');
    }
    if (localHeaderOffset + 30 > bytes.byteLength || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
      throw new Error('Tiêu đề tệp word/document.xml không hợp lệ.');
    }
    const localFlags = view.getUint16(localHeaderOffset + 6, true);
    const localMethod = view.getUint16(localHeaderOffset + 8, true);
    const localNameLength = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
    const localName = decoder.decode(bytes.subarray(localHeaderOffset + 30, localHeaderOffset + 30 + localNameLength));
    if (localName !== fileName || localMethod !== method || ((localFlags ^ flags) & 0x0001)) {
      throw new Error('Thông tin tiêu đề ZIP không khớp bảng chỉ mục.');
    }
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    if (dataStart > centralOffset) throw new Error('Tiêu đề cục bộ của word/document.xml không hợp lệ.');
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralOffset || dataEnd > bytes.byteLength) throw new Error('Dữ liệu word/document.xml bị cắt cụt hoặc chồng lên bảng chỉ mục ZIP.')
    const compressedData = bytes.slice(dataStart, dataEnd);

    let output;
    if (method === 0) {
      output = compressedData;
    } else if (method === 8) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('Trình duyệt chưa hỗ trợ giải nén DOCX bằng DecompressionStream. Hãy cập nhật trình duyệt.');
      }
      try {
        const stream = new Blob([compressedData]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        output = new Uint8Array(await new Response(stream).arrayBuffer());
      } catch (error) {
        throw new Error(`Không giải nén được nội dung DOCX: ${error.message}`);
      }
    } else {
      throw new Error(`Phương thức nén ZIP ${method} chưa được hỗ trợ.`);
    }
    if (output.byteLength !== uncompressedSize) throw new Error('Kích thước sau giải nén không khớp thông tin ZIP.');
    if (calculateZipCrc32(output) !== expectedCrc) throw new Error('Kiểm tra toàn vẹn CRC32 của word/document.xml không thành công.');
    return decoder.decode(output);
  }
  throw new Error('Không tìm thấy word/document.xml trong tệp DOCX.');
}

// Trích xuất văn bản theo thứ tự tài liệu Word, bao gồm đoạn trong bảng, tab và ngắt dòng.
function extractTextFromWordXml(xmlText) {
  if (typeof DOMParser === 'undefined') throw new Error('Trình duyệt không hỗ trợ DOMParser.');
  const xmlDoc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (xmlDoc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Cấu trúc XML trong DOCX không hợp lệ.');
  }
  const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const paragraphs = Array.from(xmlDoc.getElementsByTagNameNS(wordNamespace, 'p'));
  const lines = paragraphs.map(paragraph => {
    const parts = [];
    const walk = node => {
      Array.from(node.childNodes || []).forEach(child => {
        if (child.nodeType !== 1) return;
        if (child.namespaceURI === wordNamespace) {
          if (child.localName === 't') parts.push(child.textContent || '');
          else if (child.localName === 'tab') parts.push('\t');
          else if (child.localName === 'br' || child.localName === 'cr') parts.push('\n');
          else walk(child);
        } else {
          walk(child);
        }
      });
    };
    walk(paragraph);
    return parts.join('');
  }).filter(line => line.trim().length > 0);
  return lines.join('\n');
}

function normalizeAnswerToken(token) {
  const value = String(token || '').trim().toLocaleLowerCase('vi');
  if (['đ', 'đúng', 'true', 't'].includes(value)) return true;
  if (['s', 'sai', 'false', 'f'].includes(value)) return false;
  return null;
}

function parseAnswerLine(line) {
  const match = line.match(/^\s*(?:Đáp\s*án|Đ\s*\/\s*A|ĐA|Key|Chọn)\s*[:.\-]?\s*(.*?)\s*$/i);
  return match ? match[1].trim() : null;
}

function findLabelMarkers(text, labels) {
  const escaped = labels.join('');
  const regex = new RegExp(`(^|\\s)([${escaped}])\\s*[.):\\-]\\s*`, 'gim');
  const markers = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    const label = match[2].toLowerCase();
    markers.push({
      label,
      labelStart: match.index + match[1].length,
      contentStart: match.index + match[0].length
    });
  }
  return markers;
}

function parseExamText(rawText) {
  const result = { questions: [], errors: [], warnings: [], statistics: { detected: 0, accepted: 0, rejected: 0 } };
  if (typeof rawText !== 'string' || !rawText.trim()) {
    result.errors.push({ questionNumber: null, message: 'Nội dung đề thi đang trống.' });
    return result;
  }

  const text = rawText.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
  const startRegex = /^\s*(?:Câu\s*)?(\d+)\s*[:.)\-]\s*/gim;
  const starts = Array.from(text.matchAll(startRegex));
  if (starts.length === 0) {
    result.errors.push({ questionNumber: null, message: 'Không tìm thấy đầu câu theo dạng "Câu 1:", "Câu 2." hoặc "1.".' });
    return result;
  }

  const blocks = starts.map((match, index) => ({
    number: Number(match[1]),
    explicit: /^\s*Câu\s*/i.test(match[0]),
    text: text.slice(match.index, index + 1 < starts.length ? starts[index + 1].index : text.length).trim()
  }));

  blocks.forEach(blockInfo => {
    const block = blockInfo.text;
    const hasStructure = /(?:^|\s)[A-D]\s*[.):\-]/im.test(block) || /(?:^|\s)[a-d]\s*[).]/im.test(block) || /(?:Đáp\s*án|Đ\s*\/\s*A|Key)/i.test(block);
    // Bỏ qua tiêu đề đánh số thông thường; đầu câu có chữ "Câu" luôn được xem là câu cần kiểm tra.
    if (!blockInfo.explicit && !hasStructure) return;
    result.statistics.detected++;

    const contentLines = [];
    const explanationLines = [];
    let inExplanation = false;
    const tfSummary = {};
    let mcAnswer = null;
    const answerConflicts = [];

    block.split('\n').forEach(line => {
      const answerPayload = parseAnswerLine(line);
      if (answerPayload !== null) {
        const tfMatches = Array.from(answerPayload.matchAll(/(?:^|[,;\s])([a-d])\s*[-:=]\s*(Đúng|Sai|Đ|S|True|False)(?=$|[,;\s])/gi));
        if (tfMatches.length > 0) {
          tfMatches.forEach(m => {
            const label = m[1].toLowerCase();
            const value = normalizeAnswerToken(m[2]);
            if (value === null) return;
            if (Object.prototype.hasOwnProperty.call(tfSummary, label) && tfSummary[label] !== value) {
              answerConflicts.push(`Đáp án tổng hợp của ý ${label} bị mâu thuẫn.`);
            }
            tfSummary[label] = value;
          });
        } else {
          const mcMatch = answerPayload.match(/^([A-D])(?:\s|$|[.,;])/i);
          if (mcMatch) {
            const value = mcMatch[1].toUpperCase().charCodeAt(0) - 65;
            if (mcAnswer !== null && mcAnswer !== value) answerConflicts.push('Có nhiều đáp án trắc nghiệm mâu thuẫn.');
            mcAnswer = value;
          } else {
            answerConflicts.push('Dòng đáp án không đúng định dạng hoặc không nhận diện được.');
          }
        }
        return;
      }

      const explanationMatch = line.match(/^\s*(?:Lời\s*giải|Giải\s*thích|Hướng\s*dẫn|HD)\s*[:.\-]\s*(.*)$/i);
      if (explanationMatch) {
        inExplanation = true;
        if (explanationMatch[1]) explanationLines.push(explanationMatch[1]);
        return;
      }
      if (inExplanation) explanationLines.push(line);
      else contentLines.push(line);
    });

    const content = contentLines.join('\n').trim();
    const explanation = explanationLines.join('\n').trim();
    const tfMarkers = findLabelMarkers(content, ['a', 'b', 'c', 'd']);
    const hasTfPrompt = /mỗi\s+(?:nhận\s*định|phát\s*biểu|ý)\s+(?:sau\s+đây\s+)?(?:là\s+)?đúng\s+hay\s+sai/i.test(content);
    const hasTfSummary = Object.keys(tfSummary).length > 0;
    const hasInlineTfTag = /[([]\s*(?:Đúng|Sai|True|False|Đ|S)\s*[)\]]\s*$/im.test(content);
    const isTrueFalse = hasTfPrompt || (tfMarkers.length >= 2 && (hasInlineTfTag || hasTfSummary));

    if (answerConflicts.length) {
      answerConflicts.forEach(message => result.errors.push({ questionNumber: blockInfo.number, message }));
      result.statistics.rejected++;
      return;
    }

    if (isTrueFalse) {
      const sequence = ['a', 'b', 'c', 'd'];
      const firstIndex = tfMarkers.findIndex((marker, index) => sequence.every((label, offset) => tfMarkers[index + offset] && tfMarkers[index + offset].label === label));
      if (firstIndex < 0) {
        result.errors.push({ questionNumber: blockInfo.number, message: 'Không nhận diện đủ các nhận định theo thứ tự a), b), c), d).' });
        result.statistics.rejected++;
        return;
      }
      const selectedMarkers = tfMarkers.slice(firstIndex, firstIndex + 4);
      const questionText = content.slice(0, selectedMarkers[0].labelStart).replace(/^\s*(?:Câu\s*)?\d+\s*[:.)\-]\s*/i, '').trim();
      const items = [];
      const itemErrors = [];

      selectedMarkers.forEach((marker, index) => {
        const end = index < 3 ? selectedMarkers[index + 1].labelStart : content.length;
        let statement = content.slice(marker.contentStart, end).trim();
        const inlineMatch = statement.match(/[([]\s*(Đúng|Sai|True|False|Đ|S)\s*[)\]]\s*$/i);
        let inlineAnswer = null;
        if (inlineMatch) {
          inlineAnswer = normalizeAnswerToken(inlineMatch[1]);
          statement = statement.slice(0, inlineMatch.index).trim();
        }
        const summaryAnswer = tfSummary[marker.label];
        if (inlineAnswer !== null && summaryAnswer !== undefined && inlineAnswer !== summaryAnswer) {
          itemErrors.push(`Đáp án inline và đáp án tổng hợp của ý ${marker.label} không thống nhất.`);
        }
        const answer = inlineAnswer !== null ? inlineAnswer : summaryAnswer;
        if (!statement) itemErrors.push(`Nội dung nhận định ${marker.label} đang trống.`);
        if (answer === undefined || answer === null) itemErrors.push(`Thiếu đáp án Đúng/Sai cho nhận định ${marker.label}.`);
        items.push({ label: marker.label, statement, answer });
      });

      if (Object.keys(tfSummary).some(label => !sequence.includes(label))) itemErrors.push('Đáp án tổng hợp chứa nhãn nhận định không hợp lệ.');
      if (itemErrors.length) {
        result.errors.push({ questionNumber: blockInfo.number, message: [...new Set(itemErrors)].join(' ') });
        result.statistics.rejected++;
        return;
      }
      if (!questionText) {
        result.errors.push({ questionNumber: blockInfo.number, message: 'Nội dung câu hỏi Đúng/Sai đang trống.' });
        result.statistics.rejected++;
        return;
      }

      result.questions.push({
        id: result.questions.length + 1,
        type: 'true_false',
        topic: 'Tin học 12',
        question: questionText,
        items,
        explanation: explanation || 'Không có giải thích chi tiết.'
      });
      result.statistics.accepted++;
      return;
    }

    const optionMarkers = findLabelMarkers(content, ['A', 'B', 'C', 'D']);
    const sequence = ['a', 'b', 'c', 'd'];
    const firstIndex = optionMarkers.findIndex((marker, index) => sequence.every((label, offset) => optionMarkers[index + offset] && optionMarkers[index + offset].label === label));
    if (firstIndex < 0) {
      result.errors.push({ questionNumber: blockInfo.number, message: 'Không nhận diện đủ 4 phương án A, B, C, D.' });
      result.statistics.rejected++;
      return;
    }
    const selectedMarkers = optionMarkers.slice(firstIndex, firstIndex + 4);
    const questionText = content.slice(0, selectedMarkers[0].labelStart).replace(/^\s*(?:Câu\s*)?\d+\s*[:.)\-]\s*/i, '').trim();
    const options = selectedMarkers.map((marker, index) => {
      const end = index < 3 ? selectedMarkers[index + 1].labelStart : content.length;
      return content.slice(marker.contentStart, end).trim().replace(/\s*\n\s*/g, ' ');
    });

    if (!questionText) {
      result.errors.push({ questionNumber: blockInfo.number, message: 'Nội dung câu hỏi trắc nghiệm đang trống.' });
      result.statistics.rejected++;
      return;
    }
    if (options.some(option => !option)) {
      result.errors.push({ questionNumber: blockInfo.number, message: 'Có phương án A, B, C hoặc D đang trống.' });
      result.statistics.rejected++;
      return;
    }
    if (mcAnswer === null) {
      result.errors.push({ questionNumber: blockInfo.number, message: 'Thiếu đáp án trắc nghiệm; ứng dụng không tự mặc định đáp án A.' });
      result.statistics.rejected++;
      return;
    }
    if (mcAnswer < 0 || mcAnswer > 3) {
      result.errors.push({ questionNumber: blockInfo.number, message: 'Đáp án trắc nghiệm nằm ngoài A–D.' });
      result.statistics.rejected++;
      return;
    }

    result.questions.push({
      id: result.questions.length + 1,
      type: 'multiple_choice',
      topic: 'Tin học 12',
      question: questionText,
      options,
      answer: mcAnswer,
      explanation: explanation || 'Không có giải thích chi tiết.'
    });
    result.statistics.accepted++;
  });

  result.statistics.rejected = result.statistics.detected - result.statistics.accepted;
  if (result.statistics.detected === 0) {
    result.errors.push({ questionNumber: null, message: 'Không tìm thấy khối câu hỏi có cấu trúc hợp lệ.' });
  }
  return result;
}

// Nạp đề theo nguyên tắc all-or-nothing: không thay đề hiện tại nếu có câu lỗi.
function executeImport() {
  let textToParse = '';
  let title = '';

  if (activeImportTab === 'docx') {
    textToParse = loadedDocxText;
    const fn = document.getElementById('docx-filename-text').textContent;
    title = fn ? `Tệp Word "${fn}"` : 'Tệp Word đã nạp';
  } else {
    textToParse = document.getElementById('paste-text-input').value;
    title = 'Văn bản sao chép';
  }

  if (!textToParse || !textToParse.trim()) {
    showImportStatus('Chưa có nội dung đề thi để phân tích. Vui lòng chọn tệp .docx hoặc dán văn bản.', 'error');
    return;
  }

  const parseResult = parseExamText(textToParse);
  const validation = validateQuestionSet(parseResult.questions);
  if (parseResult.errors.length > 0 || !validation.valid || parseResult.questions.length === 0) {
    const details = parseResult.errors.map(error => error.questionNumber ? `Câu ${error.questionNumber}: ${error.message}` : error.message);
    const validationDetails = validation.errors.map(message => `Kiểm tra dữ liệu: ${message}`);
    const allDetails = [...details, ...validationDetails].slice(0, 12);
    const suffix = parseResult.errors.length + validation.errors.length > 12 ? '\nCòn lỗi khác chưa hiển thị.' : '';
    showImportStatus(`Không nạp đề vì còn lỗi. Phát hiện ${parseResult.statistics.detected} khối; hợp lệ ${parseResult.statistics.accepted}; lỗi ${parseResult.statistics.rejected}.\n${allDetails.join('\n')}${suffix}`, 'error');
    return;
  }

  const newTitle = `${title} (${parseResult.questions.length} câu)`;
  try {
    saveCustomExamToStorage(parseResult.questions, newTitle);
  } catch (storageError) {
    showImportStatus(`Không thể lưu đề vào thiết bị. Đề hiện tại không được thay đổi. ${storageError.message}`, 'error');
    return;
  }

  questions = parseResult.questions;
  currentExamTitle = newTitle;
  showImportStatus(`Đã kiểm tra và nạp thành công ${questions.length} câu hỏi.`, 'success');
  setTimeout(() => {
    closeImportModal();
    updateExamStatusBar(true);
    restartQuiz();
  }, 700);
}

function showImportStatus(text, type) {
  const msgBox = document.getElementById("import-msg");
  msgBox.textContent = text;
  msgBox.className = `import-msg ${type}`;
}
