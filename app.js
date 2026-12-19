// Danh sách các tổ được tách ca
// - label: tên tổ hiển thị trên giao diện
// - shortLabel: tên ngắn hiển thị trên nút
// - code: mã tổ trong tên file Word xuất ra
// - storageKey: khóa localStorage lưu danh sách cán bộ
const TEAMS = {
    TV: {
        key: "TV",
        label: "Tổ Trà Vinh",
        shortLabel: "Tổ TV",
        code: "TPTV",
        storageKey: "tv_officers",
        defaultOfficers: [
            "Võ Hoàng Tuấn",
            "Nguyễn Thị Ửng",
            "Lý Thị Hồng Lài",
            "Lý Trường Giang",
            "Nguyễn Vũ Cường",
            "Nguyễn Văn Nhiệm",
            "Phạm Lê Duy",
            "Lê Hà Phương",
            "Võ Văn Việt",
            "Hà Trung Nhu",
            "La Thanh Tâm",
            "Nguyễn Văn Tân",
            "Huỳnh Tuấn Kiệt"
        ]
    },
    CT: {
        key: "CT",
        label: "Tổ Châu Thành",
        shortLabel: "Tổ CT",
        code: "CHÂU THÀNH",
        storageKey: "ct_officers",
        defaultOfficers: [
            "Mai Ngọc Hà",
            "Nguyễn Hoàng Tuấn",
            "Võ Công Sơn",
            "Huỳnh Văn Trung",
            "Phạm Thanh Bình"
        ]
    }
};
let currentTeamKey = "TV";

// Default 13 Officers of To Tra Vinh
const DEFAULT_OFFICERS = [
    "Võ Hoàng Tuấn",
    "Nguyễn Thị Ửng",
    "Lý Thị Hồng Lài",
    "Lý Trường Giang",
    "Nguyễn Vũ Cường",
    "Nguyễn Văn Nhiệm",
    "Phạm Lê Duy",
    "Lê Hà Phương",
    "Võ Văn Việt",
    "Hà Trung Nhu",
    "La Thanh Tâm",
    "Nguyễn Văn Tân",
    "Huỳnh Tuấn Kiệt"
];

function getTeam(teamKey = currentTeamKey) {
    return TEAMS[teamKey] || TEAMS.TV;
}

// Cập nhật nhân sự: đ/c Trần Minh Thắng chuyển công tác -> thay bằng đ/c Lý Trường Giang
function loadOfficersList(teamKey = currentTeamKey) {
    const team = getTeam(teamKey);
    let saved = [];
    try {
        saved = JSON.parse(localStorage.getItem(team.storageKey) || '[]');
    } catch (e) {
        saved = [];
    }
    if (!Array.isArray(saved) || saved.length === 0) return [...team.defaultOfficers];

    if (teamKey === "TV") {
        const idx = saved.indexOf("Trần Minh Thắng");
        if (idx !== -1) {
            saved[idx] = "Lý Trường Giang";
            localStorage.setItem(team.storageKey, JSON.stringify(saved));
        }
        // Cập nhật nhân sự Tổ TV trong danh sách đã lưu trên máy
        const removedFromTV = ["Nguyễn Hoàng Tuấn", "Đường Thanh Truyền", "Thạch Sô Ran Thi"];
        const addedToTV = ["La Thanh Tâm", "Nguyễn Văn Tân", "Huỳnh Tuấn Kiệt"];
        let changed = false;
        removedFromTV.forEach(name => {
            const idx = saved.indexOf(name);
            if (idx !== -1) { saved.splice(idx, 1); changed = true; }
        });
        addedToTV.forEach(name => {
            if (!saved.includes(name)) { saved.push(name); changed = true; }
        });
        if (changed) localStorage.setItem(team.storageKey, JSON.stringify(saved));
    }
    return saved;
}

// Initialize State
let officersByTeam = { TV: loadOfficersList("TV"), CT: loadOfficersList("CT") };
let officersList = officersByTeam[currentTeamKey];
let currentPdfFile = null;
let parsedSchedule = [];
let currentDocMetadata = null;

// DOM Elements
const pdfFileInput = document.getElementById('pdf-file-input');
const uploadStatusText = document.getElementById('upload-status-text');
const uploadDetailText = document.getElementById('upload-detail-text');
const btnProcess = document.getElementById('btn-process');
const statusLabel = document.getElementById('status-label');
const progressContainer = document.getElementById('progress-container');
const progressBar = document.getElementById('progress-bar');
const progressText = document.getElementById('progress-text');
const progressPct = document.getElementById('progress-pct');
const progressIndicator = document.getElementById('progress-indicator');
const resultSection = document.getElementById('result-section');
const statTotalShiftsBadge = document.getElementById('stat-total-shifts-badge');
const statDaysBadge = document.getElementById('stat-days-badge');
const btnExportDocx = document.getElementById('btn-export-docx');
const btnPrintPdf = document.getElementById('btn-print-pdf');

// Personnel Modal Elements
const modalPersonnel = document.getElementById('modal-personnel');
const btnOpenPersonnel = document.getElementById('btn-open-personnel');
const btnCloseModal = document.getElementById('btn-close-modal');
const btnSavePersonnel = document.getElementById('btn-save-personnel');
const btnAddOfficer = document.getElementById('btn-add-officer');
const inputNewOfficer = document.getElementById('input-new-officer');
const personnelTableBody = document.getElementById('personnel-table-body');
const officerCountBadge = document.getElementById('officer-count-badge');
const btnResetDefaultOfficers = document.getElementById('btn-reset-default-officers');

// Initialize Lucide Icons
if (window.lucide) {
    lucide.createIcons();
}

// Week Number and Export Filename Helpers
function getWeekNumber(date) {
    if (!date || isNaN(date.getTime())) date = new Date();
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function getWeekNumberFromDoc(docMetadata, allRuns) {
    // 1. Check title e.g. "KẾ HOẠCH CÔNG TÁC TUẦN 41" or "TUẦN 41"
    if (docMetadata && docMetadata.title) {
        const m = docMetadata.title.match(/TUẦN(?:\s+THỨ|\s+SỐ)?\s*(\d+)/i);
        if (m) return parseInt(m[1], 10);
    }

    // 2. Check all runs on page 1
    if (allRuns && allRuns.length > 0) {
        const p1Text = allRuns.filter(r => r.p === 1).map(r => r.text).join(' ');
        const m = p1Text.match(/TUẦN(?:\s+THỨ|\s+SỐ)?\s*(\d+)/i);
        if (m) return parseInt(m[1], 10);
    }

    // 3. Calculate ISO week from startDate if available
    if (docMetadata && docMetadata.startDate) {
        return getWeekNumber(docMetadata.startDate);
    }

    // 4. Default to current date ISO week
    return getWeekNumber(new Date());
}

function getExportFileName(teamKey = currentTeamKey) {
    const weekNum = (currentDocMetadata && currentDocMetadata.weekNum)
        ? currentDocMetadata.weekNum
        : getWeekNumberFromDoc(currentDocMetadata, window._lastAllRuns || []);
    return `KH TTKS TỔ ${getTeam(teamKey).code}-${weekNum}`;
}

// Print Handler (Cleans browser header/footer & Sets default file name)
if (btnPrintPdf) {
    btnPrintPdf.addEventListener('click', () => {
        const origTitle = document.title;
        document.title = currentTeamKey === 'ALL' ? `KH TTKS TỔ TPTV+CHÂU THÀNH-${getWeekNumberFromDoc(currentDocMetadata, window._lastAllRuns || [])}` : getExportFileName();
        window.print();
        setTimeout(() => {
            document.title = origTitle;
        }, 1500);
    });
}

function persistOfficers() {
    officersByTeam[currentTeamKey] = officersList;
    localStorage.setItem(getTeam().storageKey, JSON.stringify(officersList));
}

function renderPersonnelModal() {
    officerCountBadge.innerText = officersList.length;
    const modalTeamLabel = document.getElementById('modal-team-label');
    if (modalTeamLabel) modalTeamLabel.innerText = getTeam().label;
    const resetBtn = document.getElementById('btn-reset-default-officers');
    if (resetBtn) resetBtn.innerText = `Khôi phục ${getTeam().defaultOfficers.length} đ/c mặc định`;
    personnelTableBody.innerHTML = '';
    officersList.forEach((name, idx) => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition';
        tr.innerHTML = `
            <td class="py-2.5 px-3 text-center text-slate-400 font-medium">${idx + 1}</td>
            <td class="py-2.5 px-3 font-medium text-slate-800">${escapeHtml(name)}</td>
            <td class="py-2.5 px-3 text-center">
                <button onclick="removeOfficer(${idx})" class="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition">
                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>
            </td>
        `;
        personnelTableBody.appendChild(tr);
    });
    if (window.lucide) lucide.createIcons();
}

window.removeOfficer = function(idx) {
    officersList.splice(idx, 1);
    persistOfficers();
    renderPersonnelModal();
};

btnOpenPersonnel.addEventListener('click', () => {
    renderPersonnelModal();
    modalPersonnel.classList.remove('hidden');
});

btnCloseModal.addEventListener('click', () => {
    modalPersonnel.classList.add('hidden');
});

btnSavePersonnel.addEventListener('click', () => {
    persistOfficers();
    modalPersonnel.classList.add('hidden');
    if (parsedSchedule.length > 0) {
        renderScheduleTable();
    }
});

btnAddOfficer.addEventListener('click', () => {
    const val = inputNewOfficer.value.trim();
    if (val && !officersList.includes(val)) {
        officersList.push(val);
        persistOfficers();
        inputNewOfficer.value = '';
        renderPersonnelModal();
    }
});

inputNewOfficer.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        btnAddOfficer.click();
    }
});

btnResetDefaultOfficers.addEventListener('click', () => {
    const team = getTeam();
    if (confirm(`Khôi phục lại danh sách ${team.defaultOfficers.length} cán bộ mặc định của ${team.label}?`)) {
        officersList = [...team.defaultOfficers];
        persistOfficers();
        renderPersonnelModal();
    }
});

function updateTeamLabels() {
    const team = getTeam();
    const isAllTeams = currentTeamKey === 'ALL';
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.innerText = text;
    };
    const isAll = currentTeamKey === 'ALL';
    setText('btn-process-text', isAll ? 'Bắt đầu tách ca Cả 2 Tổ' : `Bắt đầu tách ca ${team.label}`);
    setText('upload-team-hint', isAllTeams ? 'cả 2 Tổ' : team.label);
    setText('header-team-name', isAllTeams ? 'cả 2 Tổ' : team.label);
    setText('officer-team-label', isAllTeams ? 'cả 2 Tổ' : team.shortLabel);
    setText('officer-count-badge', isAllTeams ? (officersByTeam.TV.length + officersByTeam.CT.length) : officersList.length);
    const statBadge = document.getElementById('stat-total-shifts-badge');
    if (statBadge) {
        const m = statBadge.innerText.match(/^Đã tách (\d+) ca/);
        statBadge.innerText = m ? `Đã tách ${m[1]} ca ${isAllTeams ? 'cả 2 Tổ' : team.label}` : `Đã tách 0 ca ${isAllTeams ? 'cả 2 Tổ' : team.label}`;
    }
    const btnOpenPersonnel = document.getElementById('btn-open-personnel');
    if (btnOpenPersonnel) btnOpenPersonnel.classList.toggle('hidden', isAllTeams);
    document.querySelectorAll('.team-switch-btn').forEach(btn => {
        const active = btn.dataset.team === currentTeamKey;
        btn.classList.toggle('bg-white', active);
        btn.classList.toggle('text-red-900', active);
        btn.classList.toggle('shadow', active);
        btn.classList.toggle('bg-white/10', !active);
        btn.classList.toggle('text-white', !active);
    });
}

// Chế độ "cả 2 Tổ": tách lần lượt từng Tổ rồi gộp để xem/xuất cả 2 file
function parseAllTeamsSchedule() {
    const all = {};
    Object.keys(TEAMS).forEach(k => {
        all[k] = parseWeeklyScheduleFromRuns(window._lastAllRuns, currentDocMetadata, k, officersByTeam[k] || TEAMS[k].defaultOfficers);
    });
    return all;
}

function renderAllTeamsView() {
    if (!window._lastAllRuns || !currentDocMetadata) return;
    window._allTeamsSchedule = parseAllTeamsSchedule();
    const wrapper = document.getElementById('documents-wrapper');
    const template = getDocSectionTemplate();
    wrapper.innerHTML = '';
    let tvCount = 0, ctCount = 0;
    Object.keys(TEAMS).forEach(k => {
        const schedule = window._allTeamsSchedule[k] || [];
        const section = template.cloneNode(true);
        section.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        const count = fillDocumentSection(section, schedule, TEAMS[k].label);
        if (k === 'TV') tvCount = count; else ctCount = count;
        wrapper.appendChild(section);
    });
    statTotalShiftsBadge.innerText = `Đã tách ${tvCount} ca Tổ Trà Vinh + ${ctCount} ca Tổ Châu Thành`;
    statDaysBadge.innerText = `Đủ 7 ngày từ Thứ Hai đến Chủ Nhật`;
    clearVerificationPanel();
    const clsPanel = document.getElementById('check-classification');
    if (clsPanel) clsPanel.innerHTML = '';
    const box = document.getElementById('check-panel');
    if (box) box.classList.add('hidden');
    renderAllClassificationPanel();
}

function switchTeam(teamKey) {
    if (teamKey !== 'ALL' && !TEAMS[teamKey]) return;
    if (teamKey === currentTeamKey) return;
    if (currentTeamKey !== 'ALL') persistOfficers();
    currentTeamKey = teamKey;
    officersList = officersByTeam[currentTeamKey] || officersByTeam.TV;
    updateTeamLabels();
    renderPersonnelModal();
    document.getElementById('btn-export-docx').classList.toggle('hidden', teamKey === 'ALL');
    if (window._lastAllRuns && currentDocMetadata) {
        if (teamKey === 'ALL') renderAllTeamsView();
        else {
            parsedSchedule = parseWeeklyScheduleFromRuns(window._lastAllRuns, currentDocMetadata);
            renderScheduleTable();
        }
    }
}

document.querySelectorAll('.team-switch-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTeam(btn.dataset.team || 'ALL'));
});

// Trạng thái nút / nhãn ban đầu theo Tổ đang chọn
updateTeamLabels();

function handleSelectedFile(file) {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
        alert("Vui lòng chọn hoặc kéo thả file có định dạng PDF (.pdf)!");
        return;
    }

    currentPdfFile = file;
    uploadStatusText.innerText = `Đã chọn: ${file.name}`;
    uploadDetailText.innerText = `Kích thước: ${(file.size / (1024 * 1024)).toFixed(2)} MB - Sẵn sàng tách ca`;
    btnProcess.disabled = false;
    statusLabel.innerText = "Đã nạp file PDF";

    // Auto-process for convenience
    btnProcess.click();
}

pdfFileInput.addEventListener('click', () => {
    pdfFileInput.value = '';
});

pdfFileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
        handleSelectedFile(file);
    }
});

// Dropzone Drag & Drop Support
const dropZone = document.querySelector('label[for="pdf-file-input"]');
if (dropZone) {
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.add('border-red-600', 'bg-red-50/50');
        });
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.remove('border-red-600', 'bg-red-50/50');
        });
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const file = dt && dt.files && dt.files[0];
        if (file) {
            handleSelectedFile(file);
        }
    });
}


function extractPageItemsFromOperatorList(opList, pageNum, OPS) {
    const items = [];
    let fontSize = 0;
    let tm = [1, 0, 0, 1, 0, 0];
    let charSpace = 0;
    const stateStack = [];

    const fnArr = opList.fnArray;
    const argArr = opList.argsArray;
    for (let i = 0; i < fnArr.length; i++) {
        const fn = fnArr[i];
        const args = argArr[i];
        if (fn === OPS.save) {
            stateStack.push({ charSpace });
        } else if (fn === OPS.restore) {
            const st = stateStack.pop();
            if (st) charSpace = st.charSpace;
        } else if (fn === OPS.setFont) {
            fontSize = args[1];
        } else if (fn === OPS.setTextMatrix) {
            tm = args;
        } else if (fn === OPS.setCharSpacing) {
            charSpace = args[0];
        } else if (fn === OPS.showText) {
            const seq = args[0];
            let text = '';
            let totalW = 0;
            let nGlyphs = 0;
            for (let k = 0; k < seq.length; k++) {
                const el = seq[k];
                if (el && typeof el === 'object') {
                    text += (el.unicode != null ? el.unicode : '');
                    totalW += (el.width || 0) * fontSize / 1000;
                    nGlyphs += 1;
                } else if (typeof el === 'number') {
                    totalW -= el * fontSize / 1000;
                }
            }
            totalW += charSpace * nGlyphs;
            const rawT = text.normalize('NFC');
            if (!rawT) continue;
            const x = tm[4];
            const y = tm[5];
            if (rawT.trim()) {
                const lead = rawT.length - rawT.trimStart().length;
                const ex = lead ? x + lead * charSpace : x;
                items.push({
                    text: rawT,
                    x: ex,
                    y: y,
                    w: totalW,
                    p: pageNum,
                    col: getColumnIndex(ex),
                    h: fontSize
                });
            } else {
                items.push({
                    text: ' ',
                    x: x,
                    y: y,
                    w: totalW,
                    p: pageNum,
                    col: getColumnIndex(x),
                    h: fontSize,
                    isSpace: true
                });
            }
        }
    }
    items.sort((a, b) => {
        if (a.y !== b.y) return b.y - a.y;
        return a.x - b.x;
    });
    return items;
}

async function extractAllRunsFromPdf(fileData, onProgress) {
    const pdf = await pdfjsLib.getDocument({ data: fileData }).promise;
    const totalPages = pdf.numPages;
    const OPS = pdfjsLib.OPS;
    const allRuns = [];
    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        if (onProgress) onProgress(pageNum, totalPages);
        const page = await pdf.getPage(pageNum);
        const opList = await page.getOperatorList();
        const items = extractPageItemsFromOperatorList(opList, pageNum, OPS);
        allRuns.push(...items);
    }
    return { allRuns, totalPages };
}

if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

