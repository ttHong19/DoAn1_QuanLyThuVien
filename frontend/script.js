"use strict";

/* =====================================================
   1. CẤU HÌNH API KẾT NỐI BACKEND JAVA
===================================================== */

const BASE_API =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1"
    ? "http://localhost:8080"
    : "https://keyboards-led-ports-programmers.trycloudflare.com";

const API_BOOKS = `${BASE_API}/api/books`;
const API_CATEGORIES = `${BASE_API}/api/categories`;
const API_READERS = `${BASE_API}/api/readers`;
const API_LOANS = `${BASE_API}/api/loans`;
const API_LOANS_EXTEND = `${BASE_API}/api/loans/extend`;
const API_FINES = `${BASE_API}/api/fines`;
const API_HISTORY_LOGS = `${BASE_API}/api/history-logs`;
const API_AUTHORS = `${BASE_API}/api/authors`;
const API_LOAN_DETAILS = `${BASE_API}/api/loan-details`;
const API_STAFF = `${BASE_API}/api/staff`;

let books = [];
let categories = [];
let readers = [];
let loans = [];
let fines = [];
let historyLogs = [];
let authors = [];
let loanDetails = [];
let staffList = [];
let loanFilter = "all";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* =====================================================
   2. HÀM HỖ TRỢ
===================================================== */

