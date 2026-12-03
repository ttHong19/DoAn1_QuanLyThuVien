const AUTH_API_BASE = typeof BASE_API !== "undefined" ? BASE_API : "http://localhost:8080";

document.addEventListener("DOMContentLoaded", function () {
    const passwordForm = document.getElementById("passwordForm");
    if (passwordForm) {
        passwordForm.addEventListener("submit", async function (e) {
            e.preventDefault();

            const oldPassword = document.getElementById("oldPassword").value.trim();
            const newPassword = document.getElementById("newPassword").value.trim();
            const confirmPassword = document.getElementById("confirmPassword").value.trim();
            const username = sessionStorage.getItem("lib_username") || "admin";

            if (newPassword !== confirmPassword) {
                alert("Mật khẩu mới và xác nhận mật khẩu không khớp!");
                return;
            }

            try {
                const response = await fetch(`${AUTH_API_BASE}/api/change-password`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ username, oldPassword, newPassword })
                });

                const data = await response.json();

                if (response.ok && data.success) {
                    alert("Đổi mật khẩu thành công! Vui lòng đăng nhập lại.");
                    passwordForm.reset();
                    sessionStorage.clear();
                    localStorage.removeItem("lib_account");
                    window.location.href = "login.html";
                } else {
                    alert(data.error || "Mật khẩu hiện tại không chính xác!");
                }
            } catch (error) {
                alert("Không thể kết nối tới Server Java!");
            }
        });
    }

    const logoutBtn = document.getElementById("logoutButton");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", function (e) {
            e.preventDefault();
            sessionStorage.clear();
            localStorage.removeItem("lib_account");
            window.location.href = "login.html";
        });
    }
});