btnProcess.addEventListener('click', async () => {
    if (!currentPdfFile) return;

    btnProcess.disabled = true;
    progressContainer.classList.remove('hidden');
    progressIndicator.classList.remove('hidden');
    statusLabel.innerText = "Đang xử lý...";

    try {
        const fileData = await currentPdfFile.arrayBuffer();
        const { allRuns } = await extractAllRunsFromPdf(fileData, (pageNum, totalPages) => {
            const pct = Math.round((pageNum / totalPages) * 70);
            progressBar.style.width = `${pct}%`;
            progressPct.innerText = `${pct}%`;
            progressText.innerText = `Đang đọc trang ${pageNum} / ${totalPages}...`;
        });

        progressText.innerText = `Đang trích xuất thông tin Kế hoạch và tách ca ${getTeam().label}...`;
        progressBar.style.width = `85%`;
        progressPct.innerText = `85%`;

        window._lastAllRuns = allRuns;
        window._lastVerificationByTeam = {};
        clearVerificationPanel();
        currentDocMetadata = extractDocMetadata(allRuns);
        currentDocMetadata.weekNum = getWeekNumberFromDoc(currentDocMetadata, allRuns);
        if (currentTeamKey === 'ALL') {
            parsedSchedule = []; // sẽ render trong setTimeout sau khi renderAllTeamsView
        } else {
            parsedSchedule = parseWeeklyScheduleFromRuns(allRuns, currentDocMetadata);
        }

        progressBar.style.width = `100%`;
        progressPct.innerText = `100%`;
        progressText.innerText = "Hoàn tất!";

        setTimeout(() => {
            progressContainer.classList.add('hidden');
            progressIndicator.classList.add('hidden');
            resultSection.classList.remove('hidden');
            statusLabel.innerText = "Đã tách xong";
            btnProcess.disabled = false;
            if (currentTeamKey === 'ALL') {
                renderAllTeamsView();
                const box = document.getElementById('check-panel');
                if (box && (currentDocMetadata.warnings || []).length > 0) box.classList.remove('hidden');
                renderAllClassificationPanel();
            } else {
                renderScheduleTable();
            }
        }, 300);

    } catch (err) {
        console.error(err);
        alert("Có lỗi khi xử lý file PDF: " + err.message);
        btnProcess.disabled = false;
        progressContainer.classList.add('hidden');
        progressIndicator.classList.add('hidden');
        statusLabel.innerText = "Lỗi xử lý";
    }
});

function getColumnIndex(x) {
    if (x < 100) return 1;
    if (x < 230) return 2;
    if (x < 330) return 3;
    if (x < 475) return 4;
    if (x < 610) return 5;
    return 6;
}

// Số mét chỉ số trên (cỡ chữ ~7pt) được PDF trả về thành run riêng, cao hơn dòng nền ~4pt.
function isEmptySpace(r) {
    return !!(r && (r.isSpace || ((r.h === 0 || r.h == null) && !String(r.text || '').trim())));
}

function isSupRun(r) {
    return !!(r && !isEmptySpace(r) && r.h != null && r.h > 0 && r.h <= 8.5);
}

// Ghép các run cùng trang thành dòng (dung sai y = yTol), gắn run chỉ số trên vào dòng nền tương ứng.
// Trả về [{p, y, runs}] — dòng nền trước, sau đó mới tới số chỉ số trên được gắn vào.
function buildLines(runs, yTol = 2.0) {
    if (!runs || runs.length === 0) return [];
    const byPage = {};
    runs.forEach(r => {
        if (!byPage[r.p]) byPage[r.p] = [];
        byPage[r.p].push(r);
    });
    const lines = [];
    Object.keys(byPage).map(Number).sort((a, b) => a - b).forEach(pNum => {
        const rs = byPage[pNum].map(r => isEmptySpace(r) ? Object.assign({}, r, { isSpace: true, text: ' ' }) : r);
        const base = rs.filter(r => !isSupRun(r));
        const sups = rs.filter(r => isSupRun(r));
        base.sort((a, b) => {
            if (a.y !== b.y) return b.y - a.y;
            return a.x - b.x;
        });
        const pLines = [];
        base.forEach(r => {
            const last = pLines[pLines.length - 1];
            if (last && Math.abs(last.y - r.y) <= yTol) {
                last.runs.push(r);
            } else {
                pLines.push({ p: pNum, y: r.y, runs: [r] });
            }
        });
        sups.forEach(sp => {
            const cands = pLines.filter(l => (sp.y - l.y) >= 1.2 && (sp.y - l.y) <= 6.0);
            if (cands.length) {
                let tgt = cands[0];
                cands.forEach(l => {
                    if (Math.abs(sp.y - l.y - 4.0) <= Math.abs(sp.y - tgt.y - 4.0)) tgt = l;
                });
                tgt.runs.push(Object.assign({}, sp, { _sup: true }));
            } else {
                pLines.push({ p: pNum, y: sp.y, runs: [Object.assign({}, sp, { _sup: true })] });
            }
        });
        pLines.sort((a, b) => b.y - a.y);
        lines.push(...pLines);
    });
    return lines;
}

// Ghép các mảnh chữ theo thứ tự x: số chỉ số trên (+NNN) dán liền vào số đứng trước;
// chèn dấu cách khi khoảng hở x >= 1.2pt hoặc mảnh có sẵn dấu cách.
function joinRunsWithSpaces(lineRuns) {
    if (!lineRuns || lineRuns.length === 0) return '';
    const rs = lineRuns.slice().sort((a, b) => {
        if (a.x !== b.x) return a.x - b.x;
        return a.y - b.y;
    });
    let txt = '';
    let prev = null;      // run ngay trước (kể cả run khoảng trắng)
    let lastReal = null;  // run chữ thật gần nhất
    for (let i = 0; i < rs.length; i++) {
        const r = rs[i];
        const t = r.text || '';
        if (r._sup) {
            const supT = t.replace(/\s+/g, '');
            txt = (lastReal === null ? supT : txt.replace(/\s+$/, '') + supT);
            prev = r; lastReal = r;
            continue;
        }
        if (r.isSpace) {
            if (txt && !txt.endsWith(' ')) txt += ' ';
            prev = r;
            continue;
        }
        if (lastReal === null) {
            txt += t;
        } else if (prev !== lastReal) {
            // có run khoảng trắng ngay trước
            if (!txt.endsWith(' ')) txt += ' ';
            if (t.startsWith(' ')) txt += t.slice(1); else txt += t;
        } else if (lastReal._sup) {
            const first = t.slice(0, 1);
            txt += (/\p{L}/u.test(first) ? ' ' : '') + t;
        } else if (t.startsWith(' ')) {
            txt += t;
        } else {
            const gap = r.x - (lastReal.x + (lastReal.w || 0));
            if (gap >= 1.2) txt += ' ' + t;
            else txt += t;
        }
        lastReal = r; prev = r;
    }
    return txt.replace(/[ \t]+/g, ' ').trim();
}

function groupRunsToLines(runs) {
    if (!runs || runs.length === 0) return [];
    const lines = buildLines(runs, 2.0).map(l => joinRunsWithSpaces(l.runs));
    return cleanCellLines(lines);
}

// Ghép theo hàng ngang trên toàn trang (trang 1, trang ký): các đoạn cách nhau >= segGap được tách riêng.
function groupRunsToRows(runs, yTol = 2.0, segGap = 30.0) {
    const rows = [];
    buildLines(runs, yTol).forEach(l => {
        const rs = (l.runs || []).slice().sort((a, b) => a.x - b.x);
        const segments = [];
        const segXs = [];
        let cur = [];
        let prev = null;
        const flush = () => {
            if (!cur.length) return;
            const sg = joinRunsWithSpaces(cur);
            if (sg.trim()) {
                segments.push(sg.trim());
                segXs.push(cur[0].x || 0);
            }
            cur = [];
        };
        rs.forEach(r => {
            if (prev !== null && !r._sup && !prev._sup) {
                const gap = r.x - (prev.x + (prev.w || 0));
                if (gap >= segGap) flush();
            }
            cur.push(r);
            prev = r;
        });
        flush();
        if (segments.length) rows.push({ p: l.p, y: l.y, segments, segXs, text: segments.join(' ') });
    });
    return rows;
}

function splitGluedVietnameseWords(text) {
    if (!text) return "";
    let t = text;

    const replacements = [
        [/Cácbiểumẫutheothôngtư/gi, 'Các biểu mẫu theo Thông tư '],
        [/CácbiểumẫutheoNghịđịnh/gi, 'Các biểu mẫu theo Nghị định '],
        [/Cácbiểumẫu/gi, 'Các biểu mẫu '],
        [/biểumẫutheothôngtư/gi, 'biểu mẫu theo Thông tư '],
        [/biểumẫutheoNghịđịnh/gi, 'biểu mẫu theo Nghị định '],
        [/biểumẫu/gi, 'biểu mẫu '],
        [/theothôngtư/gi, 'theo Thông tư '],
        [/theoNghịđịnh/gi, 'theo Nghị định '],
        [/thôngtư(\d+)/gi, 'Thông tư $1'],
        [/Nghịđịnh(\d+)/gi, 'Nghị định $1'],
        [/BCAngày/gi, 'BCA ngày '],
        [/CPngày/gi, 'CP ngày '],
        [/vềĐTGLTNGT/gi, 'về ĐTGQTNGT'],
        [/vềĐTGQTNGT/gi, 'về ĐTGQTNGT'],
        [/củaChínhphủ/gi, 'của Chính phủ'],
        [/Chínhphủ/gi, 'Chính phủ'],
        [/c��aChính/gi, 'của Chính'],
        [/sửađổi,bổsung/gi, 'sửa đổi, bổ sung'],
        [/sửađổi,bổ/gi, 'sửa đổi, bổ '],
        [/bổsung/gi, 'bổ sung'],
        [/Va\s*ly\s*KNHT/gi, 'Va ly KNHT'],

        [/Motorolaseri/gi, 'Motorola seri: '],
        [/Motorolasêri/gi, 'Motorola seri: '],
        [/Audaxseri/gi, 'Audax seri: '],
        [/Audaxsêri/gi, 'Audax seri: '],
        [/Lifelocseri/gi, 'Lifeloc seri: '],
        [/ProdigyII/gi, 'Prodigy II'],
        [/Prodigy2S/gi, 'Prodigy 2S'],
        [/PRODIGY2S/gi, 'PRODIGY 2S'],
        [/PRODIGYII/gi, 'PRODIGY II'],
        [/Máyđonồngđộcồn/gi, 'Máy đo nồng độ cồn '],
        [/đonồngđộcồn/gi, 'đo nồng độ cồn '],
        [/nồngđộcồn/gi, 'nồng độ cồn'],
        [/súngbắnđạncaosu/gi, 'súng bắn đạn cao su '],
        [/súngbắnđạncao/gi, 'súng bắn đạn cao '],
        [/súngbắnđạn/gi, 'súng bắn đạn '],
        [/bắnđạncaosu/gi, 'bắn đạn cao su '],
        [/bắnđạncao/gi, 'bắn đạn cao '],
        [/đạncaosu/gi, 'đạn cao su'],
        [/khóasố8/gi, 'khóa số 8'],
        [/khóasố/gi, 'khóa số '],
        [/khóa8/gi, 'khóa số 8'],
        [/Gậychỉhuygiaothông/gi, 'Gậy chỉ huy giao thông'],
        [/Gậychỉhuy/gi, 'Gậy chỉ huy '],
        [/chỉhuygiaothông/gi, 'chỉ huy giao thông'],
        [/giaothông/gi, 'giao thông'],
        [/cọctiêuhìnhchópnón/gi, 'cọc tiêu hình chóp nón'],
        [/cọctiêu/gi, 'cọc tiêu '],
        [/hìnhchópnón/gi, 'hình chóp nón'],
        [/đènchiếusáng/gi, 'đèn chiếu sáng'],
        [/chiếusáng/gi, 'chiếu sáng'],
        [/điềukiệncầnthiết/gi, 'điều kiện cần thiết '],
        [/điềukiện/gi, 'điều kiện '],
        [/cầnthiếtkhác/gi, 'cần thiết khác '],
        [/theoquyđịnh/gi, 'theo quy định'],
        [/quyđịnh/gi, 'quy định'],
        [/Cânkiểmtratảitrọng/gi, 'Cân kiểm tra tải trọng '],
        [/kiểmtratảitrọng/gi, 'kiểm tra tải trọng '],
        [/tảitrọng/gi, 'tải trọng'],
        [/Máyđotốcđộ/gi, 'Máy đo tốc độ '],
        [/đotốcđộ/gi, 'đo tốc độ '],
        [/SpeedLidar/gi, 'Speed Lidar '],
        [/Máycamera/gi, 'Máy camera '],
        [/Thẻnhớ/gi, 'Thẻ nhớ '],
        [/Thẻnhớngoài/gi, 'Thẻ nhớ ngoài '],
        [/MáyquaySony/gi, 'Máy quay Sony '],
        [/Máyquay/gi, 'Máy quay '],

        [/Tuầntra,kiểmsoátcơđộng/gi, 'Tuần tra, kiểm soát cơ động'],
        [/Tuầntra,kiểmsoát/gi, 'Tuần tra, kiểm soát '],
        [/kiểmsoátcơđộng/gi, 'kiểm soát cơ động'],
        [/cơđộng/gi, 'cơ động'],
        [/Kiểmsoáttại01điểm/gi, 'Kiểm soát tại 01 điểm '],
        [/Kiểmsoáttạimộtđiểm/gi, 'Kiểm soát tại một điểm '],
        [/trênđườnggiaothông/gi, 'trên đường giao thông'],
        [/đườnggiaothông/gi, 'đường giao thông'],
        [/Đốitượngkiểmsoát,xửlý/gi, 'Đối tượng kiểm soát, xử lý'],
        [/Đốitượngcầntậptrung/gi, 'Đối tượng cần tập trung '],
        [/Đốitượng/gi, 'Đối tượng '],
        [/kiểmsoát,xửlý/gi, 'kiểm soát, xử lý'],
        [/Người\s*tham\s*gia\s*giao\s*thông\s*đường\s*bộ/gi, 'Người tham gia giao thông đường bộ'],
        [/Ngườivàphươngtiện/gi, 'Người và phương tiện '],
        [/Hànhviviphạmkiểmsoát,xửlýtheochuyênđềgồm/gi, 'Hành vi vi phạm kiểm soát, xử lý theo chuyên đề gồm:'],
        [/Hànhviviphạmkiểmsoát,xửlý/gi, 'Hành vi vi phạm kiểm soát, xử lý'],
        [/Hànhviviphạm/gi, 'Hành vi vi phạm '],
        [/theochuyênđềgồm/gi, 'theo chuyên đề gồm: '],
        [/Chuyênđềxeba,bốnbánh/gi, 'Chuyên đề xe ba, bốn bánh '],
        [/tựsảnxuất,lắpráp/gi, 'tự sản xuất, lắp ráp '],
        [/xemôtô,xegắnmáy/gi, 'xe mô tô, xe gắn máy '],
        [/xekinhdoanhvậntải/gi, 'xe kinh doanh vận tải'],
        [/kinhdoanhvậntải/gi, 'kinh doanh vận tải'],
        [/Láixekinhdoanhvậntải/gi, 'Lái xe kinh doanh vận tải '],
        [/Chuyênđềhọcsinh/gi, 'Chuyên đề học sinh'],
        [/Chuyênđềchởhàngquátảitrọng,quákhổgiớihạn/gi, 'Chuyên đề chở hàng quá tải trọng, quá khổ giới hạn'],
        [/Chuyênđềnồngđộcồn/gi, 'Chuyên đề nồng độ cồn'],
        [/chuyểnhướngkhôngquansát/gi, 'chuyển hướng không quan sát'],
        [/đikhôngđúngphầnđường/gi, 'đi không đúng phần đường'],
        [/viphạmtốcđộ/gi, 'vi phạm tốc độ'],
        [/Phòngchốngđuaxetráiphép/gi, 'Phòng chống đua xe trái phép'],
        [/đuaxetráiphép/gi, 'đua xe trái phép'],
        [/Tuyêntruyền,điềutra,giảiquyếttainạngiaothông/gi, 'Tuyên truyền, điều tra, giải quyết tai nạn giao thông'],
        [/Tuyêntruyền,điềutra/gi, 'Tuyên truyền, điều tra'],
        [/giảiquyếttainạngiaothông/gi, 'giải quyết tai nạn giao thông'],
        [/độngkết\s*hợp/gi, 'động kết hợp'],
        [/độngkết/gi, 'động kết '],
        [/kếthợpvới/gi, 'kết hợp với '],
        [/kếthợp/gi, 'kết hợp '],
        [/hợpvới/gi, 'hợp với '],
        [/tạimộtđiểm/gi, 'tại một điểm '],
        [/mộtđiểm/gi, 'một điểm '],
        [/trênđườnggiaothông/gi, 'trên đường giao thông'],
        [/trênđường/gi, 'trên đường '],
        [/đườnggiaothông/gi, 'đường giao thông'],
        [/giaothông/gi, 'giao thông'],
        [/VĩnhLong/gi, 'Vĩnh Long'],
        [/TràVinh/gi, 'Trà Vinh'],
        [/NguyệtHóa/gi, 'Nguyệt Hóa'],
        [/HoàThuận/gi, 'Hoà Thuận'],
        [/LongĐức/gi, 'Long Đức'],
        [/1\.Tuầntra/gi, '1. Tuần tra'],
        [/1\.\s*Tuầntra/gi, '1. Tuần tra'],
        [/2\.Kiểmsoát/gi, '2. Kiểm soát'],
        [/2\.\s*Kiểmsoát/gi, '2. Kiểm soát'],
        [/-Tuyến:QL/gi, '- Tuyến: QL'],
        [/-Tuyến:/gi, '- Tuyến: '],
        [/-Thời gian:/gi, '- Thời gian: '],
        [/-Thờigian:/gi, '- Thời gian: '],
        [/-Hành vi/gi, '- Hành vi'],
        [/xử lýtheo/gi, 'xử lý theo'],
        [/xửlýtheo/gi, 'xử lý theo'],
        [/chuyên đề gồm:\s*:/gi, 'chuyên đề gồm:'],
        [/chuyên đề gồm: :/gi, 'chuyên đề gồm:'],
        [/Viphạmnồng độ cồn/gi, 'Vi phạm nồng độ cồn'],
        [/\(1\)\s*Viphạm/gi, '(1) Vi phạm '],
        [/\(1\)\s*Vi\s*phạm\s*nồng\s*độ\s*cồn\s*,\s*matúy/gi, '(1) Vi phạm nồng độ cồn, ma túy'],
        [/,matúy/gi, ', ma túy'],
        [/máykèotheoxekhác/gi, 'máy kéo theo xe khác'],
        [/máykèotheo/gi, 'máy kéo theo '],
        [/kèotheoxekhác/gi, 'kéo theo xe khác'],
        [/,vậtkhác/gi, ', vật khác'],
        [/\(3\)\s*Chuyênđề/gi, '(3) Chuyên đề '],
        [/\(4\)\s*Chuyênđề/gi, '(4) Chuyên đề '],
        [/\(5\)\s*Viphạm/gi, '(5) Vi phạm '],
        [/\(5\)\s*Vi\s*phạm/gi, '(5) Vi phạm '],
        [/-Phương tiện/gi, '- Phương tiện'],
        [/-Phươngtiện/gi, '- Phương tiện'],
        [/-Vũkhí/gi, '- Vũ khí'],
        [/-Vũ khí,công/gi, '- Vũ khí, công'],
        [/23\/12\/2021của/gi, '23/12/2021 của'],
        [/-Các biểu mẫu/gi, '- Các biểu mẫu'],
        [/-Cácbiểumẫu/gi, '- Các biểu mẫu'],
        [/HoàngTuấn/gi, 'Hoàng Tuấn'],
        [/VõHoàng/gi, 'Võ Hoàng'],
        [/ThạchSô/gi, 'Thạch Sô'],
        [/RanThi/gi, 'Ran Thi'],
        [/ThịỬng/gi, 'Thị Ửng'],
        [/HồngLài/gi, 'Hồng Lài'],
        [/MinhThắng/gi, 'Minh Thắng'],
        [/VũCường/gi, 'Vũ Cường'],
        [/VănNhiệm/gi, 'Văn Nhiệm'],
        [/LêDuy/gi, 'Lê Duy'],
        [/HàPhương/gi, 'Hà Phương'],
        [/VănViệt/gi, 'Văn Việt'],
        [/TrungNhu/gi, 'Trung Nhu'],
        [/ThanhTruyền/gi, 'Thanh Truyền'],
        [/theokhoản1Điều19/gi, 'theo khoản 1 Điều 19 '],
        [/Thôngtư73\/2024\/TT-BCAngày15\/11\/2024/gi, 'Thông tư 73/2024/TT-BCA ngày 15/11/2024']
    ];

    replacements.forEach(([pat, rep]) => {
        t = t.replace(pat, rep);
    });

    t = t.replace(/[ \t]+/g, ' ');
    return t.trim();
}