function escapeHTML(value) {
  const amp = String.fromCharCode(38);
  return String(value ?? "")
    .replace(/&/g, amp + "amp;")
    .replace(/</g, amp + "lt;")
    .replace(/>/g, amp + "gt;")
    .replace(/"/g, amp + "quot;")
    .replace(/'/g, amp + "#39;");
}

function getCurrentStaffId() {
  return Number(sessionStorage.getItem("lib_staff_id") || 1);
}

function getFineRate() {
  const s = JSON.parse(localStorage.getItem("lib_settings") || "{}");
  return Number(s.finePerDay || 5000);
}

function formatMoney(val) {
  return Number(val || 0).toLocaleString("vi-VN") + " đ";
}

function today() {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function generateAutoId(prefix, list) {
  const datePart = today().replaceAll("-", "");
  const pattern = `${prefix}-${datePart}-`;

  let maxStt = 0;
  list.forEach((item) => {
    const id = String(item.id || "");
    if (id.startsWith(pattern)) {
      const stt = parseInt(id.slice(pattern.length), 10);
      if (!isNaN(stt) && stt > maxStt) {
        maxStt = stt;
      }
    }
  });

  const nextStt = String(maxStt + 1).padStart(3, "0");
  return `${pattern}${nextStt}`;
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function notify(message, success = true) {
  let toast = $("#libraryToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "libraryToast";
    document.body.appendChild(toast);
  }

  Object.assign(toast.style, {
    position: "fixed",
    right: "24px",
    bottom: "24px",
    padding: "14px 20px",
    borderRadius: "9px",
    color: "#fff",
    background: success ? "#198754" : "#dc3545",
    boxShadow: "0 6px 24px #0002",
    zIndex: "30000",
    fontSize: "14px",
  });

  toast.textContent = message;

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toast.remove(), 3000);
}

/* =====================================================
   3. KẾT NỐI DỮ LIỆU MYSQL QUA API JAVA
===================================================== */

async function fetchBooks() {
  try {
    const res = await fetch(API_BOOKS);
    books = await res.json();
    renderBooks();
    renderLoanHistory();
    updateDashboard();
  } catch (err) {
    console.error(err);
    notify("Chưa kết nối được Backend Java (cổng 8080)!", false);
  }
}

async function fetchCategories() {
  try {
    const res = await fetch(API_CATEGORIES);
    categories = await res.json();
  } catch (err) {
    console.error("Lỗi tải danh sách thể loại:", err);
  }
}

async function fetchReaders() {
  try {
    const res = await fetch(API_READERS);
    readers = await res.json();
    renderReaders();
    renderLoanHistory();
    updateDashboard();
  } catch (err) {
    console.error("Lỗi tải danh sách độc giả:", err);
  }
}

async function fetchAuthors() {
  try {
    const res = await fetch(API_AUTHORS);
    authors = await res.json();
  } catch (err) {
    console.error("Lỗi tải danh sách tác giả:", err);
  }
}

async function fetchLoans() {
  try {
    const res = await fetch(API_LOANS);
    loans = await res.json();
    renderLoans();
    renderLoanHistory();
    updateDashboard();
  } catch (err) {
    console.error("Lỗi tải danh sách phiếu mượn:", err);
  }
}

async function fetchFines() {
  try {
    const res = await fetch(API_FINES);

    if (!res.ok) {
      throw new Error("API phiếu phạt trả về lỗi: " + res.status);
    }

    fines = await res.json();

    if (!Array.isArray(fines)) {
      throw new Error("Dữ liệu phiếu phạt không đúng định dạng.");
    }

    renderFines();
    updateDashboard();
  } catch (err) {
    console.error("Lỗi tải danh sách phiếu phạt:", err);
    notify("Không tải được danh sách phiếu phạt!", false);
  }
}

async function fetchHistoryLogs() {
  try {
    const res = await fetch(API_HISTORY_LOGS);
    historyLogs = await res.json();
    renderHistoryLogs();
  } catch (err) {
    console.error("Lỗi tải nhật ký mượn trả:", err);
  }
}

async function fetchLoanDetails() {
  try {
    const res = await fetch(API_LOAN_DETAILS);
    loanDetails = await res.json();
    renderDashboardLoanDetails();
  } catch (err) {
    console.error("Lỗi tải chi tiết mượn:", err);
  }
}

async function fetchStaff() {
  try {
    const res = await fetch(API_STAFF, {
      headers: {
        "X-Role": sessionStorage.getItem("lib_role") || "THUTHU",
      },
    });
    if (!res.ok) return;
    staffList = await res.json();
    renderStaff();
  } catch (err) {
    console.error("Lỗi tải danh sách nhân viên:", err);
  }
}

function renderDashboardLoanDetails() {
  const tbody = $("#loanTableBody");
  if (!tbody) return;

  if (!loanDetails.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6">
          <div class="empty-state">
            <div class="empty-icon">
              <i class="fa-solid fa-box-open"></i>
            </div>
            <p>Hiện tại chưa có dữ liệu chi tiết mượn.</p>
          </div>
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = loanDetails
    .map(
      (item) => `
        <tr>
          <td><strong>${escapeHTML(item.loanId)}</strong></td>
          <td>${escapeHTML(item.bookId)}</td>
          <td>${escapeHTML(item.bookName)}</td>
          <td>${item.quantity}</td>
          <td>${escapeHTML(item.returnDate || "—")}</td>
          <td>
            <span style="
              padding: 3px 9px;
              border-radius: 12px;
              font-size: 11px;
              font-weight: 600;
              background: ${item.status === "Đã trả" ? "#e6f7f1" : "#fff4e5"};
              color: ${item.status === "Đã trả" ? "#19aa78" : "#e67e22"};
            ">
              ${escapeHTML(item.status)}
            </span>
          </td>
        </tr>
      `,
    )
    .join("");
}

/* =====================================================
   4. CHUYỂN TRANG - SIDEBAR - XEM CHI TIẾT
===================================================== */

const pageTitles = {
  home: "Trang chủ",
  books: "Quản lý sách",
  readers: "Quản lý độc giả",
  borrow: "Mượn - Trả",
  history: "Lịch sử mượn - trả",
  staff: "Nhân viên & Thủ thư",
  account: "Thông tin tài khoản",
  settings: "Cài đặt",
};

function showPage(pageName) {
  if (!pageTitles[pageName]) return;

  $$(".page").forEach((page) => {
    page.classList.toggle("active-page", page.id === "page-" + pageName);
  });

  $$(".menu-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.page === pageName);
  });

  const title = $("#topTitle");
  if (title) {
    title.textContent = pageTitles[pageName];
  }

  if (window.innerWidth <= 800) {
    $(".sidebar")?.classList.remove("open");
  }

  if (pageName === "borrow") {
    fetchFines();
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* =====================================================
   5. THỐNG KÊ TRANG CHỦ & DASHBOARD NGHIỆP VỤ
===================================================== */

function updateDashboard() {
  const totalBooks = books.reduce(
    (sum, book) => sum + Number(book.quantity || 0),
    0,
  );
  const totalReaders = readers.length;
  const activeLoans = loans.filter((loan) => loan.status === "Đang mượn");

  const borrowedBooks = activeLoans.reduce(
    (sum, loan) =>
      sum +
      loan.items.reduce((count, item) => count + Number(item.quantity || 0), 0),
    0,
  );

  const returnedLoans = loans.filter((loan) => loan.status === "Đã trả");
  const returnedBooks = returnedLoans.reduce(
    (sum, loan) =>
      sum +
      loan.items.reduce((count, item) => count + Number(item.quantity || 0), 0),
    0,
  );

  const values = {
    totalBooks,
    totalReaders,
    borrowedBooks,
    returnedBooks,
    loanSlips: loans.length,
    systemBooks: totalBooks,
    systemReaders: totalReaders,
    systemBorrowed: borrowedBooks,
    systemLoans: loans.length,
  };

  Object.entries(values).forEach(([id, value]) => {
    const element = $("#" + id);
    if (element) element.textContent = value;
  });

  renderDashboardOperations();
}

function renderDashboardOperations() {
  const now = new Date();
  const todayStr = today();

  const dateElement = $("#dashboardDate");
  if (dateElement) {
    dateElement.textContent = now.toLocaleDateString("vi-VN", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }

  const borrowedByBook = {};
  loans
    .filter((loan) => loan.status === "Đang mượn")
    .forEach((loan) => {
      (loan.items || []).forEach((item) => {
        borrowedByBook[item.bookId] =
          (borrowedByBook[item.bookId] || 0) + Number(item.quantity || 0);
      });
    });

  let totalCopies = 0;
  let totalBorrowed = 0;
  let availableCopies = 0;
  let outOfStock = 0;

  books.forEach((book) => {
    const quantity = Number(book.quantity || 0);
    const borrowed = borrowedByBook[book.id] || 0;
    const available = Math.max(0, quantity - borrowed);

    totalCopies += quantity;
    totalBorrowed += borrowed;
    availableCopies += available;

    if (available === 0) outOfStock++;
  });

  const inventoryValues = {
    dashTotalCopies: totalCopies,
    dashBorrowedCopies: totalBorrowed,
    dashAvailableCopies: availableCopies,
    dashOutOfStock: outOfStock,
  };

  Object.entries(inventoryValues).forEach(([id, value]) => {
    const element = $("#" + id);
    if (element) element.textContent = value.toLocaleString("vi-VN");
  });

  const overdueLoans = loans.filter(
    (loan) =>
      loan.status === "Đang mượn" && loan.dueDate && loan.dueDate < todayStr,
  );

  const dueSoonLoans = loans.filter((loan) => {
    if (loan.status !== "Đang mượn" || !loan.dueDate) return false;
    return loan.dueDate >= todayStr && loan.dueDate <= addDays(todayStr, 3);
  });

  const unpaidFines = fines.filter((f) => f.status === "CHUA_NOP");

  const lowStockBooks = books.filter((book) => {
    const available =
      Number(book.quantity || 0) - (borrowedByBook[book.id] || 0);
    return available > 0 && available <= 2;
  });

  const alerts = [];

  if (overdueLoans.length) {
    alerts.push({
      type: "danger",
      icon: "fa-clock",
      title: `${overdueLoans.length} phiếu mượn đã quá hạn`,
      detail: "Cần liên hệ độc giả để xử lý trả sách hoặc gia hạn.",
    });
  }

  if (unpaidFines.length) {
    alerts.push({
      type: "warning",
      icon: "fa-file-invoice-dollar",
      title: `${unpaidFines.length} phiếu phạt chưa thu tiền`,
      detail: "Kiểm tra danh sách xử phạt quá hạn tại mục Mượn - Trả.",
    });
  }

  if (dueSoonLoans.length) {
    alerts.push({
      type: "warning",
      icon: "fa-calendar-check",
      title: `${dueSoonLoans.length} phiếu sắp đến hạn`,
      detail: "Hạn trả trong vòng 3 ngày tới.",
    });
  }

  if (lowStockBooks.length) {
    alerts.push({
      type: "info",
      icon: "fa-book",
      title: `${lowStockBooks.length} đầu sách sắp hết`,
      detail: "Số bản có thể cho mượn còn từ 1 đến 2.",
    });
  }

  if (outOfStock > 0) {
    alerts.push({
      type: "danger",
      icon: "fa-box-open",
      title: `${outOfStock} đầu sách không còn bản khả dụng`,
      detail: "Kiểm tra các sách hết kho hoặc đang được mượn hết.",
    });
  }

  const alertCount = $("#alertCount");
  if (alertCount) alertCount.textContent = alerts.length;

  const alertContainer = $("#dashboardAlerts");
  if (alertContainer) {
    alertContainer.innerHTML = alerts.length
      ? alerts
          .map(
            (alert) => `
              <div class="dashboard-alert">
                <div class="alert-icon ${alert.type}">
                  <i class="fa-solid ${alert.icon}"></i>
                </div>
                <div class="alert-content">
                  <strong>${escapeHTML(alert.title)}</strong>
                  <p>${escapeHTML(alert.detail)}</p>
                </div>
              </div>
            `,
          )
          .join("")
      : `
          <div class="alert-empty">
            <i class="fa-solid fa-circle-check"></i>
            Không có cảnh báo nghiệp vụ cần xử lý.
          </div>
        `;
  }

  const chart = $("#loanChart");
  if (chart) {
    const months = [];
    for (let i = 11; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        year: date.getFullYear(),
        month: date.getMonth(),
        label: `T${date.getMonth() + 1}`,
        count: 0,
      });
    }

    loans.forEach((loan) => {
      if (!loan.borrowDate) return;
      const [year, month] = loan.borrowDate.split("-").map(Number);
      const target = months.find(
        (m) => m.year === year && m.month === month - 1,
      );
      if (target) target.count++;
    });

    const maxCount = Math.max(1, ...months.map((m) => m.count));

    chart.innerHTML = months
      .map((month) => {
        const height =
          month.count === 0 ? 3 : Math.max(8, (month.count / maxCount) * 100);
        return `
          <div class="chart-column">
            <span class="chart-value">${month.count}</span>
            <div class="chart-bar-wrap">
              <div class="chart-bar" style="height:${height}%" title="${month.count} phiếu mượn"></div>
            </div>
            <span class="chart-month">${month.label}</span>
          </div>
        `;
      })
      .join("");
  }

  const recentContainer = $("#recentLoans");
  if (recentContainer) {
    const recent = [...loans]
      .sort((a, b) =>
        String(b.borrowDate || "").localeCompare(String(a.borrowDate || "")),
      )
      .slice(0, 5);

    recentContainer.innerHTML = `
      <div class="recent-loan-row header">
        <span>MÃ PHIẾU</span>
        <span>ĐỘC GIẢ</span>
        <span>SÁCH MƯỢN</span>
        <span>TRẠNG THÁI</span>
      </div>
      ${
        recent.length
          ? recent
              .map((loan) => {
                const reader = readers.find((r) => r.id === loan.readerId);
                const bookNames = (loan.items || []).map((item) => {
                  const book = books.find((b) => b.id === item.bookId);
                  return book
                    ? `${book.name} × ${item.quantity}`
                    : `${item.bookId} × ${item.quantity}`;
                });

                const isOverdue =
                  loan.status === "Đang mượn" &&
                  loan.dueDate &&
                  loan.dueDate < todayStr;
                const statusClass = isOverdue
                  ? "overdue"
                  : loan.status === "Đã trả"
                    ? "returned"
                    : "active";
                const statusText = isOverdue ? "Quá hạn" : loan.status;

                return `
                  <div class="recent-loan-row">
                    <span><strong>${escapeHTML(loan.id)}</strong></span>
                    <span>${escapeHTML(reader?.name || loan.readerId)}</span>
                    <span class="recent-loan-book" title="${escapeHTML(bookNames.join(", "))}">
                      ${escapeHTML(bookNames.join(", ") || "—")}
                    </span>
                    <span>
                      <span class="loan-status ${statusClass}">${escapeHTML(statusText)}</span>
                    </span>
                  </div>
                `;
              })
              .join("")
          : `<div class="empty-state"><p>Chưa có phiếu mượn nào.</p></div>`
      }
    `;
  }
}

/* =====================================================
   6. FORM THÊM - SỬA DÙNG CHUNG (MODAL)
===================================================== */

function openModal({ title, fields, initial = {}, onSubmit }) {
  $("#libraryModal")?.remove();

  const modal = document.createElement("div");
  modal.id = "libraryModal";

  Object.assign(modal.style, {
    position: "fixed",
    inset: "0",
    zIndex: "20000",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "18px",
    background: "rgba(18,34,51,.62)",
  });

  const dialog = document.createElement("div");
  Object.assign(dialog.style, {
    width: "100%",
    maxWidth: "620px",
    maxHeight: "90vh",
    overflowY: "auto",
    boxSizing: "border-box",
    padding: "26px",
    borderRadius: "14px",
    background: "#fff",
    color: "#263b4b",
    boxShadow: "0 22px 70px #0003",
  });

  const heading = document.createElement("h2");
  heading.textContent = title;
  heading.style.marginTop = "0";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "Đóng");
  Object.assign(closeButton.style, {
    float: "right",
    border: "0",
    background: "transparent",
    fontSize: "28px",
    cursor: "pointer",
  });
  closeButton.onclick = () => modal.remove();

  const form = document.createElement("form");
  const grid = document.createElement("div");
  Object.assign(grid.style, {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
    gap: "15px",
    marginTop: "14px",
  });

  fields.forEach((field) => {
    const wrapper = document.createElement("div");
    Object.assign(wrapper.style, {
      display: "flex",
      flexDirection: "column",
      gap: "7px",
    });

    const label = document.createElement("label");
    label.textContent = field.label;
    label.htmlFor = "modal-" + field.name;
    label.style.fontWeight = "600";
    label.style.fontSize = "13px";

    const input = document.createElement("input");
    input.id = label.htmlFor;
    input.name = field.name;
    input.type = field.type || "text";
    input.value = initial[field.name] ?? field.defaultValue ?? "";
    input.required = field.required !== false;
    input.placeholder = field.placeholder || "";

    if (field.min !== undefined) input.min = field.min;
    if (field.max !== undefined) input.max = field.max;
    if (field.step !== undefined) input.step = field.step;
    if (field.readonly) {
      input.readOnly = true;
      input.style.background = "#f4f7fb";
    }

    Object.assign(input.style, {
      boxSizing: "border-box",
      width: "100%",
      padding: "11px",
      border: "1px solid #d7e1eb",
      borderRadius: "8px",
      fontSize: "14px",
    });

    wrapper.append(label, input);
    grid.appendChild(wrapper);
  });

  const actions = document.createElement("div");
  Object.assign(actions.style, {
    display: "flex",
    justifyContent: "flex-end",
    gap: "10px",
    marginTop: "24px",
  });

  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Hủy";
  cancel.onclick = () => modal.remove();

  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "Lưu";
  save.style.background = "#1685df";
  save.style.color = "#fff";

  [cancel, save].forEach((button) => {
    Object.assign(button.style, {
      padding: "11px 22px",
      border: "0",
      borderRadius: "22px",
      cursor: "pointer",
    });
  });

  actions.append(cancel, save);
  form.append(grid, actions);
  dialog.append(closeButton, heading, form);
  modal.appendChild(dialog);
  document.body.appendChild(modal);

  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.remove();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const result = await onSubmit(data);
    if (result !== false) modal.remove();
  });

  $("input:not([readonly])", form)?.focus();
}

/* =====================================================
   7. QUẢN LÝ SÁCH (KÈM THỂ LOẠI & GIÁ SÁCH)
===================================================== */

function renderBooks(keyword = $("#bookSearch")?.value || "") {
  const term = keyword.trim().toLowerCase();

  const rows = books.filter((book) =>
    [
      book.id,
      book.name,
      book.author,
      book.authorId,
      book.publisher,
      book.category,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(term),
    ),
  );

  const count = $("#bookCount");
  if (count) count.textContent = `${rows.length} đầu sách`;

  const container = $("#bookTable");
  if (!container) return;

  container.innerHTML = `
    <div class="book-catalog">
      ${
        rows.length
          ? rows
              .map(
                (book, index) => `
                  <div class="book-card">
                    <div class="book-cover cover-${index % 6}">
                      <div class="cover-decoration"></div>
                      <span class="cover-category">${escapeHTML(book.category || "SÁCH")}</span>
                      <div class="cover-book-icon">
                        <i class="fa-solid fa-book-open"></i>
                      </div>
                      <div class="cover-title">${escapeHTML(book.name)}</div>
                      <div class="cover-author">${escapeHTML(book.author)}</div>
                      <div class="cover-bottom">
                        <span>SÁCH TỐT</span>
                        <span>${escapeHTML(book.year || "")}</span>
                      </div>
                    </div>

                    <div class="book-card-body">
                      <div class="book-id">MÃ SÁCH: ${escapeHTML(book.id)}</div>
                      <h3 title="${escapeHTML(book.name)}">${escapeHTML(book.name)}</h3>
                      <p class="book-author">
                        <i class="fa-solid fa-user-pen"></i>
                        ${escapeHTML(book.author)}
                      </p>
                      <p class="book-publisher">
                        <i class="fa-solid fa-building"></i>
                        ${escapeHTML(book.publisher)}
                      </p>

                      <div class="book-meta">
                        <span class="book-category">${escapeHTML(book.category)}</span>
                        <span class="book-year" style="font-weight:700;color:#19aa78;">
                          ${formatMoney(book.price)}
                        </span>
                      </div>

                      <div class="book-stock">
                        <div>
                          <span class="stock-label">Số lượng trong thư viện</span>
                          <strong>${book.quantity}</strong>
                        </div>
                        <span class="stock-status ${Number(book.quantity) > 0 ? "in-stock" : "out-stock"}">
                          ${Number(book.quantity) > 0 ? "Còn sách" : "Hết sách"}
                        </span>
                      </div>

                      <div class="book-card-actions">
                        <button class="btn-edit" data-action="edit-book" data-id="${escapeHTML(book.id)}" title="Sửa sách">
                          <i class="fa-solid fa-pen"></i> Sửa
                        </button>
                        <button class="btn-delete" data-action="delete-book" data-id="${escapeHTML(book.id)}" title="Xóa sách">
                          <i class="fa-solid fa-trash"></i> Xóa
                        </button>
                      </div>
                    </div>
                  </div>
                `,
              )
              .join("")
          : `
              <div class="book-empty">
                <i class="fa-solid fa-book-open"></i>
                <h3>Không tìm thấy sách</h3>
                <p>Thử tìm bằng tên sách, tác giả hoặc thể loại khác.</p>
              </div>
            `
      }
    </div>
  `;
}

function openBookForm(book = null) {
  const autoId = book ? book.id : generateAutoId("S", books);
  const autoAuthorId = book ? book.authorId : generateAutoId("TG", authors);

  openModal({
    title: book ? "Sửa thông tin sách" : "Thêm sách mới",
    initial: book
      ? { ...book, authorId: autoAuthorId, price: book.price || 0 }
      : {
          id: autoId,
          authorId: autoAuthorId,
          year: new Date().getFullYear(),
          quantity: 1,
          price: 50000,
        },
    fields: [
      { name: "id", label: "Mã sách (Tự động)", readonly: true },
      { name: "name", label: "Tên sách" },
      { name: "authorId", label: "Mã tác giả (Tự động)", readonly: true },
      { name: "author", label: "Tên tác giả" },
      { name: "publisher", label: "Nhà xuất bản" },
      {
        name: "year",
        label: "Năm xuất bản",
        type: "number",
        min: 1000,
        max: new Date().getFullYear(),
      },
      { name: "category", label: "Thể loại (Chọn hoặc nhập mới)" },
      {
        name: "price",
        label: "Giá sách (VNĐ)",
        type: "number",
        min: 0,
        step: 1000,
      },
      { name: "quantity", label: "Số lượng", type: "number", min: 0, step: 1 },
    ],
    onSubmit: async (data) => {
      const item = {
        id: data.id.trim(),
        name: data.name.trim(),
        author: data.author.trim(),
        publisher: data.publisher.trim(),
        year: Number(data.year),
        quantity: Number(data.quantity),
        category: data.category.trim(),
        price: Number(data.price || 0),
      };

      if (books.some((x) => x.id === item.id && (!book || x.id !== book.id))) {
        notify("Mã sách đã tồn tại!", false);
        return false;
      }

      if (
        !item.id ||
        !item.name ||
        !item.author ||
        !item.publisher ||
        !item.category
      ) {
        notify("Vui lòng điền đầy đủ thông tin.", false);
        return false;
      }

      if (
        !Number.isInteger(item.year) ||
        item.year < 1000 ||
        item.year > new Date().getFullYear()
      ) {
        notify("Năm xuất bản không hợp lệ.", false);
        return false;
      }

      if (!Number.isInteger(item.quantity) || item.quantity < 0) {
        notify("Số lượng không hợp lệ.", false);
        return false;
      }

      if (book) {
        const borrowed = loans
          .filter((loan) => loan.status === "Đang mượn")
          .flatMap((loan) => loan.items)
          .filter((row) => row.bookId === book.id)
          .reduce((sum, row) => sum + row.quantity, 0);

        if (item.quantity < borrowed) {
          notify(`Cần giữ ít nhất ${borrowed} cuốn đang được mượn.`, false);
          return false;
        }
      }

      try {
        const res = await fetch(API_BOOKS, {
          method: book ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
        const result = await res.json();

        if (!result.success) {
          notify(result.message || "Lỗi khi lưu sách vào MySQL!", false);
          return false;
        }

        notify(
          book ? "Đã cập nhật sách vào MySQL." : "Đã thêm sách vào MySQL.",
        );
        await Promise.all([fetchBooks(), fetchCategories(), fetchAuthors()]);
        renderLoans();
      } catch (err) {
        console.error(err);
        notify("Không kết nối được tới server Java!", false);
        return false;
      }
    },
  });

  const authorInput = $("#modal-author");
  const authorIdInput = $("#modal-authorId");

  const syncAuthorId = () => {
    const val = authorInput.value.trim().toLowerCase();
    const foundAuthor = authors.find((a) => a.name.toLowerCase() === val);
    const foundInBooks = books.find(
      (b) => String(b.author || "").toLowerCase() === val,
    );

    if (foundAuthor) {
      authorIdInput.value = foundAuthor.id;
    } else if (foundInBooks && foundInBooks.authorId) {
      authorIdInput.value = foundInBooks.authorId;
    } else {
      authorIdInput.value = generateAutoId("TG", authors);
    }
  };

  authorInput?.addEventListener("input", syncAuthorId);

  attachAutocomplete(
    authorInput,
    authors.map((a) => ({
      id: a.name,
      title: `Mã: ${a.id}`,
      meta: "Đã có",
    })),
    `Tác giả mới (tự sinh mã ${generateAutoId("TG", authors)})`,
  );

  attachAutocomplete(
    $("#modal-category"),
    categories.map((c) => ({
      id: c.name,
      title: c.desc || "Thể loại chuẩn",
      meta: `#${c.id}`,
    })),
    "Thể loại mới (tự thêm vào danh mục)",
  );
}

/* =====================================================
   8. QUẢN LÝ ĐỘC GIẢ
===================================================== */

function renderReaderTypeBadge(type) {
  const normalized = (type || "").trim().toLowerCase();
  if (normalized.includes("sinh viên")) {
    return `<span class="badge-pill badge-student">Sinh viên</span>`;
  }
  if (normalized.includes("giảng viên") || normalized.includes("cán bộ")) {
    return `<span class="badge-pill badge-lecturer">${type}</span>`;
  }
  return `<span class="badge-pill badge-guest">${type || "Khách ngoài"}</span>`;
}

function renderStatusBadge(status) {
  const s = (status || "").trim().toUpperCase();
  if (
    s === "HOATDONG" ||
    s === "HOẠT ĐỘNG" ||
    s === "ĐÃ TRẢ" ||
    s === "DA_TRA"
  ) {
    return `<span class="badge-pill badge-active">${s === "HOATDONG" ? "Hoạt động" : status}</span>`;
  }
  if (s === "ĐANG MƯỢN" || s === "DANG_MUON") {
    return `<span class="badge-pill badge-warning">${status}</span>`;
  }
  if (s === "QUÁ HẠN" || s === "QUA_HAN" || s === "KHÓA" || s === "KHOA") {
    return `<span class="badge-pill badge-danger">${s === "KHOA" ? "Đã khóa" : status}</span>`;
  }
  return `<span class="badge-pill badge-neutral">${status || "Không rõ"}</span>`;
}

function renderReaders(keyword = $("#readerSearch")?.value || "") {
  const term = keyword.trim().toLowerCase();

  const rows = readers.filter((reader) =>
    [reader.id, reader.name, reader.phone, reader.type].some((value) =>
      String(value).toLowerCase().includes(term),
    ),
  );

  const count = $("#readerCount");
  if (count) count.textContent = `${readers.length} độc giả`;

  const table = $("#readerTable");
  if (!table) return;

  table.innerHTML = `
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;min-width:600px">
        <thead>
          <tr>
            <th>Mã độc giả</th>
            <th>Họ tên</th>
            <th>Ngày sinh</th>
            <th>Giới tính</th>
            <th>Điện thoại</th>
            <th>Loại</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows.length
              ? rows
                  .map(
                    (reader) => `
                <tr>
                  <td>${escapeHTML(reader.id)}</td>
                  <td>${escapeHTML(reader.name)}</td>
                  <td>${escapeHTML(reader.birthday)}</td>
                  <td>${escapeHTML(reader.gender)}</td>
                  <td>${escapeHTML(reader.phone)}</td>
                  <td>${renderReaderTypeBadge(reader.type)}</td>
                  <td>
                    <div class="action-buttons">
                      <button class="btn-edit" data-action="edit-reader" data-id="${escapeHTML(reader.id)}" title="Sửa độc giả">
                        <i class="fa-regular fa-pen-to-square"></i>
                      </button>
                      <button class="btn-delete" data-action="delete-reader" data-id="${escapeHTML(reader.id)}" title="Xóa độc giả">
                        <i class="fa-regular fa-trash-can"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              `,
                  )
                  .join("")
              : `
                <tr>
                  <td colspan="7" style="text-align:center;padding:25px">
                    Không có độc giả phù hợp.
                  </td>
                </tr>
              `
          }
        </tbody>
      </table>
    </div>`;
}

function openReaderForm(reader = null) {
  const autoId = reader ? reader.id : generateAutoId("DG", readers);

  openModal({
    title: reader ? "Sửa thông tin độc giả" : "Thêm độc giả mới",
    initial: reader || { id: autoId },
    fields: [
      { name: "id", label: "Mã độc giả (Tự động)", readonly: true },
      { name: "name", label: "Họ và tên" },
      { name: "birthday", label: "Ngày sinh", type: "date", max: today() },
      {
        name: "gender",
        label: "Giới tính",
        placeholder: "Chọn hoặc nhập giới tính...",
      },
      { name: "phone", label: "Số điện thoại", type: "tel" },
      {
        name: "type",
        label: "Loại độc giả",
        placeholder: "Chọn hoặc nhập loại độc giả...",
      },
    ],
    onSubmit: async (data) => {
      const item = {
        id: data.id.trim(),
        name: data.name.trim(),
        birthday: data.birthday,
        gender: data.gender.trim(),
        phone: data.phone.trim(),
        type: data.type.trim(),
      };

      if (
        !item.id ||
        !item.name ||
        !item.birthday ||
        !item.gender ||
        !item.phone ||
        !item.type
      ) {
        notify("Vui lòng điền đầy đủ thông tin.", false);
        return false;
      }

      try {
        const res = await fetch(API_READERS, {
          method: reader ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item),
        });
        const result = await res.json();

        if (!result.success) {
          notify(result.message || "Lỗi khi lưu độc giả vào MySQL!", false);
          return false;
        }

        notify(reader ? "Đã cập nhật độc giả." : "Đã thêm độc giả vào MySQL.");
        await fetchReaders();
        renderLoans();
      } catch (err) {
        notify("Không kết nối được tới server Java!", false);
        return false;
      }
    },
  });

  attachAutocomplete(
    $("#modal-gender"),
    [
      { id: "Nam", title: "Giới tính nam" },
      { id: "Nữ", title: "Giới tính nữ" },
      { id: "Khác", title: "Giới tính khác" },
    ],
    "Không có gợi ý phù hợp",
  );

  attachAutocomplete(
    $("#modal-type"),
    [
      { id: "Sinh viên", title: "Thẻ mượn cơ bản" },
      { id: "Giảng viên", title: "Thẻ cán bộ / giảng viên" },
      { id: "Học viên cao học", title: "Thẻ sau đại học" },
      { id: "Khách ngoài", title: "Thẻ đọc tại chỗ" },
    ],
    "Không có gợi ý phù hợp",
  );
}

/* =====================================================
   9. QUẢN LÝ MƯỢN - TRẢ, GIA HẠN & XỬ PHẠT QUÁ HẠN
===================================================== */

function renderLoans(keyword = $("#loanSearch")?.value || "") {
  const term = keyword.trim().toLowerCase();
  const todayStr = today();

  const rows = loans.filter((loan) => {
    if (loanFilter === "returned" && loan.status !== "Đã trả") return false;
    if (loanFilter === "active" && loan.status !== "Đang mượn") return false;
    if (
      loanFilter === "overdue" &&
      !(loan.status === "Đang mượn" && loan.dueDate && loan.dueDate < todayStr)
    ) {
      return false;
    }

    const reader = readers.find((x) => x.id === loan.readerId);
    return [loan.id, reader?.name, loan.status].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(term),
    );
  });

  const table = $("#loanTable");
  if (!table) return;

  table.innerHTML = `
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;min-width:720px">
        <thead>
          <tr>
            <th>Mã phiếu</th>
            <th>Độc giả</th>
            <th>Ngày mượn</th>
            <th>Hạn trả</th>
            <th>Sách</th>
            <th>Trạng thái</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows.length
              ? rows
                  .map((loan) => {
                    const reader = readers.find((x) => x.id === loan.readerId);
                    const summary = loan.items
                      .map((item) => {
                        const book = books.find((x) => x.id === item.bookId);
                        return `${book ? book.name : item.bookId} × ${item.quantity}`;
                      })
                      .join(", ");
                    const isOverdue =
                      loan.status === "Đang mượn" &&
                      loan.dueDate &&
                      loan.dueDate < todayStr;

                    const displayStatus = isOverdue ? "Quá hạn" : loan.status;

                    return `
                      <tr>
                        <td><strong>${escapeHTML(loan.id)}</strong></td>
                        <td>${escapeHTML(reader?.name || loan.readerId)}</td>
                        <td>${escapeHTML(loan.borrowDate)}</td>
                        <td style="color:${isOverdue ? "#dc3545;font-weight:700" : "inherit"}">${escapeHTML(loan.dueDate)}</td>
                        <td>${escapeHTML(summary)}</td>
                        <td>${renderStatusBadge(displayStatus)}</td>
                        <td style="white-space:nowrap;">
                          <div class="action-buttons">
                            ${
                              loan.status === "Đang mượn"
                                ? `<button class="btn-renew btn-text-icon"
                                    data-action="extend-loan"
                                    data-id="${escapeHTML(loan.id)}"
                                    title="Gia hạn mượn">
                                    <i class="fa-regular fa-calendar-plus"></i> Gia hạn
                                  </button>
                                  <button class="btn-return btn-text-icon"
                                    data-action="return-loan"
                                    data-id="${escapeHTML(loan.id)}"
                                    title="Trả sách">
                                    <i class="fa-solid fa-rotate-left"></i> Trả
                                  </button>`
                                : ""
                            }
                            <button class="btn-delete"
                                data-action="delete-loan"
                                data-id="${escapeHTML(loan.id)}"
                                title="Xóa phiếu">
                                <i class="fa-regular fa-trash-can"></i>
                            </button>
                          </div>
                        </td>
                      </tr>`;
                  })
                  .join("")
              : `
                <tr>
                  <td colspan="7" style="text-align:center;padding:25px">
                    Không có phiếu mượn phù hợp.
                  </td>
                </tr>
              `
          }
        </tbody>
      </table>
    </div>`;

  const returnedBooksCount = loans
    .filter((l) => l.status === "Đã trả")
    .reduce(
      (sum, l) =>
        sum + (l.items || []).reduce((s, i) => s + Number(i.quantity || 0), 0),
      0,
    );

  const activeBooksCount = loans
    .filter((l) => l.status === "Đang mượn")
    .reduce(
      (sum, l) =>
        sum + (l.items || []).reduce((s, i) => s + Number(i.quantity || 0), 0),
      0,
    );

  const overdueLoansCount = loans.filter(
    (l) => l.status === "Đang mượn" && l.dueDate && l.dueDate < todayStr,
  ).length;

  if ($("#borrowCardReturned"))
    $("#borrowCardReturned").textContent = returnedBooksCount;
  if ($("#borrowCardBooks"))
    $("#borrowCardBooks").textContent = activeBooksCount;
  if ($("#borrowCardOverdue"))
    $("#borrowCardOverdue").textContent = overdueLoansCount;
}

function openLoanForm() {
  if (!readers.length || !books.some((book) => book.quantity > 0)) {
    notify("Cần có độc giả và sách còn số lượng.", false);
    return;
  }

  const settings = JSON.parse(localStorage.getItem("lib_settings") || "{}");
  const defaultDays = Number(settings.defaultDays || 14);
  const autoLoanId = generateAutoId("PM", loans);

  openModal({
    title: "Lập phiếu mượn sách",
    initial: {
      id: autoLoanId,
      borrowDate: today(),
      dueDate: addDays(today(), defaultDays),
    },
    fields: [
      { name: "id", label: "Mã phiếu mượn (Tự động)", readonly: true },
      {
        name: "readerId",
        label: "Mã độc giả",
        placeholder: "Chọn hoặc nhập mã / tên độc giả...",
      },
      {
        name: "bookId",
        label: "Mã sách",
        placeholder: "Chọn hoặc nhập mã / tên sách...",
      },
      {
        name: "quantity",
        label: "Số lượng mượn",
        type: "number",
        min: 1,
        step: 1,
        defaultValue: 1,
      },
      { name: "borrowDate", label: "Ngày mượn", type: "date", max: today() },
      { name: "dueDate", label: "Hạn trả", type: "date" },
    ],
    onSubmit: async (data) => {
      const payload = {
        id: data.id.trim(),
        readerId: data.readerId.trim(),
        bookId: data.bookId.trim(),
        quantity: Number(data.quantity),
        borrowDate: data.borrowDate,
        dueDate: data.dueDate,
        maNV: getCurrentStaffId(),
      };

      if (payload.dueDate < payload.borrowDate) {
        notify("Hạn trả không được sớm hơn ngày mượn.", false);
        return false;
      }

      try {
        const res = await fetch(API_LOANS, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const result = await res.json();

        if (!result.success) {
          notify(result.message || "Không thể lập phiếu mượn!", false);
          return false;
        }

        notify("Đã lập phiếu mượn " + payload.id + ".");
        await Promise.all([
          fetchBooks(),
          fetchLoans(),
          fetchLoanDetails(),
          fetchHistoryLogs(),
        ]);
      } catch (err) {
        notify("Không kết nối được tới server Java!", false);
        return false;
      }
    },
  });

  attachAutocomplete(
    $("#modal-readerId"),
    readers.map((r) => ({
      id: r.id,
      title: r.name,
      meta: r.phone || r.type || "Độc giả",
    })),
    "Không tìm thấy độc giả phù hợp",
  );

  attachAutocomplete(
    $("#modal-bookId"),
    books
      .filter((b) => Number(b.quantity) > 0)
      .map((b) => ({
        id: b.id,
        title: b.name,
        meta: `Còn: ${b.quantity} cuốn`,
      })),
    "Không tìm thấy sách còn trong kho",
  );
}

function openExtendLoanForm(loanId) {
  const loan = loans.find((x) => x.id === loanId);
  if (!loan) return;

  openModal({
    title: `Gia hạn phiếu mượn (${loan.id})`,
    initial: {
      oldDueDate: loan.dueDate,
      newDueDate: addDays(loan.dueDate, 7),
      note: "Độc giả xin gia hạn thêm 7 ngày",
    },
    fields: [
      { name: "oldDueDate", label: "Hạn trả hiện tại", readonly: true },
      {
        name: "newDueDate",
        label: "Hạn trả mới",
        type: "date",
        min: loan.dueDate,
      },
      { name: "note", label: "Ghi chú gia hạn", required: false },
    ],
    onSubmit: async (data) => {
      if (data.newDueDate <= loan.dueDate) {
        notify("Hạn trả mới phải lớn hơn hạn trả cũ!", false);
        return false;
      }
      try {
        const res = await fetch(API_LOANS_EXTEND, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: loan.id,
            newDueDate: data.newDueDate,
            maNV: getCurrentStaffId(),
            note: data.note.trim(),
          }),
        });
        const result = await res.json();
        if (!result.success) {
          notify(result.message || "Lỗi khi gia hạn!", false);
          return false;
        }
        notify(`Đã gia hạn phiếu ${loan.id} đến ${data.newDueDate}.`);
        await Promise.all([fetchLoans(), fetchHistoryLogs()]);
      } catch (err) {
        notify("Lỗi kết nối server!", false);
        return false;
      }
    },
  });
}