function cleanCellLines(lines) {
    if (!lines || lines.length === 0) return [];
    // Tiêu đề "Tổ 20" đôi khi bị cắt thành dòng "Tổ 2" + dòng "0"
    lines = lines.slice();
    for (let k = 0; k < lines.length - 1; k++) {
        if (/^Tổ\s*\d$/.test(lines[k].trim()) && /^\d$/.test(lines[k + 1].trim())) {
            lines[k] = lines[k].trim() + lines[k + 1].trim();
            lines[k + 1] = '';
        }
    }
    let raw = lines.join('\n');

    // Fix and unify all combined headings FIRST (including all variants with colons, newlines, duplicate bullets)
    const combPattern = /(?:\*|\b1\.)?\s*Tuần\s*tra,\s*kiểm\s*soát\s*cơ\s*động:?\s*(?:\r?\n|\s)*(?:kết\s*hợp\s*với|hợp\s*với):?\s*(?:\r?\n|\s)*(?:\*|\b2\.)?\s*[Kk]iểm\s*soát\s*tại\s*(?:một|01)\s*điểm\s*(?:\r?\n|\s)*trên\s*đường\s*giao\s*thông:?/gi;
    raw = raw.replace(combPattern, '* Tuần tra, kiểm soát cơ động kết hợp với kiểm soát tại một điểm trên đường giao thông:');

    raw = raw.replace(/\*?\s*Tuần\s*tra,\s*kiểm\s*soát\s*công\s*khai:?\s*(?:\r?\n|\s)*(?:kết\s*hợp\s*với|hợp\s*với):?\s*(?:\r?\n|\s)*\*?\s*(?:hoá|hóa)\s*trang:?/gi, '* Tuần tra, kiểm soát công khai kết hợp với hoá trang:');

    // Separate multiple headers or sub-items onto new lines
    raw = raw.replace(/([^\n])\s*(\*\s*Tuần tra|\b1\.\s*Tuần tra|\b2\.\s*Kiểm soát|\*\s*Kiểm soát)/gi, '$1\n$2');
    raw = raw.replace(/([^\n])\s*(-\s*Tuyến:|-\s*Thời gian:|-\s*Đối tượng:|-\s*Nhiệm vụ:)/gi, '$1\n$2');

    // Re-verify combined heading after line separation
    raw = raw.replace(combPattern, '* Tuần tra, kiểm soát cơ động kết hợp với kiểm soát tại một điểm trên đường giao thông:');
    raw = raw.replace(/\*?\s*Tuần\s*tra,\s*kiểm\s*soát\s*công\s*khai:?\s*(?:\r?\n|\s)*(?:kết\s*hợp\s*với|hợp\s*với):?\s*(?:\r?\n|\s)*\*?\s*(?:hoá|hóa)\s*trang:?/gi, '* Tuần tra, kiểm soát công khai kết hợp với hoá trang:');

    const clean = [];
    const linesArr = raw.split('\n');
    for (let i = 0; i < linesArr.length; i++) {
        let l = linesArr[i].trim();
        if (!l) continue;

        // Merge split combined heading lines if any were separated across lines
        if (clean.length > 0 && /Tuần\s*tra,\s*kiểm\s*soát\s*cơ\s*động.*kết\s*hợp\s*với:?$/i.test(clean[clean.length - 1]) && /^\*?\s*Kiểm\s*soát\s*tại\s*một\s*điểm\s*trên\s*đường\s*giao\s*thông/i.test(l)) {
            clean[clean.length - 1] = '* Tuần tra, kiểm soát cơ động kết hợp với kiểm soát tại một điểm trên đường giao thông:';
            continue;
        }

        if (clean.length > 0 && /Tuần\s*tra,\s*kiểm\s*soát\s*công\s*khai.*kết\s*hợp\s*với:?$/i.test(clean[clean.length - 1]) && /^\*?\s*(?:hoá|hóa)\s*trang:?/i.test(l)) {
            clean[clean.length - 1] = '* Tuần tra, kiểm soát công khai kết hợp với hoá trang:';
            continue;
        }

        l = l.replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '');
        l = l.replace(/Vơ Hoàng Tuấn/g, 'Võ Hoàng Tuấn');
        l = l.replace(/Pḥng/g, 'Phòng');
        l = l.replace(/Chìóýn đề/g, 'Chuyên đề');
        l = l.replace(/Chuyên đề l ái/g, 'Chuyên đề lái');
        l = l.replace(/nồn g độ/g, 'nồng độ');
        l = l.replace(/tỉnhVĩnh/g, 'tỉnh Vĩnh');
        l = l.replace(/Tổ 1 7/g, 'Tổ 17');
        l = l.replace(/\bTổ\s+(\d)\s+(\d)\b/g, 'Tổ $1$2');
        l = l.replace(/\b(\d{2})\s+([A-Z]\d?)\b/g, '$1$2');
        l = l.replace(/(\d+)\s+h(\d+)/gi, '$1h$2');
        l = l.replace(/họp với/g, 'hợp với');

        // Repair split words caused by PDF kerning
        l = l.replace(/\bTu\s+ần\b/gi, 'Tuần');
        l = l.replace(/\*\s*Tu\s+ần\b/gi, '* Tuần');
        l = l.replace(/\bki\s+ểm\b/gi, 'kiểm');
        l = l.replace(/\bso\s+át\b/gi, 'soát');
        l = l.replace(/\bc\s+ơ\b/gi, 'cơ');
        l = l.replace(/\bđ\s+ộng\b/gi, 'động');
        l = l.replace(/\bk\s+ết\b/gi, 'kết');
        l = l.replace(/\bh\s+ợp\b/gi, 'hợp');
        l = l.replace(/\bt\s+ại\b/gi, 'tại');
        l = l.replace(/\bđ\s+iểm\b/gi, 'điểm');
        l = l.replace(/\bđ\s+ường\b/gi, 'đường');
        l = l.replace(/\bth\s+ông\b/gi, 'thông');
        l = l.replace(/\bph\s+ương\b/gi, 'phương');
        l = l.replace(/\bti\s+ện\b/gi, 'tiện');
        l = l.replace(/\bchuy\s+ên\b/gi, 'chuyên');
        l = l.replace(/\bđ\s+ề\b/gi, 'đề');
        l = l.replace(/\bh\s+ành\b/gi, 'hành');
        l = l.replace(/\bvi\s+ph\s+ạm\b/gi, 'vi phạm');
        l = l.replace(/\bđ\s+ối\b/gi, 'đối');
        l = l.replace(/\bt\s+ượng\b/gi, 'tượng');

        // Fix officer spacing
        l = l.replace(/Đ\s*\/\s*c\s*/g, 'Đ/c ');
        l = l.replace(/Đ\/c\s*([A-Za-zÀ-ỹ]+)/g, 'Đ/c $1');
        l = l.replace(/(\d{2}h\d{2})\s*-\s*(\d{2}h\d{2})/g, '$1 - $2');
        l = l.replace(/(\d{2}h\d{2})-(\d{2}h\d{2})/g, '$1 - $2');

        // Fix roles if alone
        if (l === 'trưởng') l = 'Tổ trưởng';
        if (l === 'viên') l = 'Tổ viên';
        if (l === 'phó') l = 'Tổ phó';

        // Apply word splitter
        l = splitGluedVietnameseWords(l);

        clean.push(l);
    }

    return mergeOfficerFragments(clean);
}

// Dòng cán bộ ở cột 2 đôi khi bị PDF cắt thành nhiều mảnh rời: '1.' | 'Đ/c' | 'Tên'.
// Mỗi mảnh thành một dòng riêng nên chỉ mảnh chứa "Đ/c" được in đậm, tên bị mất đậm.
const ROLE_ONLY_RE = /^(?:Tổ\s+)?(?:trưởng|viên|phó)$/i;
const OFFICER_FRAG_RE = /^(?:\d+|\.|Đ\s*\/\s*c|\d+\s*\.|\d+\s*\.\s*Đ\s*\/\s*c|\.\s*Đ\s*\/\s*c)$/;

function mergeOfficerFragments(lines) {
    const out = [];
    let i = 0;
    while (i < lines.length) {
        const l = (lines[i] || '').trim();
        // 'Tổ' + 'trưởng' bị tách rời
        if (l === 'Tổ' && i + 1 < lines.length && /^(?:trưởng|viên|phó)$/i.test((lines[i + 1] || '').trim())) {
            out.push('Tổ ' + lines[i + 1].trim());
            i += 2;
            continue;
        }
        // Gom các mảnh số thứ tự / "Đ/c" đứng liền nhau
        if (OFFICER_FRAG_RE.test(l)) {
            const parts = [l];
            i++;
            while (i < lines.length && OFFICER_FRAG_RE.test((lines[i] || '').trim()) && parts.length < 3) {
                parts.push(lines[i].trim());
                i++;
            }
            let head = parts.join(' ').replace(/\s+\./g, '.');
            const mm = head.match(/^(\d+)\s*\.?\s*(Đ\s*\/\s*c)?$/);
            if (mm) head = (mm[1] ? mm[1] + '. ' : '') + (mm[2] ? 'Đ/c' : '');
            head = head.trim();
            // Gắn tên đi ngay sau, trừ khi đó là dòng vai trò
            if (i < lines.length && !ROLE_ONLY_RE.test((lines[i] || '').trim())) {
                out.push((head + ' ' + lines[i].trim()).trim());
                i++;
            } else {
                out.push(head);
            }
            continue;
        }
        out.push(l);
        i++;
    }
    return out;
}

function cleanMetaText(t) {
    t = String(t || '').replace(/\\\\/g, '').replace(/\s+/g, ' ').trim();
    t = splitGluedVietnameseWords(t);
    t = t.replace(/Pḥng/g, 'Phòng').replace(/Pḥng/g, 'Phòng');
    t = t.replace(/\s+([,.;:])/g, '$1').replace(/([(\[])\s+/g, '$1').replace(/\s+(\))/g, ')');
    return t.trim();
}

function extractDocMetadata(allRuns) {
    const meta = {
        agencyDept: "",
        agencyTeam: "",
        headerDate: "",
        title: "",
        dateRange: "",
        formCode: "",
        formNote: "",
        introText: "",
        section2Text: "",
        signerDoiTruong: "",
        signerLanhDao: "",
        signerDoiTruongTitle: "",
        signerLanhDaoTitle: "",
        section2Heading: "",
        noiNhan: "",
        startDate: null,
        endDate: null,
        warnings: []
    };

    if (!allRuns || allRuns.length === 0) return meta;

    const p1Runs = allRuns.filter(r => r.p === 1);
    const p1Rows = groupRunsToRows(p1Runs);
    const p1Lines = p1Rows.map(r => r.text);
    const p1FullText = p1Lines.join(' ');

    // 0. Mẫu số & Kèm theo Thông tư (nguyên văn từ trang 1)
    const formText = cleanMetaText(p1Rows.filter(r => r.y >= 480).map(r => r.text).join(' '));
    let fm = formText.match(/Mẫu số\s*([0-9A-Za-zÀ-ỹ]+(?:\s*\/\s*[0-9A-Za-zÀ-ỹ]+)?)/);
    if (fm) meta.formCode = fm[0].replace(/\s*\/\s*/g, '/').trim();
    let fn = formText.match(/\((Kèm theo Thông tư.*?)\)\s*$/);
    if (!fn) fn = formText.match(/(Kèm theo Thông tư.*)/);
    if (fn) meta.formNote = fn[0].startsWith('(') ? fn[0].trim() : '(' + fn[0].replace(/^\(/, '').replace(/\)+$/, '').trim() + ')';

    // 0b. Cơ quan / đơn vị (góc trên trái trang 1)
    let hdRow = p1Rows.find(r => /ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}/i.test(r.text));
    const band = p1Rows.filter(r => (hdRow ? r.y > hdRow.y : true) && r.y < 480).sort((a, b) => b.y - a.y);
    const agencySegs = [];
    band.forEach(r => {
        (r.segments || []).forEach((sg, idx) => {
            const sx = (r.segXs || [])[idx] || 0;
            if (sx < 330 && !/CỘNG\s*HÒA|Độc\s*lập|Mẫu\s*số|Kèm\s*theo/i.test(sg)) agencySegs.push(sg.trim());
        });
    });
    if (agencySegs.length >= 1) meta.agencyDept = cleanMetaText(agencySegs[0]);
    if (agencySegs.length >= 2) meta.agencyTeam = cleanMetaText(agencySegs[1]);

    // 1. Header date
    let foundHeaderDate = "";
    for (const line of p1Lines) {
        const m = line.match(/([A-Za-zÀ-ỹ\s]+,\s*ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4})/i) ||
                  line.match(/(ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4})/i);
        if (m) { foundHeaderDate = m[1].trim(); break; }
    }
    if (foundHeaderDate) {
        if (!foundHeaderDate.includes(',')) foundHeaderDate = 'Vĩnh Long, ' + foundHeaderDate;
        meta.headerDate = cleanMetaText(foundHeaderDate);
    }

    // 2. Title
    for (const line of p1Lines) {
        const m = line.match(/(KẾ\s+HOẠCH\s+(?:CÔNG\s+TÁC\s+)?TUẦN(?:\s+THỨ|\s+SỐ)?(?:\s+\d+)?)/i);
        if (m) { meta.title = m[1].trim().toUpperCase(); break; }
    }

    // 3. Date range
    const drPatterns = [
        /\(?\s*(?:Từ\s+ngày|từ\s+ngày|Từ|từ)\s*(\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{2,4}))?\s*(?:đến\s+ngày|đến|-|–)\s*(\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{2,4}))?\s*\)?/i,
        /\((\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{2,4}))?\s*(?:đến|-|–)\s*(\d{1,2})[\/\.\-](\d{1,2})(?:[\/\.\-](\d{2,4}))?\)/i
    ];
    const normalizeDateStr = (str) => {
        if (!str) return '';
        return str
            .replace(/(\d)\s+(\d)/g, '$1$2')
            .replace(/(\d)\s+([\/\.\-])/g, '$1$2')
            .replace(/([\/\.\-])\s+(\d)/g, '$1$2')
            .replace(/\s*([\/\.\-])\s*/g, '$1');
    };
    let drMatch = null;
    for (const line of p1Lines) {
        const normLine = normalizeDateStr(line);
        for (const pat of drPatterns) {
            drMatch = normLine.match(pat) || line.match(pat);
            if (drMatch) break;
        }
        if (drMatch) break;
    }
    if (!drMatch) {
        const normP1 = normalizeDateStr(p1FullText);
        for (const pat of drPatterns) {
            drMatch = normP1.match(pat) || p1FullText.match(pat);
            if (drMatch) break;
        }
    }
    if (drMatch) {
        const sD = parseInt(drMatch[1], 10), sM = parseInt(drMatch[2], 10);
        let sY = drMatch[3] ? parseInt(drMatch[3], 10) : null;
        const eD = parseInt(drMatch[4], 10), eM = parseInt(drMatch[5], 10);
        let eY = drMatch[6] ? parseInt(drMatch[6], 10) : null;
        if (!eY && sY) eY = sY;
        if (!sY && eY) sY = eY;
        if (!sY && !eY) {
            const yM = meta.headerDate.match(/năm\s+(\d{4})/i);
            const curY = yM ? parseInt(yM[1], 10) : new Date().getFullYear();
            sY = curY; eY = curY;
        }
        if (sY < 100) sY += 2000;
        if (eY < 100) eY += 2000;
        meta.startDate = new Date(sY, sM - 1, sD);
        meta.endDate = new Date(eY, eM - 1, eD);
        meta.dateRange = `(Từ ngày ${String(sD).padStart(2, '0')}/${String(sM).padStart(2, '0')}/${sY} đến ngày ${String(eD).padStart(2, '0')}/${String(eM).padStart(2, '0')}/${eY})`;
    }

    // 4. Intro paragraph "1. Thực hiện ... như sau:"
    const introArr = [];
    let isIntro = false;
    for (const line of p1Lines) {
        if (/^1\.\s*Thực\s*hiện/i.test(line.trim())) isIntro = true;
        if (isIntro) {
            introArr.push(line.trim());
            if (/như\s*sau\s*:?/i.test(line)) { isIntro = false; break; }
        }
    }
    if (introArr.length > 0) meta.introText = cleanMetaText(introArr.join(' '));

    // 5. End page: section 2 + signers
    const maxPage = Math.max(1, ...allRuns.map(r => r.p));
    const endRows = groupRunsToRows(allRuns.filter(r => r.p === maxPage));
    const sec2Arr = [];
    let isSec2 = false;
    for (const r of endRows) {
        const txt = (r.text || '').trim();
        if (/^2\.\s*Thực\s*hiện\s*yêu\s*cầu/i.test(txt)) { meta.section2Heading = txt.replace(/\s+/g, ' '); isSec2 = true; continue; }
        if (isSec2) {
            if (/Nơi\s*nhận|KT\.\s*TRƯỞNG|TRƯỞNG\s*PHÒNG/i.test(txt)) { isSec2 = false; break; }
            sec2Arr.push(txt);
        }
    }
    if (sec2Arr.length > 0) meta.section2Text = cleanMetaText(sec2Arr.join(' '));

    const titleRe = /^(Thượng tá|Đại tá|Trung tá|Thiếu tá|Thượng úy|Đại úy|Trung úy|Thiếu úy)\s+/;
    const lanhDaoTitles = [], doiTruongTitles = [];
    for (const r of endRows) {
        const segs = r.segments || [];
        const left = (segs[0] || '').trim();
        const right = segs.slice(1).join(' ').trim();
        if (/KT\.\s*TRƯỞNG\s*PHÒNG|PHÓ\s*TRƯỞNG\s*PHÒNG|KT\.\s*ĐỘI\s*TRƯỞNG|PHÓ\s*ĐỘI\s*TRƯỞNG/i.test(r.text || '')) {
            if (left && /TRƯỞNG|PHÒNG|ĐỘI/i.test(left)) lanhDaoTitles.push(left.replace(/\s+/g, ' '));
            if (right && /TRƯỞNG|PHÒNG|ĐỘI/i.test(right)) doiTruongTitles.push(right.replace(/\s+/g, ' '));
        }
        if (titleRe.test(left)) {
            meta.signerLanhDao = cleanMetaText(left);
            if (right && titleRe.test(right)) meta.signerDoiTruong = cleanMetaText(right);
        }
    }
    if (lanhDaoTitles.length) meta.signerLanhDaoTitle = Array.from(new Set(lanhDaoTitles)).join('\n');
    if (doiTruongTitles.length) meta.signerDoiTruongTitle = Array.from(new Set(doiTruongTitles)).join('\n');

    const nnLines = [];
    let inNN = false;
    for (const r of endRows) {
        const txt = (r.text || '').trim();
        if (/^Nơi\s*nhận\s*:?/i.test(txt)) { inNN = true; nnLines.push('Nơi nhận:'); continue; }
        if (inNN && txt) nnLines.push(txt.replace(/\s+/g, ' '));
    }
    if (nnLines.length) meta.noiNhan = nnLines.join('\n');

    meta.weekNum = getWeekNumberFromDoc(meta, allRuns);
    return meta;
}

function formatVietnameseDate(d) {
    if (!d || isNaN(d.getTime())) return "";
    const day = d.getDate().toString().padStart(2, '0');
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
}

function formatCalculatedDate(baseDate, dayOffset) {
    if (!baseDate || isNaN(baseDate.getTime())) return "";
    const d = new Date(baseDate.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    return formatVietnameseDate(d);
}

// Một số PDF cắt chữ "Tổ <số>" thành nhiều mảnh (vd: 'T' + 'ổ 11', 'Tổ' + '1' + '2').
// Gộp lại để mọi ca đều được nhận diện là một tổ riêng, tránh ca sau bị nuốt vào ca trước.
function fixSplitToHeaders(runs) {
    const out = runs.map(r => ({ ...r }));
    // Mảnh rời có thể là 'ổ', 'ổ 11', '20', '1', '9', '.'
    const isNumFrag = t => /^(?:[ổỔ]\s*\d{0,3}|\d{1,3}|\.)$/.test(t);
    const isToLine = t => {
        const tt = t.replace(/\s+/g, ' ').trim();
        return /^Tổ\s*\d+$/iu.test(tt) || /^Tổ$/iu.test(tt) || /^ổ\s*\d+$/iu.test(tt);
    };

    for (let i = 0; i < out.length; i++) {
        const e = out[i];
        const txt = (e.text || '').trim();
        if (e.col !== 2 || !(txt === 'T' || txt === 'Tổ' || /^T\s*[ổỔ]$/.test(txt))) continue;

        const frag = [];
        for (let j = i + 1; j < out.length && frag.length < 3; j++) {
            const f = out[j];
            if (f.p !== e.p || f.col !== 2 || Math.abs(f.y - e.y) >= 4) break;
            if (!isNumFrag((f.text || '').trim())) break;
            frag.push(j);
        }
        if (!frag.length) continue;

        const merged = [txt, ...frag.map(k => out[k].text.trim())].join('');
        if (!isToLine(merged)) continue;

        e.text = merged.replace(/\s+/g, ' ');
        for (let k = frag.length - 1; k >= 0; k--) out.splice(frag[k], 1);
    }
    return out;
}

function makeOfficerRegex(off) {
    const words = off.trim().split(/\s+/);
    let pat = '(?:(?<!\\p{L})|(?<=Đ\\/c))' + words.map(w => escapeRegExp(w)).join('\\s*') + '(?!\\p{L})';
    if (off.includes("Võ Hoàng Tuấn")) {
        pat = '(?:(?<!\\p{L})|(?<=Đ\\/c))\\s*(?:Võ|Vơ)\\s*Hoàng\\s*Tuấn(?!\\p{L})';
    }
    return new RegExp(pat, 'iu');
}

function matchOfficersInText(text, roster) {
    return roster.filter(off => makeOfficerRegex(off).test(text));
}

// Tên trùng giữa nhiều tổ chỉ được tính cho tổ hiện tại
// khi tổ đó không có cán bộ riêng nào khác trong ca và tổ kia cũng không có cán bộ riêng trong ca.
function matchOfficersForTeam(text, teamKey, roster) {
    const otherRoster = Object.keys(TEAMS)
        .filter(k => k !== teamKey)
        .flatMap(k => officersByTeam[k] || TEAMS[k].defaultOfficers);

    const otherSet = new Set(otherRoster);
    const teamSet = new Set(roster);
    const teamOnly = roster.filter(o => !otherSet.has(o));
    const shared = roster.filter(o => otherSet.has(o));
    const otherOnly = otherRoster.filter(o => !teamSet.has(o));

    const matchedTeamOnly = matchOfficersInText(text, teamOnly);
    const matchedShared = matchOfficersInText(text, shared);
    const matchedOtherOnly = matchOfficersInText(text, otherOnly);

    if (matchedTeamOnly.length > 0) {
        const included = new Set([...matchedTeamOnly, ...matchedShared]);
        return roster.filter(o => included.has(o));
    }
    if (matchedShared.length > 0 && matchedOtherOnly.length === 0) {
        return roster.filter(o => matchedShared.includes(o));
    }
    return [];
}

// Tách cột 2 ("Tổ Cảnh sát giao thông") thành từng cán bộ, giữ đủ mọi người trong ca
// (kể cả ngoài danh sách tổ), làm sạch tên/chức vụ bị PDF cắt vỡ và đánh số lại 1, 2, ...
const ENTRY_PREFIX_RE = /^\s*(?:\.\s*)*(?:(?:\d+\s*\.\s*)+)?(?:\.\s*)*(?:Đ\s*\/\s*c|Đ\s*\/|\/c|Đc|Đ)?\s*(.*)$/i;
const ENTRY_NUM_RE = /^\s*(?:\.\s*)*(?:\d+\s*\.\s*)+/;
const ENTRY_START_RE = /^\s*(?:\.\s*)*(?:\d+\s*\.\s*)*(?:\.\s*)*(?:Đ\s*\/\s*c|Đ\s*\/|\/c|Đc)\b/i;
const TO_HEADER_RE = /^T[ổôo]\s*\d*$/i;
const EMBED_ENTRY_RE = /(?<=\S)\s*(?:\.\s*)?\s+(?=(?:\d+\s*\.\s*)+(?:Đ\s*\/\s*c|Đ\s*\/|\/c|Đc)\b)|(?<=[A-Za-zÀ-ỹĐ])\s+\.\s*(?=\d+\s*\.\s*(?:Đ\s*\/|\/c|Đc))/i;
const DC_CONT_RE = /^(?:\/\s*c|\/\s*)/i;
const ROLE_TEXT_RE = /(?:(?:^|\s)T\s*[ổôo]\s*)?(?:t\s*r\s*ư\s*ở\s*n\s*g?|r\s*ư\s*ở\s*n\s*g?|v\s*i\s*ê\s*n?|p\s*h\s*ó)\s*\.?\s*$/i;

function joinDcFragments(lines) {
    const out = [];
    for (const raw of lines) {
        const l = (raw || '').trim();
        if (!l) continue;
        if (out.length && /Đ\s*\/?\s*$/.test(out[out.length - 1]) && DC_CONT_RE.test(l)) {
            const tail = l.replace(DC_CONT_RE, '').trim();
            const prev = out[out.length - 1].replace(/(?:Đ\s*\/?|Đc)\s*$/, '').trim();
            out[out.length - 1] = (prev + ' Đ/c ' + tail).trim();
            continue;
        }
        if (out.length && /Đ\s*\/?\s*$/.test(out[out.length - 1]) && /^c(?:\s|$)/i.test(l)) {
            const tail = l.slice(1).trim();
            const prev = out[out.length - 1].replace(/(?:Đ\s*\/?|Đc)\s*$/, '').trim();
            out[out.length - 1] = (prev + ' Đ/c ' + tail).trim();
            continue;
        }
        if (l.toLowerCase() === 'c' && out.length && /Đ\s*\/?\s*$/.test(out[out.length - 1])) {
            out[out.length - 1] = out[out.length - 1] + 'c';
            continue;
        }
        out.push(l);
    }
    return out;
}

// Sửa số thứ tự bị lặp/dính dấu: '1. 1. Đ/c ...' -> '1. Đ/c ...', '. 2. Đ/c ...' -> '2. Đ/c ...'
function fixEntryNumbers(lines) {
    const out = [];
    for (const raw of lines) {
        let l = (raw || '').trim();
        if (!l) continue;
        l = l.replace(/^\.\s*(?=\d+\s*\.)/, '');
        while (true) {
            const m = l.match(/^(\d+)\s*\.\s*(?:\.\s*)*(?=\d+\s*\.)/);
            if (!m) break;
            l = l.slice(m[0].length);
        }
        l = l.replace(/^(\d+)\s*\.\s*\.\s*/, '$1. ');
        out.push(l);
    }
    return out;
}

function splitEmbeddedEntries(lines) {
    const seq = [];
    for (const l of lines) {
        if (!l || !l.trim()) continue;
        for (const p of l.trim().split(EMBED_ENTRY_RE)) {
            if (p && p.trim()) seq.push(p.trim());
        }
    }
    return fixEntryNumbers(seq);
}

function isRoleFragment(p) {
    const s = (p || '').trim().replace(/\s+/g, '').toLowerCase();
    if (/^(?:t[ổôo]|tô)?(?:trưởn|rưởn|trưởng|rưởng|tưởn|tưởng|viê|viên|v|iên|en|n|g|ng|t)$/.test(s)) return true;
    return ['tổ', 'tô', 'to', 't', 'phó'].includes(s);
}

function roleFromText(txt) {
    let s = (txt || '').toLowerCase().replace(/[\s.]+/g, '');
    s = s.replace(/^(?:t[ổôo]|tô)/, '');
    if (s.startsWith('phó')) return 'Tổ phó';
    if (s.includes('ưở') || /^(?:tr|r)/.test(s)) return 'Tổ trưởng';
    return 'Tổ viên';
}

// Ghép các mảnh tên: mảnh bắt đầu bằng chữ in hoa/dấu là từ mới, còn lại là phần bị cắt giữa từ
function isUpperLetter(ch) {
    return /\p{L}/u.test(ch) && ch !== ch.toLowerCase();
}

function isLowerLetter(ch) {
    return /\p{L}/u.test(ch) && ch === ch.toLowerCase();
}

function isCombiningMark(ch) {
    const c = ch.codePointAt(0);
    return c >= 0x0300 && c <= 0x036f;
}

function smartJoinName(parts) {
    let out = '';
    for (const p0 of parts) {
        const p = (p0 || '').trim();
        if (!p) continue;
        if (!out) { out = p; continue; }
        const ch = String.fromCodePoint(p.codePointAt(0));
        if (isUpperLetter(ch) || isCombiningMark(ch)) out += ' ' + p;
        else out += p;
    }
    return out;
}

// Nối chữ bị PDF cắt vỡ bằng khoảng trắng: 'V ăn Việt' -> 'Văn Việt', 'Ph ương' -> 'Phương'
function deglueWords(s) {
    let out = '';
    for (let i = 0; i < s.length; ) {
        const ch = String.fromCodePoint(s.codePointAt(i));
        if (ch === ' ' && i + 1 < s.length) {
            const next = String.fromCodePoint(s.codePointAt(i + 1));
            if (isCombiningMark(next) || isLowerLetter(next)) { i += 1; continue; }
        }
        out += ch;
        i += ch.length;
    }
    return out;
}

function cleanName(s) {
    s = (s || '').trim().replace(/\s+/g, ' ');
    s = s.replace(/^(?:Đ\s*\/\s*c|Đ\s*\/|Đc|\/c|c)\s+/i, '');
    // Bỏ khoảng trắng chèn giữa từ do PDF cắt vỡ: 'V ăn Việt' -> 'Văn Việt', 'C ường' -> 'Cường'
    let out = '';
    for (let i = 0; i < s.length; ) {
        const ch = String.fromCodePoint(s.codePointAt(i));
        if (ch === ' ' && i + ch.length < s.length) {
            const next = String.fromCodePoint(s.codePointAt(i + 1));
            if (isCombiningMark(next) || isLowerLetter(next)) { i += 1; continue; }
        }
        out += ch;
        i += ch.length;
    }
    return out.replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '');
}

function parseOfficerEntries(lines) {
    let seq = splitEmbeddedEntries(joinDcFragments(fixEntryNumbers(lines)));
    if (seq.length && TO_HEADER_RE.test(seq[0])) seq = seq.slice(1);
    const entries = [];
    let cur = null;
    for (const l of seq) {
        if (ENTRY_START_RE.test(l) || ENTRY_NUM_RE.test(l)) {
            if (cur !== null) entries.push(cur);
            let rest = l.replace(ENTRY_NUM_RE, '').trim();
            if (rest.startsWith('.')) rest = rest.replace(/^[. ]+/, '').trim();
            const mp = rest.match(ENTRY_PREFIX_RE);
            if (mp) rest = (mp[1] || '').trim();
            cur = rest ? [rest] : [];
            continue;
        }
        if (cur === null) cur = [];
        cur.push(l);
    }
    if (cur !== null) entries.push(cur);

    const out = [];
    for (let parts of entries) {
        parts = parts.map(p => (p || '').trim()).filter(Boolean);
        if (!parts.length) continue;
        let full = smartJoinName(parts);
        const roleTokens = [];
        while (true) {
            const m = full.match(ROLE_TEXT_RE);
            if (!m) break;
            roleTokens.unshift(m[0]);
            full = full.slice(0, m.index).trim();
        }
        while (full) {
            const words = full.split(' ');
            if (words.length > 1 && isRoleFragment(words[words.length - 1])) {
                roleTokens.unshift(words.pop());
                full = words.join(' ').trim();
                continue;
            }
            break;
        }
        const role = roleTokens.length ? roleFromText(roleTokens[0]) : 'Tổ viên';
        const name = cleanName(full);
        if (!name || /^[\d.]+$/.test(name)) continue;
        out.push({ name, role });
    }
    return out;
}

function normalizeNameKey(s) {
    return (s || '').toLowerCase()
        .replace(/vơ/g, 'võ')
        .replace(/lư thị/g, 'lý thị')
        .replace(/[^a-zà-ỹ]/g, '');
}

function normalizeNameKeyAscii(s) {
    return normalizeNameKey(s)
        .normalize('NFD')
        .replace(/đ/g, 'd')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z]/g, '');
}

function nameSimilarity(a, b) {
    if (a === b) return 1;
    if (!a.length || !b.length) return 0;
    const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = 0; i <= a.length; i++) dp[i][0] = i;
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
    }
    return 1 - dp[a.length][b.length] / Math.max(a.length, b.length);
}

function matchNameToRoster(name, roster) {
    if (!name) return null;
    const key = normalizeNameKey(name);
    const akey = normalizeNameKeyAscii(name);
    for (const off of roster) {
        if (key === normalizeNameKey(off) || (akey.length >= 8 && akey === normalizeNameKeyAscii(off))) return off;
    }
    let best = null;
    for (const off of roster) {
        if (off.trim().split(/\s+/).length !== name.trim().split(/\s+/).length) continue;
        const r = nameSimilarity(key, normalizeNameKey(off));
        if (r >= 0.87 && (!best || r > best.r)) best = { r, off };
    }
    if (best) return best.off;
    for (const off of roster) {
        const ok = normalizeNameKey(off);
        if (ok.length - key.length <= 2 && key.length >= 8 && ok.startsWith(key)) return off;
    }
    const ms = matchOfficersInText(name, roster);
    return ms.length === 1 ? ms[0] : null;
}

// Đánh số lại toàn bộ cán bộ trong ca (kể cả ngoài danh sách tổ)
function renderCol2Entries(col2Lines, roster, toName) {
    const entries = parseOfficerEntries(col2Lines);
    const known = [...roster];
    for (const k of Object.keys(TEAMS)) {
        for (const o of (officersByTeam[k] || TEAMS[k].defaultOfficers || TEAMS[k].officers || [])) {
            if (!known.includes(o)) known.push(o);
        }
    }
    const kept = [];
    const seen = new Set();
    for (const { name, role } of entries) {
        if (!name) continue;
        const std = matchNameToRoster(name, known);
        const final = std || name;
        const key = normalizeNameKey(final);
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push({ name: final, role });
    }
    if (!kept.length) return null;
    const lines = [toName];
    kept.forEach((k, i) => {
        lines.push(`${i + 1}. Đ/c ${k.name}`);
        lines.push(k.role);
    });
    return { lines, names: kept.map(k => k.name) };
}

// ===== Nhận diện ngày / ca / phân loại tổ (đồng bộ với split_schedule.py) =====
const DAY_DEFS = [
    { name: "Thứ hai", pats: [/^thứ\s*hai/, /^thứ\s*2/] },
    { name: "Thứ ba",  pats: [/^thứ\s*ba/, /^thứ\s*3/] },
    { name: "Thứ tư",  pats: [/^thứ\s*tư/, /^thứ\s*4/] },
    { name: "Thứ năm", pats: [/^thứ\s*năm/, /^thứ\s*5/] },
    { name: "Thứ sáu", pats: [/^thứ\s*sáu/, /^thứ\s*6/] },
    { name: "Thứ bảy", pats: [/^thứ\s*bảy/, /^thứ\s*7/] },
    { name: "Chủ nhật", pats: [/^chủ\s*nhật/] }
];

function isToHeaderFragment(r) {
    if (!r || r.col !== 2 || (r.x || 0) < 150 || r.isSpace) return false;
    const t = (r.text || '').trim();
    return /^T[ổôo]\s*\d{0,2}$/.test(t) || /^\d{1,2}$/.test(t);
}

function findDayRuns(runs) {
    const out = [];
    let lastIdx = -1;
    DAY_DEFS.forEach((def, dayIndex) => {
        let found = null;
        for (let idx = lastIdx + 1; idx < runs.length; idx++) {
            const r = runs[idx];
            if (!(r.col === 1 || (r.x != null && r.x < 140))) continue;
            const t = (r.text || '').trim().toLowerCase().replace(/\s+/g, ' ');
            if (def.pats.some(p => p.test(t))) { found = { idx, r }; break; }
        }
        if (!found) return;
        lastIdx = found.idx;
        const r = found.r;
        const cands = [];
        for (let k = found.idx + 1; k < Math.min(runs.length, found.idx + 80); k++) {
            const se = runs[k];
            if (se.p !== r.p) break;
            if ((se.col === 1 || (se.x != null && se.x < 140)) && !se.isSpace) {
                if ((se.y || 0) <= (r.y || 0) + 1 && (se.y || 0) >= (r.y || 0) - 25) cands.push(se);
            }
        }
        cands.sort((a, b) => (b.y - a.y) || (a.x - b.x));
        let joined = '';
        let prev = null;
        cands.forEach(se => {
            const tx = (se.text || '').trim();
            if (prev && prev.y === se.y) {
                const gap = se.x - (prev.x + (prev.w || 0));
                joined += (gap < 1.0 ? '' : ' ') + tx;
            } else {
                joined += (joined ? ' ' : '') + tx;
            }
            prev = se;
        });
        let dateStr = '';
        const dm = joined.match(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2,4})/);
        if (dm) {
            let yv = parseInt(dm[3], 10);
            if (yv < 100) yv += 2000;
            dateStr = `${dm[1].padStart(2, '0')}/${dm[2].padStart(2, '0')}/${yv}`;
        }
        out.push({ dayIndex, name: def.name, date: dateStr, page: r.p, y: r.y, anchorIdx: found.idx });
    });
    return out;
}