function openReturnLoanForm(loanId) {
  const loan = loans.find((x) => x.id === loanId);
  if (!loan || loan.status !== "Đang mượn") return;
  const maxQty = loan.items?.[0]?.quantity || 1;

  openModal({
    title: `Xác nhận trả sách (${loan.id})`,
    initial: {
      dueDate: loan.dueDate,
      returnDate: today(),
      returnQty: maxQty,
    },
    fields: [
      { name: "dueDate", label: "Hạn trả theo phiếu", readonly: true },
      { name: "returnDate", label: "Ngày trả thực tế", type: "date" },
      {
        name: "returnQty",
        label: `Số cuốn trả (Đang mượn: ${maxQty})`,
        type: "number",
        min: 1,
        max: maxQty,
        step: 1,
      },
    ],
    onSubmit: async (data) => {
      try {
        const res = await fetch(API_LOANS, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: loan.id,
            returnDate: data.returnDate,
            returnQty: Number(data.returnQty),
            finePerDay: getFineRate(),
            maNV: getCurrentStaffId(),
          }),
        });
        const result = await res.json();

        if (!result.success) {
          notify(result.message || "Lỗi khi trả sách!", false);
          return false;
        }

        if (result.fineAmount > 0) {
          notify(
            `Đã trả sách. Phát sinh phạt quá hạn ${result.overdueDays} ngày: ${formatMoney(result.fineAmount)}!`,
            false,
          );
        } else {
          notify("Đã ghi nhận trả sách.");
        }
        await Promise.all([
          fetchBooks(),
          fetchLoans(),
          fetchLoanDetails(),
          fetchFines(),
          fetchHistoryLogs(),
        ]);
      } catch (err) {
        notify("Không kết nối được tới server Java!", false);
        return false;
      }
    },
  });
}