function findToStarts(runs, startIdx, endIdx) {
    const cand = [];
    for (let i = startIdx; i < endIdx; i++) {
        if (isToHeaderFragment(runs[i])) cand.push(Object.assign({}, runs[i], { _idx: i }));
    }
    const lines = buildLines(cand, 1.5);
    const starts = [];
    lines.forEach(l => {
        const txt = joinRunsWithSpaces(l.runs);
        const m = txt.match(/^T\s*ổ\s*(\d+)\s*$/);
        if (!m) return;
        let idx = Infinity;
        (l.runs || []).forEach(r => { if (r._idx < idx) idx = r._idx; });
        starts.push({ idx, name: `Tổ ${m[1]}` });
    });
    starts.sort((a, b) => a.idx - b.idx);
    return starts;
}

function dayStartIndices(runs, days) {
    const headers = findToStarts(runs, 0, runs.length);
    return days.map(d => {
        let cand = null;
        for (const h of headers) {
            if (h.idx < d.anchorIdx && runs[h.idx].p === d.page) cand = h.idx;
        }
        if (cand === null) {
            for (const h of headers) {
                if (h.idx > d.anchorIdx) { cand = h.idx; break; }
            }
        }
        return cand;
    });
}

function cleanShiftLines(lines) {
    const out = [];
    (lines || []).forEach(l => {
        l = (l || '').trim();
        if (!l) return;
        l = l.replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '');
        out.push(l);
    });
    return cleanCellLines(out);
}

function extractShiftSlices(runs, startIdx, endIdx) {
    const starts = findToStarts(runs, startIdx, endIdx);
    const shifts = [];
    for (let k = 0; k < starts.length; k++) {
        const a = starts[k].idx;
        const b = k + 1 < starts.length ? starts[k + 1].idx : endIdx;
        const cols = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
        for (let i = a; i < b; i++) {
            const el = runs[i];
            if (el.p >= 2 && (el.y || 0) > 540 && /^\d+$/.test((el.text || '').trim()) && el.col === 4) continue;
            if ((el.text || '').includes('2. Thực hiện yêu cầu')) break;
            if (el.isSpace) continue;
            cols[el.col || 1].push(el);
        }
        shifts.push({ toName: starts[k].name, srcIdx: a, srcPage: runs[a].p, srcY: runs[a].y, cols });
    }
    return shifts;
}

function shiftLeader(entries) {
    if (!entries || !entries.length) return null;
    for (const e of entries) {
        if (e.role === 'Tổ trưởng') return e.name;
    }
    return entries[0].name;
}

function getCrossTeamRosters() {
    const all = {};
    Object.keys(TEAMS).forEach(k => {
        all[k] = (typeof officersByTeam !== 'undefined' && officersByTeam[k]) ? officersByTeam[k] : TEAMS[k].defaultOfficers;
    });
    return all;
}

// Phân loại ca theo Tổ trưởng (đồng bộ Python). Trả về { included, warnings, needsConfirm }.
function classifyShiftForTeam(entries, teamKey, roster) {
    if (!entries || !entries.length) return { included: false, warnings: [], needsConfirm: false };
    const leader = shiftLeader(entries);
    const all = getCrossTeamRosters();
    if (roster) all[teamKey] = roster;
    const leaderTeams = Object.keys(TEAMS).filter(k => matchNameToRoster(leader, all[k]));
    const teamNames = entries.filter(e => e.name !== leader && matchNameToRoster(e.name, all[teamKey])).map(e => e.name);
    const otherNames = [];
    entries.forEach(e => {
        if (e.name === leader) return;
        if (matchNameToRoster(e.name, all[teamKey])) return;
        for (const ok of Object.keys(TEAMS)) {
            if (ok !== teamKey && matchNameToRoster(e.name, all[ok])) { otherNames.push([e.name, ok]); break; }
        }
    });
    const warnings = [];
    let needsConfirm = false;
    if (leaderTeams.includes(teamKey)) {
        if (leaderTeams.length > 1) {
            warnings.push(`Ca do '${leader}' dẫn: Tổ trưởng có tên trong danh sách nhiều tổ (${leaderTeams.join(', ')}) — ca xuất hiện ở nhiều tổ, cần xác nhận.`);
            needsConfirm = true;
        }
        if (otherNames.length) {
            warnings.push(`Ca do '${leader}' dẫn có cán bộ tổ khác đi kèm: ${otherNames.map(([n, ok]) => `${n} (${TEAMS[ok].label})`).join(', ')} — cần xác nhận ca phối hợp.`);
            needsConfirm = true;
        }
        return { included: true, warnings, needsConfirm };
    }
    if (!leaderTeams.length) {
        if (teamNames.length) {
            warnings.push(`Ca do '${leader}' dẫn (Tổ trưởng không thuộc danh sách tổ) có cán bộ ${TEAMS[teamKey].label} tham gia: ${teamNames.join(', ')} — tạm giữ ca, cần xác nhận điều động.`);
            return { included: true, warnings, needsConfirm: true };
        }
        return { included: false, warnings: [], needsConfirm: false };
    }
    if (teamNames.length) {
        warnings.push(`Ca do '${leader}' dẫn (${leaderTeams.map(k => TEAMS[k].label).join('/')}) có cán bộ ${TEAMS[teamKey].label} đi kèm: ${teamNames.join(', ')} — không đưa vào kế hoạch tổ, cần kiểm tra điều động.`);
    }
    return { included: false, warnings, needsConfirm: false };
}

// Bóc toàn bộ ca trong KH tổng (không lọc theo tổ) — dùng cho kiểm tra/đối chiếu.
function extractShiftInventory(allRuns) {
    allRuns = fixSplitToHeaders(allRuns);
    const days = findDayRuns(allRuns);
    const starts = dayStartIndices(allRuns, days);
    return days.map((d, i) => {
        const a = starts[i];
        if (a === null || a === undefined) return { day: d.name, date: d.date, shifts: [] };
        const b = (i + 1 < days.length && starts[i + 1] !== null && starts[i + 1] !== undefined) ? starts[i + 1] : allRuns.length;
        return { day: d.name, date: d.date, shifts: extractShiftSlices(allRuns, a, b) };
    });
}

function processScheduleFromRuns(allRuns, docMetadata, teamKey = currentTeamKey, roster = null) {
    if (!docMetadata) docMetadata = {};
    if (!roster) roster = (typeof officersByTeam !== 'undefined' && officersByTeam[teamKey]) ? officersByTeam[teamKey] : getTeam(teamKey).defaultOfficers;
    allRuns = fixSplitToHeaders(allRuns);
    const days = findDayRuns(allRuns);

    // Neo ngày tháng
    if (days.length && !docMetadata.startDate) {
        for (const di of days) {
            if (di.date) {
                const [dd, mm, yy] = di.date.split('/').map(Number);
                docMetadata.startDate = new Date(yy, mm - 1, dd - di.dayIndex);
                break;
            }
        }
    }
    days.forEach(di => {
        if (!di.date && docMetadata.startDate) {
            di.date = formatCalculatedDate(docMetadata.startDate, di.dayIndex);
        }
    });
    if (days.length && days[0].date) {
        if (!docMetadata.dateRange) docMetadata.dateRange = `(Từ ngày ${days[0].date} đến ngày ${days[days.length - 1].date})`;
        const [mD, mM, mY] = days[0].date.split('/').map(Number);
        if (!docMetadata.headerDate) {
            docMetadata.headerDate = `Vĩnh Long, ngày ${String(mD).padStart(2, '0')} tháng ${String(mM).padStart(2, '0')} năm ${mY}`;
        }
    }

    const warnings = [];
    const parsedDays = [];
    const starts = dayStartIndices(allRuns, days);
    days.forEach((dInfo, i) => {
        const a = starts[i];
        if (a === null || a === undefined) {
            parsedDays.push({ day: dInfo.name, date: dInfo.date, tvTos: [] });
            return;
        }
        const b = (i + 1 < days.length && starts[i + 1] !== null && starts[i + 1] !== undefined) ? starts[i + 1] : allRuns.length;
        const shifts = extractShiftSlices(allRuns, a, b);
        const tvTos = [];
        shifts.forEach(raw => {
            const c2Lines = cleanShiftLines(buildLines(raw.cols[2], 2.0).map(l => joinRunsWithSpaces(l.runs)));
            const entries = parseOfficerEntries(c2Lines).map(e => ({ name: e.name, role: e.role }));
            const cls = classifyShiftForTeam(entries, teamKey, roster);
            cls.warnings.forEach(w => warnings.push(`[${dInfo.name} — ${raw.toName}] ${w}`));
            if (!cls.included) return;
            const col2Full = deglueWords(c2Lines.join(' '));
            let matched = matchOfficersForTeam(col2Full, teamKey, roster);
            const leader = shiftLeader(entries);
            if (leader) {
                const stdLeader = matchNameToRoster(leader, roster);
                if (stdLeader && !matched.includes(stdLeader)) matched = [stdLeader, ...matched];
            }
            if (!matched.length && leader) matched = [leader];
            const rendered = renderCol2Entries(c2Lines, roster, raw.toName);
            const outCol2 = rendered ? rendered.lines : c2Lines;
            tvTos.push({
                toName: raw.toName,
                matchedOfficers: matched,
                col1Lines: cleanShiftLines(buildLines(raw.cols[1], 2.0).map(l => joinRunsWithSpaces(l.runs))),
                col2Lines: outCol2,
                col3Lines: cleanShiftLines(buildLines(raw.cols[3], 2.0).map(l => joinRunsWithSpaces(l.runs))),
                col4Lines: cleanShiftLines(buildLines(raw.cols[4], 2.0).map(l => joinRunsWithSpaces(l.runs))),
                col5Lines: cleanShiftLines(buildLines(raw.cols[5], 2.0).map(l => joinRunsWithSpaces(l.runs))),
                col6Lines: cleanShiftLines(buildLines(raw.cols[6], 2.0).map(l => joinRunsWithSpaces(l.runs))),
                source: { page: raw.srcPage, y: raw.srcY, toName: raw.toName },
                needsConfirm: cls.needsConfirm
            });
        });

        // Đánh số lại ca theo ngày: Tổ 1, Tổ 2...
        tvTos.forEach((tItem, shiftIdx) => {
            const newToName = `Tổ ${shiftIdx + 1}`;
            tItem.toName = newToName;
            let foundToHeader = false;
            for (let lIdx = 0; lIdx < tItem.col2Lines.length; lIdx++) {
                const l = tItem.col2Lines[lIdx].trim();
                if (/^Tổ\s*\d+/i.test(l) || /^Tổ$/i.test(l)) {
                    tItem.col2Lines[lIdx] = newToName;
                    foundToHeader = true;
                    if (lIdx + 1 < tItem.col2Lines.length && /^\d+$/.test(tItem.col2Lines[lIdx + 1].trim())) {
                        tItem.col2Lines.splice(lIdx + 1, 1);
                    }
                    break;
                }
            }
            if (!foundToHeader) tItem.col2Lines.unshift(newToName);
        });

        parsedDays.push({ day: dInfo.name, date: dInfo.date, tvTos });
    });

    docMetadata.warnings = Array.from(new Set(warnings));
    return parsedDays;
}

function parseWeeklyScheduleFromRuns(allRuns, docMetadata, teamKey = currentTeamKey, roster = null) {
    return processScheduleFromRuns(allRuns, docMetadata, teamKey, roster);
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtml(text) {
    if (!text) return '';
    return text.replace(/&/g, "&amp;")
               .replace(/</g, "&lt;")
               .replace(/>/g, "&gt;")
               .replace(/"/g, "&quot;")
               .replace(/'/g, "&#039;");
}

function renderHtmlWithSuperscripts(text) {
    if (!text) return '';
    const escaped = escapeHtml(text);
    return escaped.replace(/(Km\s+\d+|\d+)(\+\d+)/gi, '$1<sup class="font-bold text-[10px]">$2</sup>');
}

let docSectionTemplate = null;
function getDocSectionTemplate() {
    if (!docSectionTemplate) {
        const existing = document.querySelector('.doc-document');
        if (existing) docSectionTemplate = existing.cloneNode(true);
    }
    return docSectionTemplate;
}

function fillDocumentSection(section, schedule, teamLabel) {
    const tbody = section.querySelector('.schedule-table-body');
    tbody.innerHTML = '';
    let totalShifts = 0;

    schedule.forEach(day => {
        if (!day.tvTos || day.tvTos.length === 0) return;

        totalShifts += day.tvTos.length;

        day.tvTos.forEach((s, idx) => {
            const tr = document.createElement('tr');
            tr.className = 'border-b border-black align-top';

            let col1Html = '';
            if (idx === 0) {
                col1Html = `
                    <td rowspan="${day.tvTos.length}" class="py-2.5 px-1.5 text-center align-middle font-bold text-black border border-black bg-slate-50/40">
                        <div class="font-bold text-[13px]">${escapeHtml(day.day)}</div>
                        <div class="text-[12px] text-slate-800 mt-1">${escapeHtml(day.date)}</div>
                    </td>
                `;
            }

            // Column 2: Tên Tổ (bold), Tên cán bộ (bold), Tổ trưởng/Tổ viên (regular)
            let col2Html = s.col2Lines.map(l => {
                l = l.replace(/\bTổ\s+(\d)\s+(\d)\b/g, 'Tổ $1$2');
                let esc = escapeHtml(l);
                if (/^Tổ\s+\d+/i.test(l)) {
                    return `<div class="font-bold text-[13px] mb-1">${esc}</div>`;
                }
                if (l === 'Tổ trưởng' || l === 'Tổ viên' || l === 'Tổ  viên' || l === 'Tổ phó') {
                    return `<div class="font-normal text-slate-800">${esc}</div>`;
                }
                const m = l.match(/^(.*?)(Tổ\s+trưởng|Tổ\s+viên|Tổ\s+phó)$/i);
                if (m) {
                    return `<div><strong class="font-bold">${escapeHtml(m[1].trim())}</strong> <span class="font-normal text-slate-800">${escapeHtml(m[2])}</span></div>`;
                }
                if (/^\d+\.\s*(Đ\/c|[A-ZÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬ])/i.test(l) || l.includes('Đ/c')) {
                    return `<div class="font-bold">${esc}</div>`;
                }
                return `<div>${esc}</div>`;
            }).join('');

            let col3Html = s.col3Lines.length > 0 ? s.col3Lines.map(l => `<div>${escapeHtml(l)}</div>`).join('') : '<span class="text-slate-400 italic"></span>';
            let col4Html = renderGeneralLinesHtml(s.col4Lines);
            let col5Html = renderGeneralLinesHtml(s.col5Lines);
            let col6Html = renderCol6LinesHtml(s.col6Lines);

            tr.innerHTML = `
                ${col1Html}
                <td class="py-2 px-1.5 border border-black text-[12px] leading-snug">
                    ${col2Html}
                </td>
                <td class="py-2 px-1.5 border border-black text-[12px] leading-snug text-center">
                    ${col3Html}
                </td>
                <td class="py-2 px-1.5 border border-black text-[12px] leading-snug">
                    ${col4Html}
                </td>
                <td class="py-2 px-1.5 border border-black text-[12px] leading-snug">
                    ${col5Html}
                </td>
                <td class="py-2 px-1.5 border border-black text-[12px] leading-snug">
                    ${col6Html}
                </td>
            `;

            tbody.appendChild(tr);
        });
    });

    const setIn = (cls, text) => {
        const el = section.querySelector('.' + cls);
        if (el) el.innerText = text;
    };
    const bannerWrap = section.querySelector('.doc-team-banner');
    if (bannerWrap) bannerWrap.classList.toggle('hidden', !teamLabel);
    const banner = section.querySelector('.doc-team-banner-text');
    if (banner && teamLabel) banner.innerText = `Kế hoạch ${teamLabel}`;

    if (currentDocMetadata) {
        const md = currentDocMetadata;
        if (md.agencyDept) setIn('doc-agency-dept', md.agencyDept);
        if (md.agencyTeam) setIn('doc-agency-team', md.agencyTeam);
        if (md.headerDate) setIn('doc-header-date', md.headerDate);
        if (md.title) setIn('doc-title', md.title);
        if (md.dateRange) setIn('doc-date-range', md.dateRange);
        setIn('doc-form-code', md.formCode || '');
        setIn('doc-form-note', md.formNote || '');
        const introEl = section.querySelector('.doc-intro');
        if (introEl) introEl.innerText = md.introText || '';
        const afterEl = section.querySelector('.doc-after-table');
        if (afterEl) {
            afterEl.innerHTML = '';
            const addP = (text, cls = '') => {
                if (!text) return;
                const p = document.createElement('div');
                if (cls) p.className = cls;
                p.innerText = text;
                afterEl.appendChild(p);
            };
            addP(md.section2Heading || '', 'font-bold');
            addP(md.section2Text || '');
            if (md.signerLanhDao || md.signerDoiTruong || md.signerLanhDaoTitle || md.signerDoiTruongTitle) {
                const signWrap = document.createElement('div');
                signWrap.className = 'grid grid-cols-2 gap-4 text-center mt-3';
                const mkSign = (titles, name) => {
                    const c = document.createElement('div');
                    (titles || '').split('\n').filter(Boolean).forEach(t => {
                        const d = document.createElement('div'); d.className = 'font-bold'; d.innerText = t; c.appendChild(d);
                    });
                    for (let i = 0; i < 4; i++) c.appendChild(document.createElement('div'));
                    if (name) { const d = document.createElement('div'); d.className = 'font-bold'; d.innerText = name; c.appendChild(d); }
                    return c;
                };
                signWrap.appendChild(mkSign(md.signerLanhDaoTitle, md.signerLanhDao));
                signWrap.appendChild(mkSign(md.signerDoiTruongTitle, md.signerDoiTruong));
                afterEl.appendChild(signWrap);
            }
            const nnLines = (md.noiNhan || '').split('\n').filter(Boolean);
            nnLines.forEach((ln, i) => addP(ln, i === 0 ? 'italic' : ''));
        }
    }

    return totalShifts;
}

function renderScheduleTable() {
    if (currentTeamKey === 'ALL') {
        renderAllTeamsView();
        return;
    }
    const wrapper = document.getElementById('documents-wrapper');
    let section = wrapper.querySelector('.doc-document');
    if (wrapper.querySelectorAll('.doc-document').length !== 1) {
        const template = getDocSectionTemplate();
        wrapper.innerHTML = '';
        section = template.cloneNode(true);
        section.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        wrapper.appendChild(section);
    }
    const totalShifts = fillDocumentSection(section, parsedSchedule, null);
    statTotalShiftsBadge.innerText = `Đã tách ${totalShifts} ca ${getTeam().label}`;
    statDaysBadge.innerText = `Đủ 7 ngày từ Thứ Hai đến Chủ Nhật`;
    clearVerificationPanel();
    renderClassificationPanel(parsedSchedule, getTeam().label);
    if ((currentDocMetadata.warnings || []).length > 0) showCheckPanel();
}

function isHeaderLine(l) {
    if (!l) return false;
    l = l.trim();

    // 1. Starts with * or number like 1., 2., 3., etc.
    if (/^(\*|\d+\.)/i.test(l)) {
        if (/Tuần\s*tra|Kiểm\s*soát|cơ\s*động|công\s*khai|hoá\s*trang|hóa\s*trang|kết\s*hợp|PC02|CAX|Phối\s*hợp|64A1|64A|84E/i.test(l) || l.endsWith(':')) {
            return true;
        }
    }

    // 2. Headings with or without asterisk / number
    if (/^\*?\s*Tuần\s*tra,\s*kiểm\s*soát/i.test(l)) {
        return true;
    }

    if (/^\*?\s*Kiểm\s*soát\s*tại\s*một\s*điểm\s*trên\s*đường\s*giao\s*thông/i.test(l)) {
        return true;
    }

    if (/^\*?\s*(?:kết\s*hợp\s*với|hợp\s*với)\s*(?:hoá\s*trang|hóa\s*trang|kiểm\s*soát)/i.test(l)) {
        return true;
    }

    if (/^hợp\s*với\s*kiểm\s*soát\s*tại\s*một\s*điểm/i.test(l) || /^trên\s*đường\s*giao\s*thông:?$/i.test(l)) {
        return true;
    }

    if (/^-?\s*Hành\s*vi\s*vi\s*phạm.*gồm:?$/i.test(l)) {
        return true;
    }

    return false;
}

function renderGeneralLinesHtml(lines) {
    if (!lines || lines.length === 0) return '';
    return lines.map(l => {
        l = l.trim();
        if (!l) return '';

        // 1. Headers: Full bold lines
        if (isHeaderLine(l)) {
            return `<div class="font-bold mt-1">${renderHtmlWithSuperscripts(l)}</div>`;
        }

        // 2. Lines starting with - and having colon: In đậm từ đầu dòng đến dấu :
        if (l.startsWith('-') && l.includes(':')) {
            const colonIdx = l.indexOf(':');
            const prefix = l.substring(0, colonIdx + 1);
            const content = l.substring(colonIdx + 1).trim();
            return `<div><strong class="font-bold">${escapeHtml(prefix)}</strong> ${renderHtmlWithSuperscripts(content)}</div>`;
        }

        return `<div>${renderHtmlWithSuperscripts(l)}</div>`;
    }).join('');
}

function renderCol6LinesHtml(lines) {
    if (!lines || lines.length === 0) return '';
    return lines.map(l => {
        l = l.trim();
        if (!l) return '';

        // 1. Vehicle header or general header: Full bold
        if (isHeaderLine(l) || l.startsWith('*') || /\d{2}[A-Z]\d?\s*-\s*[\d\.]+/.test(l)) {
            return `<div class="font-bold text-slate-950 mt-1">${escapeHtml(l)}</div>`;
        }

        // 2. Lines starting with - and having colon: In đậm từ đầu dòng đến dấu :
        if (l.startsWith('-') && l.includes(':')) {
            const colonIdx = l.indexOf(':');
            const prefix = l.substring(0, colonIdx + 1);
            const content = l.substring(colonIdx + 1).trim();
            return `<div><strong class="font-bold">${escapeHtml(prefix)}</strong> ${escapeHtml(content)}</div>`;
        }

        return `<div>${escapeHtml(l)}</div>`;
    }).join('');
}


// ============================================================================
// TỰ KIỂM TRA SAU KHI XUẤT WORD: đối chiếu trực tiếp nội dung document.xml của
// file .docx vừa tạo với dữ liệu bóc từ KH tổng (PDF) theo 8 trường.
// ============================================================================

const VERIFY_FIELDS = [
    ["date", "Ngày, tháng"],
    ["personnel", "Thành phần CBCS"],
    ["coordination", "Lực lượng phối hợp"],
    ["time", "Thời gian"],
    ["route_chainage", "Tuyến, địa bàn, lý trình"],
    ["form", "Hình thức TTKS"],
    ["duties", "Nhiệm vụ, chuyên đề"],
    ["equipment", "Phương tiện, thiết bị kỹ thuật"]
];

function normVerifText(t) {
    if (!t) return '';
    let s = String(t).replace(/\u00a0/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(/\s*:\s*/g, ': ').trim();
    return s;
}

function normVerifLines(lines) {
    return (lines || []).map(l => normVerifText(l)).filter(Boolean);
}

function verifChainageTokens(text) {
    const out = [];
    const re = /(?<![A-Za-z0-9])(\d+)\s*\+\s*(\d+)/g;
    let m;
    const s = normVerifText(text);
    while ((m = re.exec(s)) !== null) out.push(`${m[1]}+${m[2]}`);
    return out;
}

function verifTimeTokens(text) {
    const out = [];
    const re = /(\d{1,2})h(\d{2})\s*[-–—]\s*(\d{1,2})h(\d{2})/g;
    let m;
    const s = normVerifText(text);
    while ((m = re.exec(s)) !== null) out.push(`${String(parseInt(m[1], 10)).padStart(2, '0')}h${m[2]}-${String(parseInt(m[3], 10)).padStart(2, '0')}h${m[4]}`);
    return out;
}

function splitCol4Sections(lines) {
    const headings = [], tuyen = [], times = [];
    let cur = null;
    (lines || []).forEach(raw => {
        const l = normVerifText(raw);
        if (!l) return;
        if (l.startsWith('*') || /^\d+\.\s/.test(l)) {
            headings.push(l.replace(/:+$/, '').trim());
            cur = null;
            return;
        }
        const m = l.match(/^-\s*([^:]{2,40}):\s*(.*)$/);
        if (m) {
            const key = normVerifText(m[1]).toLowerCase();
            if (key.startsWith('tuyến')) { cur = 'tuyen'; tuyen.push(m[2]); return; }
            if (key.startsWith('thời gian')) { cur = 'time'; times.push(m[2]); return; }
            cur = null;
            return;
        }
        if (cur === 'tuyen') tuyen.push(l);
        else if (cur === 'time') times.push(l);
    });
    return { headings, tuyen: normVerifText(tuyen.join(' ')), times: normVerifText(times.join(' ')) };
}

function decodeXmlEntities(s) {
    return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

// Đọc document.xml do chính phần mềm tạo ra (OpenXML phẳng, không lồng bảng) -> paragraphs + tables
function parseDocxXmlString(xml) {
    const paragraphs = [];
    const tables = [];
    const readRuns = (pXml) => {
        const runs = [];
        const rRe = /<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g;
        let m;
        while ((m = rRe.exec(pXml)) !== null) {
            const body = m[1];
            const sup = /<w:vertAlign\s+w:val="superscript"\s*\/>/.test(body);
            let txt = '';
            const tRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
            let mt;
            while ((mt = tRe.exec(body)) !== null) txt += decodeXmlEntities(mt[1]);
            runs.push({ text: txt, sup });
        }
        return runs;
    };
    const bodyMatch = xml.match(/<w:body>([\s\S]*)<\/w:body>/);
    const body = bodyMatch ? bodyMatch[1] : xml;
    const topRe = /<w:tbl>[\s\S]*?<\/w:tbl>|<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
    let tm;
    while ((tm = topRe.exec(body)) !== null) {
        const chunk = tm[0];
        if (!chunk.startsWith('<w:tbl>')) {
            paragraphs.push(readRuns(chunk).map(r => r.text).join(''));
            continue;
        }
        const rows = [];
        const trRe = /<w:tr>([\s\S]*?)<\/w:tr>/g;
        let rm;
        while ((rm = trRe.exec(chunk)) !== null) {
            const cells = [];
            const tcRe = /<w:tc>([\s\S]*?)<\/w:tc>/g;
            let cm;
            while ((cm = tcRe.exec(rm[1])) !== null) {
                const tcBody = cm[1];
                let vmerge = null;
                const tcPrM = tcBody.match(/<w:tcPr>([\s\S]*?)<\/w:tcPr>/);
                if (tcPrM) {
                    const vm = tcPrM[1].match(/<w:vMerge(?:\s+w:val="([^"]*)")?\s*\/>/);
                    if (vm) vmerge = vm[1] || 'continue';
                }
                const paras = [];
                const pRe = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
                let pm;
                while ((pm = pRe.exec(tcBody)) !== null) paras.push(readRuns(pm[1]));
                cells.push({ paras, vmerge });
            }
            rows.push(cells);
        }
        tables.push(rows);
    }
    return { paragraphs, tables };
}

function findScheduleTableParsed(tables) {
    for (const rows of tables) {
        if (!rows || rows.length < 2) continue;
        const headTxt = rows[1].map(c => c.paras.map(p => p.map(r => r.text).join('')).join(' ')).join(' ');
        if (headTxt.includes('Ngày') && (headTxt.includes('Hình thức') || headTxt.includes('Tổ Cảnh sát'))) return rows;
    }
    return null;
}

function extractExportedShifts(parsedDoc) {
    const table = findScheduleTableParsed(parsedDoc.tables || []);
    if (!table) return null;
    const out = [];
    let curDay = '', curDate = '';
    for (const cells of table.slice(2)) {
        if (!cells || cells.length < 6) continue;
        const c0 = cells[0];
        if (c0.vmerge === 'restart') {
            const txts = c0.paras.map(p => normVerifText(p.map(r => r.text).join(''))).filter(Boolean);
            curDay = txts[0] || '';
            curDate = txts[1] || '';
        }
        const cellLines = c => c.paras.map(p => normVerifText(p.map(r => r.text).join(''))).filter(Boolean);
        out.push({
            day: curDay, date: curDate,
            col2: cellLines(cells[1]),
            col3: cellLines(cells[2]),
            col4: cellLines(cells[3]),
            col4Runs: cells[3].paras,
            col5: cellLines(cells[4]),
            col6: cellLines(cells[5])
        });
    }
    return out;
}

function allKnownRoster(roster) {
    const known = [];
    Object.keys(TEAMS).forEach(k => {
        TEAMS[k].defaultOfficers.forEach(o => { if (!known.includes(o)) known.push(o); });
    });
    const cross = getCrossTeamRosters();
    Object.keys(cross).forEach(k => cross[k].forEach(o => { if (!known.includes(o)) known.push(o); }));
    (roster || []).forEach(o => { if (!known.includes(o)) known.push(o); });
    return known;
}

function canonVerifName(name, known) {
    return matchNameToRoster(name, known) || normVerifText(name);
}

function buildExpectedShiftsFromRuns(allRuns, teamKey, roster) {
    const inv = extractShiftInventory(allRuns);
    const expDays = [];
    inv.forEach(d => {
        const shifts = [];
        (d.shifts || []).forEach(raw => {
            const linesOf = ci => cleanShiftLines(buildLines(raw.cols[ci], 2.0).map(l => joinRunsWithSpaces(l.runs)));
            const c2Lines = linesOf(2);
            const entries = parseOfficerEntries(c2Lines).map(e => ({ name: e.name, role: e.role }));
            const cls = classifyShiftForTeam(entries, teamKey, roster);
            if (!cls.included) return;
            const s3 = linesOf(3);
            const s4 = linesOf(4);
            const s5 = linesOf(5);
            const s6 = linesOf(6);
            const raw4 = buildLines(raw.cols[4], 2.0).map(l => joinRunsWithSpaces(l.runs)).join(' ');
            const rendered = renderCol2Entries(c2Lines, roster, raw.toName);
            const expCol2 = rendered ? rendered.lines : c2Lines;
            shifts.push({
                source: raw, day: d.day, date: d.date, entries,
                col2: normVerifLines(expCol2),
                col3: normVerifLines(s3),
                col4: normVerifLines(s4),
                col5: normVerifLines(s5),
                col6: normVerifLines(s6),
                rawChainage: verifChainageTokens(raw4)
            });
        });
        shifts.forEach((sh, idx) => {
            if (sh.col2.length) sh.col2[0] = `Tổ ${idx + 1}`;
            else sh.col2 = [`Tổ ${idx + 1}`];
        });
        if (shifts.length) expDays.push({ day: d.day, date: d.date, shifts });
    });
    return expDays;
}

function verifyShiftPair(exp, got, rowIdxInDay, known, fields) {
    const addIssue = (fieldKey, msg) => fields[fieldKey].issues.push(msg);
    const dayLabel = exp.day;

    if (normVerifText(got.day) !== normVerifText(exp.day) || normVerifText(got.date) !== normVerifText(exp.date)) {
        addIssue('date', `${dayLabel} ca #${rowIdxInDay}: ngày xuất '${got.day} ${got.date}' khác KH tổng '${exp.day} ${exp.date}'`);
    }

    const gotEntries = parseOfficerEntries(got.col2);
    const gotNames = gotEntries.map(e => canonVerifName(e.name, known));
    const gotRoles = gotEntries.map(e => normVerifText(e.role));
    const expNames = exp.entries.map(e => canonVerifName(e.name, known));
    const expRoles = exp.entries.map(e => normVerifText(e.role));
    if (gotNames.join('|') !== expNames.join('|') || gotRoles.join('|') !== expRoles.join('|')) {
        addIssue('personnel', `${dayLabel} ca #${rowIdxInDay}: thành phần CBCS xuất (${gotNames.length} người) khác KH tổng (${expNames.length} người)`);
    } else {
        const head = got.col2[0] || '';
        if (!new RegExp(`^Tổ\\s+${rowIdxInDay}$`).test(head)) {
            addIssue('personnel', `${dayLabel} ca #${rowIdxInDay}: tiêu đề ca xuất '${head}' không đúng thứ tự 'Tổ ${rowIdxInDay}'`);
        }
    }

    if (got.col3.join('\n') !== exp.col3.join('\n')) {
        addIssue('coordination', `${dayLabel} ca #${rowIdxInDay}: lực lượng phối hợp khác KH tổng`);
    }

    const gotSec = splitCol4Sections(got.col4);
    const expSec = splitCol4Sections(exp.col4);
    if (verifTimeTokens(gotSec.times).join('|') !== verifTimeTokens(expSec.times).join('|') || normVerifText(gotSec.times) !== normVerifText(expSec.times)) {
        addIssue('time', `${dayLabel} ca #${rowIdxInDay}: thời gian xuất '${gotSec.times}' khác KH tổng '${expSec.times}'`);
    }
    const gotChain = verifChainageTokens(got.col4.join(' '));
    if (gotChain.join('|') !== exp.rawChainage.join('|')) {
        addIssue('route_chainage', `${dayLabel} ca #${rowIdxInDay}: mốc lý trình xuất [${gotChain.join(', ')}] khác KH tổng [${exp.rawChainage.join(', ')}]`);
    }
    if (gotSec.tuyen !== expSec.tuyen) {
        addIssue('route_chainage', `${dayLabel} ca #${rowIdxInDay}: tuyến/địa bàn xuất khác KH tổng`);
    }
    if (gotSec.headings.join('|') !== expSec.headings.join('|')) {
        addIssue('form', `${dayLabel} ca #${rowIdxInDay}: hình thức TTKS xuất [${gotSec.headings.join(' / ')}] khác KH tổng [${expSec.headings.join(' / ')}]`);
    }
    if (got.col4.join('\n') !== exp.col4.join('\n')) {
        addIssue('route_chainage', `${dayLabel} ca #${rowIdxInDay}: nội dung cột Hình thức tuần tra, kiểm soát khác KH tổng`);
    }

    // Số mét sau dấu '+' phải được giữ dưới dạng chỉ số trên trong XML
    const supPlus = [];
    (got.col4Runs || []).forEach(paraRuns => (paraRuns || []).forEach(r => { if (r.sup) supPlus.push(String(r.text || '').replace(/\s+/g, '')); }));
    const neededPlus = gotChain.map(tok => tok.slice(tok.indexOf('+')));
    if (neededPlus.length) {
        const leftover = supPlus.slice();
        for (const np of neededPlus) {
            const i = leftover.indexOf(np);
            if (i >= 0) leftover.splice(i, 1);
            else { addIssue('route_chainage', `${dayLabel} ca #${rowIdxInDay}: số mét '${np}' không được giữ dưới dạng chỉ số trên`); break; }
        }
    }

    if (got.col5.join('\n') !== exp.col5.join('\n')) {
        addIssue('duties', `${dayLabel} ca #${rowIdxInDay}: nhiệm vụ/chuyên đề khác KH tổng`);
    }
    const reItem = /^\((\d+)\)/gm;
    const gotItems = (got.col5.join(' ').match(reItem) || []).join(',');
    const expItems = (exp.col5.join(' ').match(reItem) || []).join(',');
    if (gotItems !== expItems) {
        addIssue('duties', `${dayLabel} ca #${rowIdxInDay}: số chuyên đề xuất khác KH tổng`);
    }

    if (got.col6.join('\n') !== exp.col6.join('\n')) {
        addIssue('equipment', `${dayLabel} ca #${rowIdxInDay}: phương tiện/thiết bị kỹ thuật khác KH tổng`);
    }
}

const DOCX_REQUIRED_PARTS = ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml', 'word/fontTable.xml'];
const JC_ALLOWED = new Set(['start', 'center', 'end', 'both', 'mediumKashida', 'distribute', 'numTab', 'highKashida', 'lowKashida', 'thaiDistribute', 'left', 'right']);

// Rà các lỗi cấu trúc OOXML đã từng làm Word báo "Word experienced an error trying to open the file".
function checkDocxStructure(documentXml, zipPartNames) {
    const issues = [];
    if (zipPartNames) {
        DOCX_REQUIRED_PARTS.forEach(part => { if (!zipPartNames.includes(part)) issues.push(`Cấu trúc OOXML: thiếu thành phần ${part} trong gói .docx`); });
    }
    // w:jc (ST_Jc): chỉ nhận start/center/end/both/...; "justify" không hợp lệ
    let m;
    const jcRe = /<w:jc\b[^>]*\bw:val="([^"]*)"/g;
    while ((m = jcRe.exec(documentXml)) !== null) {
        if (!JC_ALLOWED.has(m[1])) { issues.push(`Cấu trúc OOXML: w:jc nhận giá trị không hợp lệ '${m[1]}' (schema ST_Jc)`); break; }
    }
    // w:pgMar: đủ thuộc tính bắt buộc, kể cả w:gutter
    const pgRe = /<w:pgMar\b([^>]*)\/?>/g;
    while ((m = pgRe.exec(documentXml)) !== null) {
        const missing = ['top', 'right', 'bottom', 'left', 'header', 'footer', 'gutter'].filter(a => !new RegExp(`\\bw:${a}="`).test(m[1]));
        if (missing.length) { issues.push('Cấu trúc OOXML: w:pgMar thiếu thuộc tính bắt buộc ' + missing.map(a => 'w:' + a).join(', ')); break; }
    }
    // w:trPr: cantSplit (và các phần tử khác của CT_TrPrBase) phải đứng trước tblHeader
    const trPrRe = /<w:trPr>([\s\S]*?)<\/w:trPr>/g;
    while ((m = trPrRe.exec(documentXml)) !== null) {
        const ih = m[1].indexOf('<w:tblHeader');
        const ic = m[1].indexOf('<w:cantSplit');
        if (ih >= 0 && ic >= 0 && ic > ih) { issues.push('Cấu trúc OOXML: w:trPr sai thứ tự con (w:cantSplit phải đứng trước w:tblHeader)'); break; }
    }
    // w:tcMar: thứ tự con theo CT_TcMar là top, start, left, bottom, end, right
    const order = { top: 0, start: 1, left: 2, bottom: 3, end: 4, right: 5 };
    const tcMarRe = /<w:tcMar>([\s\S]*?)<\/w:tcMar>/g;
    while ((m = tcMarRe.exec(documentXml)) !== null) {
        const kids = (m[1].match(/<w:(top|start|left|bottom|end|right)\b/g) || []).map(t => order[t.slice(3)]);
        let okOrder = true;
        for (let i = 1; i < kids.length; i++) if (kids[i] < kids[i - 1]) okOrder = false;
        if (!okOrder) { issues.push('Cấu trúc OOXML: w:tcMar sai thứ tự con (top, left, bottom, right)'); break; }
    }
    return issues;
}

function verifyExportedDocxXml(documentXml, allRuns, docMetadata, teamKey, roster, zipPartNames) {
    if (!roster) roster = (officersByTeam && officersByTeam[teamKey]) ? officersByTeam[teamKey] : getTeam(teamKey).defaultOfficers;
    if (!docMetadata) docMetadata = {};
    const fields = {};
    VERIFY_FIELDS.forEach(([k, lab]) => { fields[k] = { label: lab, checked: 0, issues: [] }; });
    const report = {
        team: teamKey, teamLabel: getTeam(teamKey).label, ok: false,
        shiftsExpected: 0, shiftsExported: 0, shiftsChecked: 0,
        missing: [], extra: [], duplicates: [], sharedShifts: [],
        fields, metaIssues: [], classificationWarnings: (docMetadata.warnings || []).slice()
    };
    const parsed = parseDocxXmlString(documentXml);
    const gotShifts = extractExportedShifts(parsed);
    if (!gotShifts) {
        report.metaIssues.push("Không tìm thấy bảng Kế hoạch 6 cột trong file Word xuất ra.");
        report.totalIssues = 1;
        return report;
    }
    const expDays = buildExpectedShiftsFromRuns(allRuns, teamKey, roster);
    const known = allKnownRoster(roster);
    const expected = [];
    expDays.forEach(d => d.shifts.forEach(sh => expected.push(sh)));
    report.shiftsExpected = expected.length;
    report.shiftsExported = gotShifts.length;

    const cross = getCrossTeamRosters();
    Object.keys(TEAMS).forEach(ok => {
        if (ok === teamKey) return;
        const otherRoster = (ok === teamKey) ? roster : (cross[ok] || TEAMS[ok].defaultOfficers);
        expected.forEach(sh => {
            const cls = classifyShiftForTeam(sh.entries, ok, otherRoster);
            if (cls.included) report.sharedShifts.push(`${sh.day} — ${sh.source.toName} (${shiftLeader(sh.entries)}): xuất hiện ở cả ${getTeam(teamKey).label} và ${TEAMS[ok].label}`);
        });
    });

    const expByDay = {};
    expected.forEach(sh => { (expByDay[sh.day] = expByDay[sh.day] || []).push(sh); });
    const gotByDay = {};
    gotShifts.forEach(g => { const k = normVerifText(g.day); (gotByDay[k] = gotByDay[k] || []).push(g); });
    Object.keys(expByDay).forEach(day => {
        const exps = expByDay[day];
        const gots = gotByDay[day] || [];
        delete gotByDay[day];
        if (gots.length < exps.length) {
            exps.slice(gots.length).forEach(sh => report.missing.push(`${day} — ${sh.source.toName} (${shiftLeader(sh.entries)})`));
        } else if (gots.length > exps.length) {
            gots.slice(exps.length).forEach(g => report.extra.push(`${day} — dòng xuất thừa: ${g.col2.slice(0, 3).join(' / ')}`));
        }
        const n = Math.min(exps.length, gots.length);
        for (let i = 0; i < n; i++) {
            VERIFY_FIELDS.forEach(([k]) => { fields[k].checked++; });
            verifyShiftPair(exps[i], gots[i], i + 1, known, fields);
            report.shiftsChecked++;
        }
    });
    Object.keys(gotByDay).forEach(day => {
        gotByDay[day].forEach(g => report.extra.push(`${day} — dòng ngày không có trong KH tổng: ${g.col2.slice(0, 3).join(' / ')}`));
    });

    const sigOf = rec => `${normVerifText(rec.day)}|${(rec.col2 || []).join(' | ')}|${(rec.col4 || []).join(' | ')}`;
    const countBy = arr => { const m = new Map(); arr.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return m; };
    const gotSig = countBy(gotShifts.map(sigOf));
    const expSig = countBy(expected.map(sigOf));
    gotSig.forEach((cnt, sig) => {
        if (cnt > (expSig.get(sig) || 0)) {
            const parts = sig.split('|');
            report.duplicates.push(`${parts[0]} — ca bị xuất lặp ${cnt} lần: ${parts.slice(1, 3).join(' / ')}`);
        }
    });

    // Đối chiếu siêu dữ liệu / thể thức
    const chunks = [];
    (parsed.paragraphs || []).forEach(p => chunks.push(p));
    (parsed.tables || []).forEach(tbl => tbl.forEach(row => row.forEach(cell => cell.paras.forEach(pr => chunks.push(pr.map(r => r.text).join(''))))));
    const allText = normVerifText(chunks.join(' '));
    const metaChecks = [
        ['formCode', 'Mã biểu mẫu'],
        ['formNote', 'Ghi chú biểu mẫu'],
        ['agencyDept', 'Tên cơ quan'],
        ['agencyTeam', 'Tên đội'],
        ['headerDate', 'Ngày ban hành'],
        ['title', 'Tiêu đề'],
        ['dateRange', 'Khoảng thời gian'],
        ['introText', 'Căn cứ (mục 1)'],
        ['section2Heading', 'Tiêu đề mục 2'],
        ['section2Text', 'Nội dung mục 2'],
        ['signerLanhDaoTitle', 'Chức vụ lãnh đạo'],
        ['signerLanhDao', 'Người ký lãnh đạo'],
        ['signerDoiTruongTitle', 'Chức vụ đội trưởng'],
        ['signerDoiTruong', 'Người ký đội trưởng']
    ];
    metaChecks.forEach(([key, label]) => {
        const val = normVerifText(docMetadata[key] || '');
        if (!val) return;
        if (!allText.includes(val)) report.metaIssues.push(`Thiếu/sai ${label}: '${val.slice(0, 80)}' không có trong file Word xuất ra`);
    });
    if (normVerifText(docMetadata.noiNhan || '') && !allText.includes('Nơi nhận')) {
        report.metaIssues.push("Thiếu mục 'Nơi nhận' trong file Word xuất ra");
    }

    // Kiểm tra cấu trúc OOXML (ISO/IEC 29500-1): các lỗi này làm Microsoft Word từ chối mở file
    report.metaIssues.push(...checkDocxStructure(documentXml, zipPartNames || null));

    report.totalIssues = Object.keys(fields).reduce((n, k) => n + fields[k].issues.length, 0)
        + report.missing.length + report.extra.length + report.duplicates.length + report.metaIssues.length;
    report.ok = report.totalIssues === 0 && report.shiftsExpected === report.shiftsExported && report.shiftsChecked === report.shiftsExpected;
    return report;
}

function formatVerificationReport(report) {
    const lines = [];
    const teamLabel = report.teamLabel || '';
    if (report.ok) {
        lines.push(`Tự kiểm tra file Word với KH tổng (${teamLabel}): ${report.shiftsChecked}/${report.shiftsExpected} ca khớp đủ 8 trường.`);
    } else {
        lines.push(`Tự kiểm tra file Word với KH tổng (${teamLabel}): ${report.shiftsChecked}/${report.shiftsExpected} ca đã đối chiếu, CÒN ${report.totalIssues || 0} sai lệch chưa xác nhận!`);
    }
    VERIFY_FIELDS.forEach(([k, lab]) => {
        const f = report.fields[k] || { issues: [], checked: 0 };
        lines.push(`- ${lab}: ${f.issues.length === 0 ? 'khớp' : f.issues.length + ' lỗi'} (${f.checked} ca)`);
    });
    if (report.missing.length) lines.push('- Ca thiếu: ' + report.missing.join('; '));
    if (report.extra.length) lines.push('- Dòng thừa: ' + report.extra.join('; '));
    if (report.duplicates.length) lines.push('- Ca trùng: ' + report.duplicates.join('; '));
    if (report.sharedShifts.length) lines.push('- Ca xuất hiện ở nhiều tổ: ' + report.sharedShifts.join('; '));
    VERIFY_FIELDS.forEach(([k, lab]) => {
        (report.fields[k].issues || []).forEach(msg => lines.push(`- [${lab}] ${msg}`));
    });
    (report.metaIssues || []).forEach(msg => lines.push(`- [Thể thức] ${msg}`));
    return lines.join('\n');
}

function renderVerificationPanel(report, prefix = '') {
    const panel = document.getElementById('check-verification');
    if (!panel) return;
    panel.querySelectorAll(`[data-verif-team="${report.team}"]`).forEach(el => el.remove());
    const wrap = document.createElement('div');
    wrap.className = 'mb-2';
    wrap.dataset.verifTeam = report.team || '';
    const title = document.createElement('div');
    title.className = report.ok ? 'text-sm font-bold text-emerald-800' : 'text-sm font-bold text-red-800';
    title.innerText = (prefix ? prefix + ': ' : '') + (report.ok
        ? `Đã kiểm tra file Word vừa xuất với KH tổng: ${report.shiftsChecked}/${report.shiftsExpected} ca khớp đủ 8 trường.`
        : `File Word vừa xuất CHƯA khớp hoàn toàn với KH tổng: ${report.shiftsChecked}/${report.shiftsExpected} ca đã đối chiếu, còn ${report.totalIssues || 0} sai lệch chưa xác nhận.`);
    wrap.appendChild(title);
    const detail = document.createElement('pre');
    detail.className = 'mt-1 text-xs whitespace-pre-wrap max-h-56 overflow-auto ' + (report.ok ? 'text-slate-700' : 'text-red-800');
    detail.innerText = formatVerificationReport(report);
    wrap.appendChild(detail);
    panel.appendChild(wrap);
}

function clearVerificationPanel() {
    const panel = document.getElementById('check-verification');
    if (panel) panel.innerHTML = '';
}

function renderAllClassificationPanel() {
    const panel = document.getElementById('check-classification');
    if (!panel) return;
    panel.innerHTML = '';
    const all = window._allTeamsSchedule || {};
    const lines = [];
    (currentDocMetadata && currentDocMetadata.warnings ? currentDocMetadata.warnings : []).forEach(w => lines.push('- ' + w));
    Object.keys(TEAMS).forEach(k => {
        (all[k] || []).forEach(day => (day.tvTos || []).forEach((sh, i) => {
            if (sh.needsConfirm) lines.push(`- ${TEAMS[k].label}: ${day.day} — Tổ ${i + 1} (${sh.matchedOfficers.join(', ')}): ca tạm giữ cần xác nhận`);
        }));
    });
    if (!lines.length) return;
    const title = document.createElement('div');
    title.className = 'text-sm font-bold text-amber-800';
    title.innerText = 'Cảnh báo phân loại ca: cần xác nhận trước khi dùng chính thức';
    panel.appendChild(title);
    const pre = document.createElement('pre');
    pre.className = 'mt-1 text-xs whitespace-pre-wrap text-amber-900';
    pre.innerText = lines.join('\n');
    panel.appendChild(pre);
}

function renderClassificationPanel(schedule, teamLabel) {
    const panel = document.getElementById('check-classification');
    if (!panel) return;
    const warnings = (currentDocMetadata && currentDocMetadata.warnings) ? currentDocMetadata.warnings.slice() : [];
    const pending = [];
    (schedule || []).forEach(day => (day.tvTos || []).forEach((sh, i) => {
        if (sh.needsConfirm) pending.push(`${day.day} — Tổ ${i + 1} (${sh.matchedOfficers.join(', ')})`);
    }));
    panel.innerHTML = '';
    const hasContent = warnings.length > 0 || pending.length > 0;
    const box = document.getElementById('check-panel');
    const verifEl = document.getElementById('check-verification');
    if (box) box.classList.toggle('hidden', !hasContent && !(verifEl && verifEl.innerHTML.trim()));
    if (!hasContent) return;
    const title = document.createElement('div');
    title.className = 'text-sm font-bold text-amber-800';
    title.innerText = `Cảnh báo phân loại ca${teamLabel ? ' — ' + teamLabel : ''}: cần xác nhận trước khi dùng chính thức`;
    panel.appendChild(title);
    const pre = document.createElement('pre');
    pre.className = 'mt-1 text-xs whitespace-pre-wrap text-amber-900';
    const lines = [];
    warnings.forEach(w => lines.push('- ' + w));
    if (pending.length) lines.push('- Ca tạm giữ cần xác nhận điều động/phối hợp: ' + pending.join('; '));
    pre.innerText = lines.join('\n');
    panel.appendChild(pre);
}

function showCheckPanel() {
    const box = document.getElementById('check-panel');
    if (box) box.classList.remove('hidden');
}


// Strict OpenXML Helpers for Word Document Export (Complies with ISO/IEC 29500 XSD Schema)
function makeRPr(font = "Times New Roman", bold = false, italic = false, sz = 20, vertAlign = null) {
    let xml = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>`;
    if (bold) xml += `<w:b/><w:bCs/>`;
    if (italic) xml += `<w:i/><w:iCs/>`;
    xml += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
    if (vertAlign) xml += `<w:vertAlign w:val="${vertAlign}"/>`;
    xml += `</w:rPr>`;
    return xml;
}

function makePPr(align = "left", spaceAfter = 40, spaceBefore = 0, lineSpacing = 240) {
    // ST_Jc (ISO/IEC 29500-1) chỉ nhận start/center/end/both/...; "justify" KHÔNG hợp lệ -> Word từ chối mở file.
    if (align === "justify") align = "both";
    let xml = `<w:pPr><w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="${lineSpacing}" w:lineRule="auto"/>`;
    if (align !== "left") xml += `<w:jc w:val="${align}"/>`;
    xml += `</w:pPr>`;
    return xml;
}

function makeTcPr(widthDxa, vMerge = null, gridSpan = null, shading = null, vAlign = "top", borders = true) {
    let xml = `<w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/>`;
    if (gridSpan && gridSpan > 1) xml += `<w:gridSpan w:val="${gridSpan}"/>`;
    if (vMerge === "restart") xml += `<w:vMerge w:val="restart"/>`;
    else if (vMerge === "continue") xml += `<w:vMerge/>`;

    if (borders) {
        xml += `<w:tcBorders>
            <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
            <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
            <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
            <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        </w:tcBorders>`;
    }
    if (shading) xml += `<w:shd w:val="clear" w:fill="${shading}"/>`;
    // Thứ tự con của CT_TcMar theo schema: top, (start, left), bottom, (end, right)
    xml += `<w:tcMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar>`;
    if (vAlign) xml += `<w:vAlign w:val="${vAlign}"/>`;
    xml += `</w:tcPr>`;
    return xml;
}

// Export Word Document (.docx)
async function exportDocxFile(schedule, teamKey) {
    if (!schedule || schedule.length === 0) {
        alert("Vui lòng tải lên và xử lý file PDF trước khi xuất Word!");
        return;
    }

    try {
        const zip = new JSZip();

        // 1. [Content_Types].xml
        const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>
</Types>`;

        // 2. Root _rels/.rels (Target="word/document.xml")
        const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

        // 3. Document _rels: word/_rels/document.xml.rels
        const documentRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/>
</Relationships>`;

        // 4. word/styles.xml
        const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="24"/>
        <w:szCs w:val="24"/>
        <w:lang w:val="vi-VN"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="table" w:default="1" w:styleId="TableNormal">
    <w:name w:val="Normal Table"/>
    <w:tblPr>
      <w:tblBorders>
        <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
      </w:tblBorders>
    </w:tblPr>
  </w:style>
</w:styles>`;

        // 5. word/fontTable.xml
        const fontTableXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:font w:name="Times New Roman">
    <w:panose1 w:val="02020603050405020304"/>
    <w:charset w:val="00"/>
    <w:family w:val="roman"/>
    <w:pitch w:val="variable"/>
  </w:font>
</w:fonts>`;

        let tableRowsXml = '';

        // Header Row 1: "Nội dung"
        const r1TcPr = makeTcPr(15000, null, 6, "D9E1F2", "center", true);
        const r1PPr = makePPr("center", 0, 0, 240);
        const r1RPr = makeRPr("Times New Roman", true, false, 24);
        tableRowsXml += `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr><w:tc>${r1TcPr}<w:p>${r1PPr}<w:r>${r1RPr}<w:t>Nội dung</w:t></w:r></w:p></w:tc></w:tr>`;

        // Row 2: Headers
        const colHeaders = [
            { t: "Ngày, tháng", w: 1300 },
            { t: "Tổ Cảnh sát\ngiao thông", w: 2200 },
            { t: "Lực lượng CS khác,\nCAX được huy động", w: 1300 },
            { t: "Hình thức tuần tra,\nkiểm soát", w: 3600 },
            { t: "Nhiệm vụ", w: 2900 },
            { t: "Sử dụng xe tuần tra, kiểm soát,\nphương tiện, thiết bị kỹ thuật,\nnghiệp vụ, vũ khí, công cụ hỗ trợ", w: 3700 }
        ];

        tableRowsXml += `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>`;
        colHeaders.forEach(ch => {
            const tcPr = makeTcPr(ch.w, null, null, "F2F2F2", "center", true);
            const linesXml = ch.t.split('\n').map(l => {
                const pPr = makePPr("center", 20, 0, 240);
                const rPr = makeRPr("Times New Roman", true, false, 20);
                return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
            }).join('');
            tableRowsXml += `<w:tc>${tcPr}${linesXml}</w:tc>`;
        });
        tableRowsXml += `</w:tr>`;

        // Body Rows
        schedule.forEach(day => {
            if (!day.tvTos || day.tvTos.length === 0) return;

            day.tvTos.forEach((s, idx) => {
                tableRowsXml += `<w:tr>`;

                // Col 1: Date with vMerge
                if (idx === 0) {
                    const tcPr = makeTcPr(1300, "restart", null, null, "center", true);
                    const p1Pr = makePPr("center", 10, 0, 200);
                    const r1Pr = makeRPr("Times New Roman", true, false, 20);
                    const p2Pr = makePPr("center", 0, 0, 200);
                    const r2Pr = makeRPr("Times New Roman", true, false, 18);
                    tableRowsXml += `<w:tc>${tcPr}<w:p>${p1Pr}<w:r>${r1Pr}<w:t>${escapeXml(day.day)}</w:t></w:r></w:p><w:p>${p2Pr}<w:r>${r2Pr}<w:t>${escapeXml(day.date)}</w:t></w:r></w:p></w:tc>`;
                } else {
                    const tcPr = makeTcPr(1300, "continue", null, null, "center", true);
                    const pPr = makePPr("left", 0, 0, 200);
                    tableRowsXml += `<w:tc>${tcPr}<w:p>${pPr}</w:p></w:tc>`;
                }

                tableRowsXml += makeDocxXmlCol2(s.col2Lines, 2200, 20);
                tableRowsXml += makeDocxXmlGeneral(s.col3Lines, 1300, 18);
                tableRowsXml += makeDocxXmlWithSuperscript(s.col4Lines, 3600, 18);
                tableRowsXml += makeDocxXmlGeneral(s.col5Lines, 2900, 18);
                tableRowsXml += makeDocxXmlCol6(s.col6Lines, 3700, 18);

                tableRowsXml += `</w:tr>`;
            });
        });

        // Lấy siêu dữ liệu trích từ chính KH tổng (không dùng nội dung mẫu cứng)
        const md = currentDocMetadata || {};
        const agencyDept = md.agencyDept || "";
        const agencyTeam = md.agencyTeam || "";
        const headerDate = md.headerDate || "";
        const docTitle = md.title || "";
        const dateRange = md.dateRange || "";
        const formCode = md.formCode || "";
        const formNote = md.formNote || "";
        const introText = md.introText || "";
        const sec2Heading = md.section2Heading || "2. Thực hiện yêu cầu, nhiệm vụ khác của Trưởng phòng (nếu có):";
        const sec2Text = md.section2Text || "";
        const signerLD = md.signerLanhDao || "";
        const signerDT = md.signerDoiTruong || "";
        const signerLDTitles = (md.signerLanhDaoTitle || "").split('\n').map(x => x.trim()).filter(Boolean);
        const signerDTTitles = (md.signerDoiTruongTitle || "").split('\n').map(x => x.trim()).filter(Boolean);
        const noiNhanLines = (md.noiNhan || "").split('\n').map(x => x.trim()).filter(Boolean);
        let introXml = '';
        if (introText) {
            introXml = `<w:p>${makePPr("both", 40, 0, 240)}<w:r>${makeRPr("Times New Roman", false, false, 22)}<w:t xml:space="preserve">${escapeXml(introText)}</w:t></w:r></w:p>`;
        }
        let afterTableXml = '';
        if (sec2Heading || sec2Text) {
            afterTableXml += `<w:p>${makePPr("left", 0, 40, 240)}<w:r>${makeRPr("Times New Roman", true, false, 22)}<w:t>${escapeXml(sec2Heading || "2. Thực hiện yêu cầu, nhiệm vụ khác của Trưởng phòng (nếu có):")}</w:t></w:r></w:p>`;
            if (sec2Text) {
                afterTableXml += `<w:p>${makePPr("justify", 40, 0, 240)}<w:r>${makeRPr("Times New Roman", false, false, 22)}<w:t xml:space="preserve">${escapeXml(sec2Text)}</w:t></w:r></w:p>`;
            }
        }
        const signerTitleRuns = titles => titles.map(l => `<w:p>${makePPr("center", 0, 0, 240)}<w:r>${makeRPr("Times New Roman", true, false, 22)}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`).join('');
        if (signerLDTitles.length || signerDTTitles.length || signerLD || signerDT) {
            const blanks = `<w:p>${makePPr("center", 0, 0, 240)}</w:p>`;
            const leftCell = signerTitleRuns(signerLDTitles) + blanks + blanks + blanks + blanks + (signerLD ? `<w:p>${makePPr("center", 0, 0, 240)}<w:r>${makeRPr("Times New Roman", true, false, 22)}<w:t>${escapeXml(signerLD)}</w:t></w:r></w:p>` : '');
            const rightCell = signerTitleRuns(signerDTTitles) + blanks + blanks + blanks + blanks + (signerDT ? `<w:p>${makePPr("center", 0, 0, 240)}<w:r>${makeRPr("Times New Roman", true, false, 22)}<w:t>${escapeXml(signerDT)}</w:t></w:r></w:p>` : '');
            afterTableXml += `<w:tbl><w:tblPr><w:tblW w:w="15000" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="8000"/><w:gridCol w:w="7000"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="8000" w:type="dxa"/></w:tcPr>${leftCell}</w:tc><w:tc><w:tcPr><w:tcW w:w="7000" w:type="dxa"/></w:tcPr>${rightCell}</w:tc></w:tr></w:tbl>`;
        }
        if (noiNhanLines.length) {
            afterTableXml += noiNhanLines.map((ln, i) => `<w:p>${makePPr("left", 0, 0, 240)}<w:r>${makeRPr("Times New Roman", false, i === 0, 20)}<w:t>${escapeXml(ln)}</w:t></w:r></w:p>`).join('');
        }
        const formBlockXml = `<w:p>${makePPr("right", 30, 0, 200)}<w:r>${makeRPr("Times New Roman", true, false, 20)}<w:t>${escapeXml(formCode)}</w:t></w:r>${formNote ? `<w:r><w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:br/></w:r><w:r>${makeRPr("Times New Roman", false, true, 16)}<w:t>${escapeXml(formNote)}</w:t></w:r>` : ''}</w:p>`;

        // 6. word/document.xml (Completely free of raw \n in <w:t>)
        const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${formBlockXml}
    <w:tbl>
        <w:tblPr>
            <w:tblW w:w="15000" w:type="dxa"/>
            <w:jc w:val="center"/>
            <w:tblBorders>
                <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
            </w:tblBorders>
        </w:tblPr>
        <w:tblGrid>
            <w:gridCol w:w="7000"/>
            <w:gridCol w:w="8000"/>
        </w:tblGrid>
        <w:tr>
            <w:tc>
                <w:tcPr><w:tcW w:w="7000" w:type="dxa"/></w:tcPr>
                <w:p>${makePPr("center", 20, 0, 200)}<w:r>${makeRPr("Times New Roman", false, false, 22)}<w:t>${escapeXml(agencyDept)}</w:t></w:r></w:p>
                <w:p>${makePPr("center", 10, 0, 200)}<w:r>${makeRPr("Times New Roman", true, false, 22)}<w:t>${escapeXml(agencyTeam)}</w:t></w:r></w:p>
            </w:tc>
            <w:tc>
                <w:tcPr><w:tcW w:w="8000" w:type="dxa"/></w:tcPr>
                <w:p>${makePPr("center", 20, 0, 200)}<w:r>${makeRPr("Times New Roman", true, false, 22)}<w:t>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</w:t></w:r></w:p>
                <w:p>${makePPr("center", 30, 0, 200)}<w:r>${makeRPr("Times New Roman", true, false, 22)}<w:t>Độc lập - Tự do - Hạnh phúc</w:t></w:r></w:p>
                <w:p>${makePPr("center", 20, 0, 200)}<w:r>${makeRPr("Times New Roman", false, true, 20)}<w:t>${escapeXml(headerDate)}</w:t></w:r></w:p>
            </w:tc>
        </w:tr>
    </w:tbl>
    <w:p>
        ${makePPr("center", 20, 50, 200)}
        <w:r>${makeRPr("Times New Roman", true, false, 28)}<w:t>${escapeXml(docTitle)}</w:t></w:r>
    </w:p>
    <w:p>
        ${makePPr("center", 60, 0, 200)}
        <w:r>${makeRPr("Times New Roman", true, true, 22)}<w:t>${escapeXml(dateRange)}</w:t></w:r>
    </w:p>
    ${introXml}
    <w:tbl>
        <w:tblPr>
            <w:tblW w:w="15000" w:type="dxa"/>
            <w:jc w:val="center"/>
            <w:tblBorders>
                <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
                <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
            </w:tblBorders>
        </w:tblPr>
        <w:tblGrid>
            <w:gridCol w:w="1300"/>
            <w:gridCol w:w="2200"/>
            <w:gridCol w:w="1300"/>
            <w:gridCol w:w="3600"/>
            <w:gridCol w:w="2900"/>
            <w:gridCol w:w="3700"/>
        </w:tblGrid>
        ${tableRowsXml}
    </w:tbl>
    ${afterTableXml}
    <w:sectPr>
        <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
        <w:pgMar w:top="720" w:bottom="720" w:left="900" w:right="900" w:header="360" w:footer="360" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

        // Tự kiểm tra file Word vừa tạo so với KH tổng (đọc trực tiếp document.xml)
        let verifyReport = null;
        try {
            const verifyRuns = window._lastAllRuns || [];
            if (verifyRuns.length && typeof verifyExportedDocxXml === 'function') {
                verifyReport = verifyExportedDocxXml(documentXml, verifyRuns, md, teamKey, officersByTeam[teamKey] || getTeam(teamKey).defaultOfficers, ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml', 'word/fontTable.xml']);
                showCheckPanel();
                renderVerificationPanel(verifyReport, getTeam(teamKey).label);
                window._lastVerificationByTeam = window._lastVerificationByTeam || {};
                window._lastVerificationByTeam[teamKey] = verifyReport;
            }
        } catch (vErr) {
            console.error('Lỗi tự kiểm tra file Word:', vErr);
            verifyReport = { ok: false, team: teamKey, teamLabel: getTeam(teamKey).label, shiftsChecked: 0, shiftsExpected: 0, totalIssues: 1, fields: {}, missing: [], extra: [], duplicates: [], sharedShifts: [], metaIssues: ['Không chạy được bộ tự kiểm tra: ' + vErr.message], classificationWarnings: [] };
            showCheckPanel();
            renderVerificationPanel(verifyReport, getTeam(teamKey).label);
        }

        zip.file('[Content_Types].xml', contentTypesXml);
        zip.file('_rels/.rels', rootRelsXml);
        zip.file('word/_rels/document.xml.rels', documentRelsXml);
        zip.file('word/document.xml', documentXml);
        zip.file('word/styles.xml', stylesXml);
        zip.file('word/fontTable.xml', fontTableXml);

        const blob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(blob);
        const exportFileName = getExportFileName(teamKey);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${exportFileName}.docx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        return verifyReport;

    } catch (err) {
        console.error(err);
        alert("Lỗi khi tạo file Word: " + err.message);
        return null;
    }
}

btnExportDocx.addEventListener('click', () => exportDocxFile(parsedSchedule, currentTeamKey));

const btnExportAllDocx = document.getElementById('btn-export-all-docx');
if (btnExportAllDocx) {
    btnExportAllDocx.addEventListener('click', async () => {
        if (!window._lastAllRuns || !currentDocMetadata) {
            alert("Vui lòng tải lên và xử lý file PDF trước khi xuất Word!");
            return;
        }
        btnExportAllDocx.disabled = true;
        try {
            const teamKeys = Object.keys(TEAMS);
            for (let i = 0; i < teamKeys.length; i++) {
                const key = teamKeys[i];
                const schedule = parseWeeklyScheduleFromRuns(window._lastAllRuns, currentDocMetadata, key, officersByTeam[key] || TEAMS[key].defaultOfficers);
                await exportDocxFile(schedule, key);
                // Giãn cách giữa 2 file để trình duyệt không chặn tải xuống
                if (i < teamKeys.length - 1) await new Promise(r => setTimeout(r, 400));
            }
        } finally {
            btnExportAllDocx.disabled = false;
        }
    });
}

function escapeXml(unsafe) {
    if (!unsafe) return '';
    let s = String(unsafe).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
    return s.replace(/[<>&'"]/g, (c) => {
        switch (c) {
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '&': return '&amp;';
            case '\'': return '&apos;';
            case '"': return '&quot;';
            default: return c;
        }
    });
}

function makeDocxXmlCol2(lines, widthDxa, fontSize = 20) {
    if (!lines || lines.length === 0) {
        const tcPr = makeTcPr(widthDxa, null, null, null, "top", true);
        const pPr = makePPr("left", 0, 0, 200);
        return `<w:tc>${tcPr}<w:p>${pPr}</w:p></w:tc>`;
    }

    const tcPr = makeTcPr(widthDxa, null, null, null, "top", true);
    const parasXml = lines.map(l => {
        l = l.trim();
        l = l.replace(/\bTổ\s+(\d)\s+(\d)\b/g, 'Tổ $1$2');
        const pPr = makePPr("left", 15, 0, 200);

        if (/^Tổ\s+\d+/i.test(l)) {
            const rPr = makeRPr("Times New Roman", true, false, fontSize);
            return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
        }

        if (l === 'Tổ trưởng' || l === 'Tổ viên' || l === 'Tổ  viên' || l === 'Tổ phó') {
            const rPr = makeRPr("Times New Roman", false, false, fontSize);
            return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
        }

        const m = l.match(/^(.*?)(Tổ\s+trưởng|Tổ\s+viên|Tổ\s+phó)$/i);
        if (m) {
            const namePart = m[1].trim();
            const rolePart = m[2].trim();
            const r1Pr = makeRPr("Times New Roman", true, false, fontSize);
            const r2Pr = makeRPr("Times New Roman", false, false, fontSize);
            return `<w:p>${pPr}<w:r>${r1Pr}<w:t xml:space="preserve">${escapeXml(namePart)} </w:t></w:r><w:r>${r2Pr}<w:t>${escapeXml(rolePart)}</w:t></w:r></w:p>`;
        }

        if (/^\d+\.\s*(Đ\/c|[A-ZÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬ])/i.test(l) || l.includes('Đ/c')) {
            const rPr = makeRPr("Times New Roman", true, false, fontSize);
            return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
        }

        const rPr = makeRPr("Times New Roman", false, false, fontSize);
        return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
    }).join('');

    return `<w:tc>${tcPr}${parasXml}</w:tc>`;
}

function makeDocxXmlWithSuperscript(lines, widthDxa, fontSize = 18) {
    if (!lines || lines.length === 0) {
        const tcPr = makeTcPr(widthDxa, null, null, null, "top", true);
        const pPr = makePPr("left", 0, 0, 200);
        return `<w:tc>${tcPr}<w:p>${pPr}</w:p></w:tc>`;
    }

    const tcPr = makeTcPr(widthDxa, null, null, null, "top", true);
    const parasXml = lines.map(l => {
        l = l.trim();
        const pPr = makePPr("left", 15, 0, 200);

        // 1. Full bold lines: headers
        if (isHeaderLine(l)) {
            return `<w:p>${pPr}${formatDocxChainageRuns(l, true, fontSize)}</w:p>`;
        }

        // 2. Lines starting with - and having colon: In đậm từ đầu dòng đến dấu :
        if (l.startsWith('-') && l.includes(':')) {
            const colonIdx = l.indexOf(':');
            const prefix = l.substring(0, colonIdx + 1);
            const content = l.substring(colonIdx + 1).trim();
            const r1Pr = makeRPr("Times New Roman", true, false, fontSize);
            return `<w:p>${pPr}<w:r>${r1Pr}<w:t xml:space="preserve">${escapeXml(prefix)} </w:t></w:r>${formatDocxChainageRuns(content, false, fontSize)}</w:p>`;
        }

        return `<w:p>${pPr}${formatDocxChainageRuns(l, false, fontSize)}</w:p>`;
    }).join('');

    return `<w:tc>${tcPr}${parasXml}</w:tc>`;
}

function formatDocxChainageRuns(text, isBold, fontSize) {
    const pattern = /(Km\s+\d+|\d+)(\+\d+)/gi;
    let pos = 0;
    let runsXml = '';
    let match;

    while ((match = pattern.exec(text)) !== null) {
        const start = match.index;
        const end = pattern.lastIndex;

        if (start > pos) {
            const rPr = makeRPr("Times New Roman", isBold, false, fontSize);
            runsXml += `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text.substring(pos, start))}</w:t></w:r>`;
        }

        const kmPart = match[1];
        const plusPart = match[2];

        const kmRPr = makeRPr("Times New Roman", isBold, false, fontSize);
        const plusRPr = makeRPr("Times New Roman", isBold, false, fontSize - 4, "superscript");

        runsXml += `<w:r>${kmRPr}<w:t xml:space="preserve">${escapeXml(kmPart)}</w:t></w:r>`;
        runsXml += `<w:r>${plusRPr}<w:t xml:space="preserve">${escapeXml(plusPart)}</w:t></w:r>`;

        pos = end;
    }

    if (pos < text.length) {
        const rPr = makeRPr("Times New Roman", isBold, false, fontSize);
        runsXml += `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text.substring(pos))}</w:t></w:r>`;
    }

    return runsXml || `<w:r>${makeRPr("Times New Roman", isBold, false, fontSize)}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function makeDocxXmlCol6(lines, widthDxa, fontSize = 18) {
    if (!lines || lines.length === 0) {
        const tcPr = makeTcPr(widthDxa, null, null, null, "top", true);
        const pPr = makePPr("left", 0, 0, 200);
        return `<w:tc>${tcPr}<w:p>${pPr}</w:p></w:tc>`;
    }

    const tcPr = makeTcPr(widthDxa, null, null, null, "top", true);
    const parasXml = lines.map(l => {
        l = l.trim();
        const pPr = makePPr("left", 15, 0, 200);

        // 1. Vehicle headers or general header: Full bold
        if (isHeaderLine(l) || l.startsWith('*') || /\d{2}[A-Z]\d?\s*-\s*[\d\.]+/.test(l)) {
            const rPr = makeRPr("Times New Roman", true, false, fontSize);
            return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
        }

        // 2. Lines starting with - and having colon: In đậm từ đầu dòng đến dấu :
        if (l.startsWith('-') && l.includes(':')) {
            const colonIdx = l.indexOf(':');
            const prefix = l.substring(0, colonIdx + 1);
            const content = l.substring(colonIdx + 1).trim();
            const r1Pr = makeRPr("Times New Roman", true, false, fontSize);
            const r2Pr = makeRPr("Times New Roman", false, false, fontSize);
            return `<w:p>${pPr}<w:r>${r1Pr}<w:t xml:space="preserve">${escapeXml(prefix)} </w:t></w:r><w:r>${r2Pr}<w:t>${escapeXml(content)}</w:t></w:r></w:p>`;
        }

        const rPr = makeRPr("Times New Roman", false, false, fontSize);
        return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
    }).join('');

    return `<w:tc>${tcPr}${parasXml}</w:tc>`;
}