function renderFines() {
  const container = $("#fineTable");
  if (!container) return;

  if ($("#fineCount")) {
    $("#fineCount").textContent = `${fines.length} phiếu phạt`;
  }

  container.innerHTML = `
    <div class="fine-table-wrap">
      <table class="fine-table">
        <thead>
          <tr>
            <th>Mã phạt</th>
            <th>Mã phiếu</th>
            <th>Độc giả</th>
            <th>Sách</th>
            <th>Quá hạn</th>
            <th>Tiền phạt</th>
            <th>Lý do</th>
            <th>Trạng thái</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          ${
            fines.length
              ? fines.map((f) => `
                  <tr>
                    <td><strong class="fine-code">${escapeHTML(f.fineCode || `PP-${f.id}`)}</strong></td>
                    <td>${escapeHTML(f.loanId)}</td>
                    <td>${escapeHTML(f.readerName || f.readerId)}</td>
                    <td>${escapeHTML(f.bookName || f.bookId)}</td>
                    <td>${f.days} ngày</td>
                    <td class="fine-amount">
                      ${formatMoney(f.amount)}
                    </td>
                    <td>${escapeHTML(f.reason)}</td>
                    <td>
                      <span class="fine-status ${
                        f.status === "CHUA_NOP"
                          ? "status-unpaid"
                          : f.status === "DA_NOP"
                            ? "status-paid"
                            : "status-waived"
                      }">
                        ${
                          f.status === "CHUA_NOP"
                            ? "Chưa nộp phạt"
                            : f.status === "DA_NOP"
                              ? "Đã nộp phạt"
                              : "Miễn phạt"
                        }
                      </span>
                    </td>
                    <td class="fine-actions">
                      ${
                        f.status === "CHUA_NOP"
                          ? `
                            <div class="fine-action-group">
                              <button
                                type="button"
                                class="fine-btn fine-btn-pay"
                                data-action="pay-fine"
                                data-id="${f.id}"
                                title="Xác nhận đã thu tiền phạt"
                              >
                                <span class="fine-btn-icon">✓</span>
                                Thu phạt
                              </button>

                              <button
                                type="button"
                                class="fine-btn fine-btn-waive"
                                data-action="waive-fine"
                                data-id="${f.id}"
                                title="Miễn khoản phạt này"
                              >
                                <span class="fine-btn-icon">×</span>
                                Miễn phạt
                              </button>
                            </div>
                          `
                          : `<span class="fine-no-action">Không có thao tác</span>`
                      }
                    </td>
                  </tr>
                `).join("")
              : `
                <tr>
                  <td colspan="9" class="fine-empty">
                    Chưa có phiếu phạt quá hạn nào.
                  </td>
                </tr>
              `
          }
        </tbody>
      </table>
    </div>`;
}