function makeDocxXmlGeneral(lines, widthDxa, fontSize = 18) {
    if (!lines || lines.length === 0) {
        const tcPr = makeTcPr(widthDxa, null, null, null, "top", true);
        const pPr = makePPr("left", 0, 0, 200);
        return `<w:tc>${tcPr}<w:p>${pPr}</w:p></w:tc>`;
    }

    const tcPr = makeTcPr(widthDxa, null, null, null, "top", true);
    const parasXml = lines.map(l => {
        l = l.trim();
        const pPr = makePPr("left", 15, 0, 200);

        // 1. Headers: Full bold
        if (isHeaderLine(l)) {
            const rPr = makeRPr("Times New Roman", true, false, fontSize);
            return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
        }

        // 2. Lines starting with - and having colon: In đậm từ đầu dòng đến dấu :
        if (l.startsWith('-') && l.includes(':')) {
            const colonIdx = l.indexOf(':');
            const prefix = l.substring(0, colonIdx + 1);
            const content = l.substring(colonIdx + 1).trim();
            const r1Pr = makeRPr("Times New Roman", true, false, fontSize);
            const r2Pr = makeRPr("Times New Roman", false, false, fontSize);
            return `<w:p>${pPr}<w:r>${r1Pr}<w:t xml:space="preserve">${escapeXml(prefix)} </w:t></w:r><w:r>${r2Pr}<w:t>${escapeXml(content)}</w:t></w:r></w:p>`;
        }

        const rPr = makeRPr("Times New Roman", false, false, fontSize);
        return `<w:p>${pPr}<w:r>${rPr}<w:t>${escapeXml(l)}</w:t></w:r></w:p>`;
    }).join('');

    return `<w:tc>${tcPr}${parasXml}</w:tc>`;
}

function anyStartsWith(str, prefixes) {
    return prefixes.some(p => str.startsWith(p));
}