async function updateFineStatus(id, status) {
  try {
    const res = await fetch(API_FINES, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: Number(id), status }),
    });
    const result = await res.json();
    if (result.success) {
      notify(
        status === "DA_NOP" ? "Đã xác nhận thu tiền phạt." : "Đã miễn phạt.",
      );
      await fetchFines();
    }
  } catch (err) {
    notify("Lỗi cập nhật trạng thái phạt!", false);
  }
}

/* =====================================================
   10. AUTOCOMPLETE (GỢI Ý TÌM KIẾM XỔ XUỐNG)
===================================================== */

function attachAutocomplete(inputEl, items, emptyText) {
  if (!inputEl) return;
  inputEl.setAttribute("autocomplete", "off");

  const dropdown = document.createElement("div");
  dropdown.className = "autocomplete-dropdown";
  document.body.appendChild(dropdown);

  let activeIndex = -1;

  const normalize = (str) =>
    String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  function updatePosition() {
    if (!document.body.contains(inputEl)) {
      dropdown.remove();
      return;
    }
    const rect = inputEl.getBoundingClientRect();
    dropdown.style.position = "fixed";
    dropdown.style.top = rect.bottom + 4 + "px";
    dropdown.style.left = rect.left + "px";
    dropdown.style.width = rect.width + "px";
    dropdown.style.zIndex = "30000";
  }

  function renderList(keyword = "") {
    const q = normalize(keyword.trim());
    const matched = items.filter(
      (item) =>
        normalize(item.id).includes(q) || normalize(item.title).includes(q),
    );

    activeIndex = -1;

    if (!matched.length) {
      dropdown.innerHTML = `<div class="autocomplete-empty">${emptyText}</div>`;
    } else {
      dropdown.innerHTML = matched
        .slice(0, 8)
        .map(
          (item, idx) => `
          <div class="autocomplete-item" data-index="${idx}" data-value="${escapeHTML(item.id)}">
            <div class="ac-main">
              <strong>${escapeHTML(item.id)}</strong>
              <span>${escapeHTML(item.title)}</span>
            </div>
            ${item.meta ? `<small class="ac-meta">${escapeHTML(item.meta)}</small>` : ""}
          </div>`,
        )
        .join("");
    }
    updatePosition();
    dropdown.classList.add("show");
  }

  inputEl.addEventListener("focus", () => renderList(inputEl.value));
  inputEl.addEventListener("click", () => renderList(inputEl.value));
  inputEl.addEventListener("input", () => renderList(inputEl.value));

  dropdown.addEventListener("mousedown", (e) => {
    const itemEl = e.target.closest(".autocomplete-item");
    if (!itemEl) return;
    inputEl.value = itemEl.dataset.value;
    inputEl.dispatchEvent(new Event("input"));
    dropdown.classList.remove("show");
  });

  inputEl.addEventListener("keydown", (e) => {
    const list = dropdown.querySelectorAll(".autocomplete-item");
    if (!dropdown.classList.contains("show") || !list.length) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % list.length;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + list.length) % list.length;
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      inputEl.value = list[activeIndex].dataset.value;
      dropdown.classList.remove("show");
      return;
    } else if (e.key === "Escape") {
      dropdown.classList.remove("show");
      return;
    } else {
      return;
    }

    list.forEach((el, i) => el.classList.toggle("active", i === activeIndex));
    list[activeIndex]?.scrollIntoView({ block: "nearest" });
  });

  inputEl.addEventListener("blur", () => {
    setTimeout(() => dropdown.classList.remove("show"), 150);
  });
}

/* =====================================================
   11. XỬ LÝ SỰ KIỆN XÓA - SỬA - GIA HẠN - TRẢ SÁCH
===================================================== */

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === "edit-book") {
    const book = books.find((x) => x.id === id);
    if (book) openBookForm(book);
  }

  if (action === "delete-book") {
    const book = books.find((x) => x.id === id);
    if (!book) return;

    const borrowed = loans.some(
      (loan) =>
        loan.status === "Đang mượn" &&
        loan.items.some((item) => item.bookId === id),
    );

    if (borrowed) {
      notify("Không thể xóa sách đang được mượn.", false);
      return;
    }

    if (!confirm("Xóa sách " + book.name + "?")) return;

    fetch(`${API_BOOKS}?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      .then((res) => res.json())
      .then((result) => {
        if (result.success) {
          notify("Đã xóa sách khỏi MySQL.");
          fetchBooks();
          renderLoans();
        } else {
          notify(result.message || "Không thể xóa sách!", false);
        }
      })
      .catch(() => notify("Không kết nối được tới server Java!", false));
  }

  if (action === "edit-reader") {
    const reader = readers.find((x) => x.id === id);
    if (reader) openReaderForm(reader);
  }

  if (action === "delete-reader") {
    const hasLoan = loans.some(
      (loan) => loan.readerId === id && loan.status === "Đang mượn",
    );

    if (hasLoan) {
      notify("Độc giả còn phiếu mượn chưa trả.", false);
      return;
    }

    if (!confirm("Xóa độc giả này?")) return;

    fetch(`${API_READERS}?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      .then((res) => res.json())
      .then((result) => {
        if (result.success) {
          notify("Đã xóa độc giả khỏi MySQL.");
          fetchReaders();
          renderLoans();
        } else {
          notify(result.message || "Không thể xóa độc giả!", false);
        }
      })
      .catch(() => notify("Không kết nối được tới server Java!", false));
  }

  if (action === "extend-loan") {
    openExtendLoanForm(id);
  }

  if (action === "return-loan") {
    openReturnLoanForm(id);
  }

  if (action === "delete-loan") {
    if (!confirm("Xóa phiếu " + id + "?")) return;
    fetch(`${API_LOANS}?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      .then((res) => res.json())
      .then((result) => {
        if (result.success) {
          notify("Đã xóa phiếu mượn.");
          fetchLoans();
        } else {
          notify(result.message || "Không thể xóa phiếu!", false);
        }
      })
      .catch(() => notify("Không kết nối được tới server Java!", false));
  }

  if (action === "pay-fine") {
    updateFineStatus(id, "DA_NOP");
  }

  if (action === "waive-fine") {
    updateFineStatus(id, "MIEN_PHAT");
  }

  if (action === "edit-staff") {
    const st = staffList.find((x) => String(x.id) === String(id));
    if (st) openStaffForm(st);
  }
});

/* =====================================================
   12. LỊCH SỬ MƯỢN - TRẢ & NHẬT KÝ CHI TIẾT
===================================================== */

function renderLoanHistory(keyword = $("#historySearch")?.value || "") {
  const term = keyword.trim().toLowerCase();
  const container = $("#historyTable");
  if (!container) return;

  const rows = [...loans]
    .filter((loan) => {
      const reader = readers.find((r) => r.id === loan.readerId);
      const bookNames = (loan.items || [])
        .map((item) => {
          const book = books.find((b) => b.id === item.bookId);
          return book ? book.name : item.bookId;
        })
        .join(" ");

      return [
        loan.id,
        loan.readerId,
        reader?.name,
        loan.borrowDate,
        loan.dueDate,
        loan.returnDate,
        loan.status,
        bookNames,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(term),
      );
    })
    .sort((a, b) =>
      String(b.borrowDate || "").localeCompare(String(a.borrowDate || "")),
    );

  const total = $("#historyCount");
  if (total) total.textContent = `${rows.length} phiếu mượn`;

  container.innerHTML = `
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;min-width:850px">
        <thead>
          <tr>
            <th>Mã phiếu</th>
            <th>Độc giả</th>
            <th>Sách đã mượn</th>
            <th>Ngày mượn</th>
            <th>Hạn trả</th>
            <th>Ngày trả</th>
            <th>Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows.length
              ? rows
                  .map((loan) => {
                    const reader = readers.find((r) => r.id === loan.readerId);
                    const bookNames = (loan.items || [])
                      .map((item) => {
                        const book = books.find((b) => b.id === item.bookId);
                        return `${book?.name || item.bookId} × ${item.quantity}`;
                      })
                      .join(", ");

                    const isOverdue =
                      loan.status === "Đang mượn" &&
                      loan.dueDate &&
                      loan.dueDate < today();
                    const statusClass = isOverdue
                      ? "overdue"
                      : loan.status === "Đã trả"
                        ? "returned"
                        : "active";
                    const statusText = isOverdue
                      ? "Quá hạn"
                      : loan.status || "Không xác định";

                    return `
                      <tr>
                        <td><strong>${escapeHTML(loan.id)}</strong></td>
                        <td>${escapeHTML(reader?.name || loan.readerId)}</td>
                        <td>${escapeHTML(bookNames || "—")}</td>
                        <td>${escapeHTML(loan.borrowDate || "—")}</td>
                        <td>${escapeHTML(loan.dueDate || "—")}</td>
                        <td>${escapeHTML(loan.returnDate || "—")}</td>
                        <td><span class="loan-status ${statusClass}">${escapeHTML(statusText)}</span></td>
                      </tr>
                    `;
                  })
                  .join("")
              : `
                <tr>
                  <td colspan="7" style="text-align:center;padding:30px">
                    Không tìm thấy lịch sử mượn - trả.
                  </td>
                </tr>
              `
          }
        </tbody>
      </table>
    </div>
  `;
}

function renderHistoryLogs() {
  const container = $("#historyLogTable");
  if (!container) return;
  if ($("#logCount"))
    $("#logCount").textContent = `${historyLogs.length} lượt thao tác`;

  const actionLabels = {
    MUON: { text: "Mượn sách", bg: "#eaf5fc", color: "#287bb0" },
    GIAHAN: { text: "Gia hạn", bg: "#fff5e6", color: "#e29a31" },
    TRA: { text: "Trả sách", bg: "#e5f7ef", color: "#15976d" },
  };

  container.innerHTML = `
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;min-width:900px">
        <thead>
          <tr>
            <th>Thời gian</th><th>Mã phiếu</th><th>Độc giả</th><th>Sách</th>
            <th>Hoạt động</th><th>Hạn cũ → Hạn mới</th><th>Ghi chú</th><th>Thủ thư</th>
          </tr>
        </thead>
        <tbody>
          ${
            historyLogs.length
              ? historyLogs
                  .map((log) => {
                    const badge = actionLabels[log.action] || {
                      text: log.action,
                      bg: "#eee",
                      color: "#333",
                    };
                    const dueInfo =
                      log.action === "GIAHAN"
                        ? `${escapeHTML(log.oldDue)} → <strong>${escapeHTML(log.newDue)}</strong>`
                        : escapeHTML(log.newDue || log.returnDate || "—");
                    return `
                      <tr>
                        <td>${escapeHTML(log.time)}</td>
                        <td><strong>${escapeHTML(log.loanId)}</strong></td>
                        <td>${escapeHTML(log.readerName || "—")}</td>
                        <td>${escapeHTML(log.bookName || log.bookId)}</td>
                        <td><span style="padding:4px 9px;border-radius:12px;font-size:10px;font-weight:700;background:${badge.bg};color:${badge.color}">${badge.text}</span></td>
                        <td>${dueInfo}</td>
                        <td>${escapeHTML(log.note || "—")}</td>
                        <td>${escapeHTML(log.staff || "Admin")}</td>
                      </tr>`;
                  })
                  .join("")
              : `<tr><td colspan="8" style="text-align:center;padding:25px">Chưa có nhật ký hoạt động nào.</td></tr>`
          }
        </tbody>
      </table>
    </div>`;
}

/* =====================================================
   13. QUẢN LÝ NHÂN VIÊN / THỦ THƯ
===================================================== */

function renderStaff(keyword = $("#staffSearch")?.value || "") {
  const term = keyword.trim().toLowerCase();
  const rows = staffList.filter((s) =>
    [s.name, s.username, s.email, s.phone, s.role].some((v) =>
      String(v || "")
        .toLowerCase()
        .includes(term),
    ),
  );
  if ($("#staffCount"))
    $("#staffCount").textContent = `${rows.length} nhân viên`;
  const container = $("#staffTable");
  if (!container) return;

  container.innerHTML = `
    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;min-width:750px">
        <thead>
          <tr><th>Mã NV</th><th>Họ tên</th><th>Tên đăng nhập</th><th>Email</th><th>SĐT</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr>
        </thead>
        <tbody>
          ${
            rows.length
              ? rows
                  .map(
                    (s) => `
                  <tr>
                    <td><strong>#NV-${s.id}</strong></td>
                    <td>${escapeHTML(s.name)}</td>
                    <td>${escapeHTML(s.username)}</td>
                    <td>${escapeHTML(s.email || "—")}</td>
                    <td>${escapeHTML(s.phone || "—")}</td>
                    <td><span style="padding:4px 9px;border-radius:12px;font-size:10px;font-weight:700;background:${s.role === "ADMIN" ? "#eee7fc" : "#eaf5fc"};color:${s.role === "ADMIN" ? "#7552c5" : "#2785bd"}">${escapeHTML(s.role)}</span></td>
                    <td><span style="padding:4px 9px;border-radius:12px;font-size:10px;font-weight:700;background:${s.status === "HOATDONG" ? "#e5f7ef" : "#fff0f0"};color:${s.status === "HOATDONG" ? "#15976d" : "#d64d55"}">${s.status === "HOATDONG" ? "Hoạt động" : "Đã khóa"}</span></td>
                    <td>
                      <button class="btn-edit" data-action="edit-staff" data-id="${s.id}" title="Sửa / Khóa tài khoản">
                        <i class="fa-regular fa-pen-to-square"></i> Sửa
                      </button>
                    </td>
                  </tr>`,
                  )
                  .join("")
              : `<tr><td colspan="8" style="text-align:center;padding:25px">Không có nhân viên phù hợp.</td></tr>`
          }
        </tbody>
      </table>
    </div>`;
}

function openStaffForm(staff = null) {
  openModal({
    title: staff
      ? `Cập nhật nhân viên (${staff.username})`
      : "Thêm nhân viên / thủ thư mới",
    initial: staff || { role: "THUTHU", status: "HOATDONG" },
    fields: staff
      ? [
          { name: "name", label: "Họ và tên" },
          { name: "email", label: "Email", type: "email", required: false },
          { name: "phone", label: "Số điện thoại", required: false },
          { name: "role", label: "Vai trò (ADMIN / THUTHU)" },
          { name: "status", label: "Trạng thái (HOATDONG / KHOA)" },
        ]
      : [
          { name: "name", label: "Họ và tên" },
          { name: "username", label: "Tên đăng nhập" },
          {
            name: "password",
            label: "Mật khẩu ban đầu",
            defaultValue: "123456",
          },
          { name: "email", label: "Email", type: "email", required: false },
          { name: "phone", label: "Số điện thoại", required: false },
          {
            name: "role",
            label: "Vai trò (ADMIN / THUTHU)",
            defaultValue: "THUTHU",
          },
        ],
    onSubmit: async (data) => {
      try {
        const res = await fetch(API_STAFF, {
          method: staff ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            staff
              ? {
                  id: staff.id,
                  name: data.name,
                  email: data.email,
                  phone: data.phone,
                  role: data.role.toUpperCase(),
                  status: data.status.toUpperCase(),
                }
              : {
                  name: data.name,
                  username: data.username,
                  password: data.password,
                  email: data.email,
                  phone: data.phone,
                  role: data.role.toUpperCase(),
                },
          ),
        });
        const result = await res.json();
        if (!result.success) {
          notify(result.message || "Lỗi lưu thông tin nhân viên!", false);
          return false;
        }
        notify(
          staff ? "Đã cập nhật nhân viên." : "Đã tạo tài khoản nhân viên mới.",
        );
        await fetchStaff();
      } catch (err) {
        notify("Lỗi kết nối server!", false);
        return false;
      }
    },
  });
}

/* =====================================================
   14. ADMIN DROPDOWN, TÀI KHOẢN VÀ CÀI ĐẶT
===================================================== */

function setupAdminDropdown() {
  const adminButton = $("#adminButton");
  const adminDropdown = $("#adminDropdown");
  if (!adminButton || !adminDropdown) return;

  adminButton.addEventListener("click", (event) => {
    event.stopPropagation();
    adminDropdown.classList.toggle("show");
    const arrow = $(".fa-chevron-down", adminButton);
    arrow?.classList.toggle("rotate");
  });

  document.addEventListener("click", (event) => {
    if (
      !adminDropdown.contains(event.target) &&
      !adminButton.contains(event.target)
    ) {
      adminDropdown.classList.remove("show");
      $(".fa-chevron-down", adminButton)?.classList.remove("rotate");
    }
  });
}

function setupAccountAndSettings() {
  const defaultAccount = {
    username: sessionStorage.getItem("lib_username") || "admin",
    fullName: sessionStorage.getItem("lib_fullname") || "Admin",
    email: sessionStorage.getItem("lib_email") || "admin@sachtot.edu.vn",
    role: sessionStorage.getItem("lib_role") || "ADMIN",
  };

  if (defaultAccount.role !== "ADMIN" && $("#menuStaffItem")) {
    $("#menuStaffItem").style.display = "none";
  }

  const defaultSettings = {
    libraryName: "Sách tốt",
    defaultDays: 14,
    maxBooks: 5,
    finePerDay: 5000,
  };

  let account = {
    ...defaultAccount,
    ...(JSON.parse(localStorage.getItem("lib_account")) || {}),
  };
  let settings =
    JSON.parse(localStorage.getItem("lib_settings")) || defaultSettings;

  function renderAccountAndSettings() {
    if ($("#adminButton span"))
      $("#adminButton span").textContent = account.fullName;
    if ($(".top-logo span"))
      $(".top-logo span").textContent = settings.libraryName;

    if ($("#accUsername")) $("#accUsername").value = account.username;
    if ($("#accFullName")) $("#accFullName").value = account.fullName;
    if ($("#accEmail")) $("#accEmail").value = account.email;
    if ($("#accRole")) {
      $("#accRole").value =
        account.role === "ADMIN" ? "Quản trị viên (ADMIN)" : "Thủ thư (THUTHU)";
    }

    if ($("#setLibraryName")) $("#setLibraryName").value = settings.libraryName;
    if ($("#setDefaultDays")) $("#setDefaultDays").value = settings.defaultDays;
    if ($("#setMaxBooks")) $("#setMaxBooks").value = settings.maxBooks;
    if ($("#setFinePerDay")) $("#setFinePerDay").value = settings.finePerDay;
  }

  renderAccountAndSettings();

  $("#accountForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    account.fullName = $("#accFullName").value.trim();
    account.email = $("#accEmail").value.trim();
    localStorage.setItem("lib_account", JSON.stringify(account));
    renderAccountAndSettings();
    notify("Đã lưu thông tin tài khoản.");
  });

  $("#forgotPassInApp")?.addEventListener("click", (e) => {
    e.preventDefault();
    openModal({
      title: "Đặt lại mật khẩu mới",
      fields: [
        {
          name: "email",
          label: `Nhập Email đã đăng ký (${account.username})`,
          type: "email",
          placeholder: "Nhập email để xác minh...",
        },
        {
          name: "newPassword",
          label: "Mật khẩu mới",
          type: "password",
          placeholder: "Tối thiểu 4 ký tự...",
        },
        {
          name: "confirmPassword",
          label: "Xác nhận mật khẩu mới",
          type: "password",
        },
      ],
      onSubmit: (data) => {
        if (data.email.trim().toLowerCase() !== account.email.toLowerCase()) {
          notify("Email không khớp với hồ sơ tài khoản!", false);
          return false;
        }
        if (data.newPassword.length < 4) {
          notify("Mật khẩu mới phải từ 4 ký tự trở lên!", false);
          return false;
        }
        if (data.newPassword !== data.confirmPassword) {
          notify("Xác nhận mật khẩu mới không khớp!", false);
          return false;
        }
        $("#passwordForm")?.reset();
        notify("Đã đặt lại mật khẩu mới thành công!");
      },
    });
  });

  $("#settingsForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    settings = {
      libraryName: $("#setLibraryName").value.trim(),
      defaultDays: Number($("#setDefaultDays").value),
      maxBooks: Number($("#setMaxBooks").value),
      finePerDay: Number($("#setFinePerDay").value),
    };
    localStorage.setItem("lib_settings", JSON.stringify(settings));
    renderAccountAndSettings();
    notify("Đã lưu cấu hình hệ thống.");
  });
}

/* =====================================================
   15. KHỞI ĐỘNG VÀ GẮN SỰ KIỆN
===================================================== */

function startLibrary() {
  $$(".menu-item").forEach((item) => {
    item.addEventListener("click", (event) => {
      event.preventDefault();
      showPage(item.dataset.page);
    });
  });

  $$("[data-page-link]").forEach((item) => {
    item.addEventListener("click", (event) => {
      event.preventDefault();
      const pageName = item.dataset.pageLink;
      if (pageTitles[pageName]) {
        showPage(pageName);
        if (pageName === "borrow") {
          loanFilter = "all";
          $$("[data-loan-filter]").forEach((card) =>
            card.classList.remove("active-filter"),
          );
          renderLoans();
        }
      }
    });
  });

  $("#addBookButton")?.addEventListener("click", () => openBookForm());
  $("#addReaderButton")?.addEventListener("click", () => openReaderForm());
  $("#addLoanButton")?.addEventListener("click", openLoanForm);
  $("#addStaffButton")?.addEventListener("click", () => openStaffForm());

  $("#dashboardRefresh")?.addEventListener("click", () => {
    Promise.all([
      fetchBooks(),
      fetchReaders(),
      fetchLoans(),
      fetchLoanDetails(),
      fetchFines(),
      fetchHistoryLogs(),
    ]);
    notify("Đã làm mới dữ liệu.");
  });

  $("#bookSearch")?.addEventListener("input", (e) =>
    renderBooks(e.target.value),
  );
  $("#readerSearch")?.addEventListener("input", (e) =>
    renderReaders(e.target.value),
  );
  $("#loanSearch")?.addEventListener("input", (e) =>
    renderLoans(e.target.value),
  );
  $("#historySearch")?.addEventListener("input", (e) =>
    renderLoanHistory(e.target.value),
  );
  $("#staffSearch")?.addEventListener("input", (e) =>
    renderStaff(e.target.value),
  );

  $$("[data-loan-filter]").forEach((card) => {
    card.addEventListener("click", () => {
      const selectedFilter = card.dataset.loanFilter;
      loanFilter = loanFilter === selectedFilter ? "all" : selectedFilter;
      $$("[data-loan-filter]").forEach((item) => {
        item.classList.toggle(
          "active-filter",
          item.dataset.loanFilter === loanFilter,
        );
      });
      renderLoans();
    });
  });

  $("#menuToggle")?.addEventListener("click", () => {
    const sidebar = $(".sidebar");
    if (!sidebar) return;
    if (window.innerWidth <= 800) {
      sidebar.classList.toggle("open");
    } else {
      sidebar.classList.toggle("collapsed");
      $(".main")?.classList.toggle("sidebar-collapsed");
    }
  });

  $("#notificationBell")?.addEventListener("click", () => {
    notify("Hệ thống quản lý thư viện đang hoạt động.");
  });

  setupAdminDropdown();
  setupAccountAndSettings();

  fetchBooks();
  fetchCategories();
  fetchReaders();
  fetchLoans();
  fetchAuthors();
  fetchLoanDetails();
  fetchFines();
  fetchHistoryLogs();
  fetchStaff();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startLibrary);
} else {
  startLibrary();
}
