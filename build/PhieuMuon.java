import java.sql.*;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

public class PhieuMuon {
    private static String generateFineCode(Connection conn) throws SQLException {
        String dateCode = LocalDate.now().format(
                java.time.format.DateTimeFormatter.BASIC_ISO_DATE);

        String sql = "SELECT COUNT(*) + 1 AS nextNumber " +
                "FROM phieuphat " +
                "WHERE maPhieuPhat LIKE ?";

        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, "PP-" + dateCode + "-%");

            try (ResultSet rs = ps.executeQuery()) {
                rs.next();

                int nextNumber = rs.getInt("nextNumber");

                return String.format(
                        java.util.Locale.US,
                        "PP-%s-%03d",
                        dateCode,
                        nextNumber);
            }
        }
    }

    public static String getAllJson() {
        syncOverdueFines();
        List<String> list = new ArrayList<>();
        String sql = "SELECT p.MaPhieu, p.MaDocGia, p.NgayMuon, p.HanTra, p.TrangThai, " +
                "c.MaSach, c.SoLuong, c.NgayTra " +
                "FROM phieumuon p JOIN chitietmuon c ON p.MaPhieu = c.MaPhieu ORDER BY p.MaPhieu DESC";

        try (Connection conn = DatabaseConnection.getConnection();
                Statement stmt = conn.createStatement();
                ResultSet rs = stmt.executeQuery(sql)) {

            while (rs.next()) {
                String returnDate = rs.getString("NgayTra");
                String itemJson = String.format("[{\"bookId\":\"%s\",\"quantity\":%d}]",
                        esc(rs.getString("MaSach")), rs.getInt("SoLuong"));

                list.add(String.format(
                        "{\"id\":\"%s\",\"readerId\":\"%s\",\"borrowDate\":\"%s\",\"dueDate\":\"%s\",\"returnDate\":\"%s\",\"status\":\"%s\",\"items\":%s}",
                        esc(rs.getString("MaPhieu")),
                        esc(rs.getString("MaDocGia")),
                        esc(rs.getString("NgayMuon")),
                        esc(rs.getString("HanTra")),
                        esc(returnDate == null ? "" : returnDate),
                        esc(rs.getString("TrangThai")),
                        itemJson));
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return "[" + String.join(",", list) + "]";
    }

    public static String add(String id, String readerId, String bookId, int quantity, String borrowDate, String dueDate,
            int maNV) {
        if (id == null || id.isEmpty()) {
            id = "PM" + String.format("%03d", (int) (System.currentTimeMillis() % 900) + 100);
        }
        Connection conn = null;
        try {
            conn = DatabaseConnection.getConnection();
            conn.setAutoCommit(false);
            // KIỂM TRA ĐỘC GIẢ CÒN PHIẾU PHẠT CHƯA NỘP
            String sqlCheckUnpaid = "SELECT COUNT(*) FROM phieuphat " +
                    "WHERE MaDocGia = ? AND trangThai = 'CHUA_NOP'";

            try (PreparedStatement ps = conn.prepareStatement(sqlCheckUnpaid)) {
                ps.setString(1, readerId);

                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next() && rs.getInt(1) > 0) {
                        conn.rollback();
                        return "{\"success\":false,\"message\":\"Độc giả còn phiếu phạt chưa xử lý, vui lòng thanh toán hoặc xử lý phiếu phạt trước khi mượn sách mới!\"}";
                    }
                }
            }

            try (PreparedStatement ps = conn
                    .prepareStatement("UPDATE sach SET SoLuong = SoLuong - ? WHERE MaSach = ? AND SoLuong >= ?")) {
                ps.setInt(1, quantity);
                ps.setString(2, bookId);
                ps.setInt(3, quantity);
                if (ps.executeUpdate() == 0) {
                    conn.rollback();
                    return "{\"success\":false,\"message\":\"Mã sách không tồn tại hoặc số lượng trong kho không đủ!\"}";
                }
            }

            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO phieumuon (MaPhieu, MaDocGia, NgayMuon, HanTra, TrangThai) VALUES (?, ?, ?, ?, 'Đang mượn')")) {
                ps.setString(1, id);
                ps.setString(2, readerId);
                ps.setString(3, borrowDate);
                ps.setString(4, dueDate);
                ps.executeUpdate();
            }

            try (PreparedStatement ps = conn.prepareStatement(
                    "INSERT INTO chitietmuon (MaPhieu, MaSach, SoLuong, TrangThai) VALUES (?, ?, ?, 'Đang mượn')")) {
                ps.setString(1, id);
                ps.setString(2, bookId);
                ps.setInt(3, quantity);
                ps.executeUpdate();
            }

            // Ghi lịch sử MƯỢN vào bảng lichsumuontra
            String sqlLog = "INSERT INTO lichsumuontra (maPhieuMuon, maSach, loaiHoatDong, hanTraMoi, maNV, ghiChu) VALUES (?, ?, 'MUON', ?, ?, ?)";
            try (PreparedStatement ps = conn.prepareStatement(sqlLog)) {
                ps.setString(1, id);
                ps.setString(2, bookId);
                ps.setString(3, dueDate);
                if (maNV > 0)
                    ps.setInt(4, maNV);
                else
                    ps.setNull(4, Types.INTEGER);
                ps.setString(5, "Lập phiếu mượn " + quantity + " cuốn");
                ps.executeUpdate();
            }

            conn.commit();
            return "{\"success\":true,\"id\":\"" + esc(id) + "\"}";
        } catch (SQLException e) {
            try {
                if (conn != null)
                    conn.rollback();
            } catch (SQLException ex) {
            }
            return "{\"success\":false,\"message\":\"Lỗi lập phiếu: " + esc(e.getMessage()) + "\"}";
        } finally {
            try {
                if (conn != null)
                    conn.close();
            } catch (SQLException e) {
            }
        }
    }

    // Gia hạn phiếu mượn & lưu lịch sử vào lichsumuontra

    public static String extendLoan(String maPhieu, String hanTraMoi, int maNV, String ghiChu) {
        Connection conn = null;

        try {
            conn = DatabaseConnection.getConnection();
            conn.setAutoCommit(false);

            // 1. Kiểm tra phiếu mượn còn hiệu lực
            String sqlCheck = "SELECT p.HanTra, c.MaSach " +
                    "FROM phieumuon p " +
                    "JOIN chitietmuon c ON p.MaPhieu = c.MaPhieu " +
                    "WHERE p.MaPhieu = ? AND p.TrangThai = 'Đang mượn'";

            String hanTraCu;
            String maSach;

            try (PreparedStatement ps = conn.prepareStatement(sqlCheck)) {
                ps.setString(1, maPhieu);

                try (ResultSet rs = ps.executeQuery()) {
                    if (!rs.next()) {
                        conn.rollback();
                        return "{\"success\":false,\"message\":\"Phiếu mượn không tồn tại hoặc đã trả!\"}";
                    }

                    hanTraCu = rs.getString("HanTra");
                    maSach = rs.getString("MaSach");
                }
            }

            // 2. Không cho gia hạn nếu đã quá hạn
            LocalDate ngayHetHan = LocalDate.parse(hanTraCu);

            if (ngayHetHan.isBefore(LocalDate.now())) {
                conn.rollback();
                return "{\"success\":false,\"message\":\"Sách đã quá hạn, không được gia hạn!\"}";
            }

            // 3. Không cho gia hạn nếu phiếu mượn đã phát sinh phiếu phạt
            String sqlFine = "SELECT COUNT(*) FROM phieuphat WHERE maPhieuMuon = ?";

            try (PreparedStatement ps = conn.prepareStatement(sqlFine)) {
                ps.setString(1, maPhieu);

                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next() && rs.getInt(1) > 0) {
                        conn.rollback();
                        return "{\"success\":false,\"message\":\"Phiếu mượn đã phát sinh phiếu phạt, không được gia hạn! Vui lòng trả sách và xử lý khoản phạt.\"}";
                    }
                }
            }

            // 4. Cập nhật hạn trả mới
            String sqlUpdate = "UPDATE phieumuon SET HanTra = ? WHERE MaPhieu = ?";

            try (PreparedStatement ps = conn.prepareStatement(sqlUpdate)) {
                ps.setString(1, hanTraMoi);
                ps.setString(2, maPhieu);
                ps.executeUpdate();
            }

            // 5. Ghi lịch sử gia hạn
            String sqlHistory = "INSERT INTO lichsumuontra " +
                    "(maPhieuMuon, maSach, loaiHoatDong, hanTraCu, hanTraMoi, maNV, ghiChu) " +
                    "VALUES (?, ?, 'GIAHAN', ?, ?, ?, ?)";

            try (PreparedStatement ps = conn.prepareStatement(sqlHistory)) {
                ps.setString(1, maPhieu);
                ps.setString(2, maSach);
                ps.setString(3, hanTraCu);
                ps.setString(4, hanTraMoi);

                if (maNV > 0) {
                    ps.setInt(5, maNV);
                } else {
                    ps.setNull(5, java.sql.Types.INTEGER);
                }

                ps.setString(6, ghiChu == null || ghiChu.isEmpty()
                        ? "Gia hạn mượn sách"
                        : ghiChu);

                ps.executeUpdate();
            }

            conn.commit();
            return "{\"success\":true,\"message\":\"Gia hạn phiếu mượn thành công!\"}";

        } catch (Exception e) {
            try {
                if (conn != null)
                    conn.rollback();
            } catch (SQLException ex) {
                ex.printStackTrace();
            }

            return "{\"success\":false,\"message\":\"" + esc(e.getMessage()) + "\"}";

        } finally {
            try {
                if (conn != null)
                    conn.close();
            } catch (SQLException e) {
                e.printStackTrace();
            }
        }
    }

    // Trả sách (hỗ trợ trả một phần hoặc trả toàn bộ + tự động xử phạt nếu quá hạn)
    public static String returnBook(String maPhieu, String returnDate, int returnQty, int finePerDay, int maNV) {
        Connection conn = null;
        try {
            conn = DatabaseConnection.getConnection();
            conn.setAutoCommit(false);

            String sqlGet = "SELECT p.MaDocGia, p.HanTra, c.MaSach, c.SoLuong FROM phieumuon p JOIN chitietmuon c ON p.MaPhieu = c.MaPhieu WHERE p.MaPhieu = ? AND c.TrangThai = 'Đang mượn'";
            String maDocGia = null, hanTraStr = null, maSach = null;
            int dangMuonQty = 0;

            try (PreparedStatement ps = conn.prepareStatement(sqlGet)) {
                ps.setString(1, maPhieu);
                ResultSet rs = ps.executeQuery();
                if (rs.next()) {
                    maDocGia = rs.getString("MaDocGia");
                    hanTraStr = rs.getString("HanTra");
                    maSach = rs.getString("MaSach");
                    dangMuonQty = rs.getInt("SoLuong");
                } else {
                    return "{\"success\":false,\"message\":\"Phiếu mượn không hợp lệ hoặc đã trả!\"}";
                }
            }

            int actualReturn = (returnQty <= 0 || returnQty >= dangMuonQty) ? dangMuonQty : returnQty;
            int remaining = dangMuonQty - actualReturn;

            if (remaining == 0) {
                try (PreparedStatement ps = conn
                        .prepareStatement("UPDATE phieumuon SET TrangThai = 'Đã trả' WHERE MaPhieu = ?")) {
                    ps.setString(1, maPhieu);
                    ps.executeUpdate();
                }
                try (PreparedStatement ps = conn.prepareStatement(
                        "UPDATE chitietmuon SET TrangThai = 'Đã trả', NgayTra = ? WHERE MaPhieu = ?")) {
                    ps.setString(1, returnDate);
                    ps.setString(2, maPhieu);
                    ps.executeUpdate();
                }
            } else {
                // Trả lẻ một phần: giảm số lượng đang mượn còn lại
                try (PreparedStatement ps = conn
                        .prepareStatement("UPDATE chitietmuon SET SoLuong = ? WHERE MaPhieu = ?")) {
                    ps.setInt(1, remaining);
                    ps.setString(2, maPhieu);
                    ps.executeUpdate();
                }
            }

            // Cộng lại kho sách
            try (PreparedStatement ps = conn
                    .prepareStatement("UPDATE sach SET SoLuong = SoLuong + ? WHERE MaSach = ?")) {
                ps.setInt(1, actualReturn);
                ps.setString(2, maSach);
                ps.executeUpdate();
            }

            // Ghi vào lichsumuontra
            String sqlLog = "INSERT INTO lichsumuontra (maPhieuMuon, maSach, loaiHoatDong, ngayTraThucTe, maNV, ghiChu) VALUES (?, ?, 'TRA', ?, ?, ?)";
            try (PreparedStatement ps = conn.prepareStatement(sqlLog)) {
                ps.setString(1, maPhieu);
                ps.setString(2, maSach);
                ps.setString(3, returnDate);
                if (maNV > 0)
                    ps.setInt(4, maNV);
                else
                    ps.setNull(4, Types.INTEGER);
                ps.setString(5,
                        "Trả " + actualReturn + " cuốn" + (remaining > 0 ? " (còn nợ " + remaining + " cuốn)" : ""));
                ps.executeUpdate();
            }

            // Kiểm tra quá hạn và cập nhật phiếu phạt
            long overdueDays = ChronoUnit.DAYS.between(
                    LocalDate.parse(hanTraStr),
                    LocalDate.parse(returnDate));

            double tienPhat = 0;

            if (overdueDays > 0) {
                int rate = finePerDay > 0 ? finePerDay : 5000;
                tienPhat = overdueDays * rate * actualReturn;

                // Kiểm tra phiếu phạt đã được tạo tự động trước đó chưa
                String sqlCheckFine = "SELECT maPhat, soNgayQuaHan, tienPhat FROM phieuphat " +
                        "WHERE maPhieuMuon = ? AND maSach = ? " +
                        "AND trangThai = 'CHUA_NOP' " +
                        "ORDER BY maPhat DESC LIMIT 1";

                boolean daCoPhieuPhat = false;

                try (PreparedStatement ps = conn.prepareStatement(sqlCheckFine)) {
                    ps.setString(1, maPhieu);
                    ps.setString(2, maSach);

                    try (ResultSet rs = ps.executeQuery()) {
                        if (rs.next()) {
                            int maPhat = rs.getInt("maPhat");

                            String sqlUpdateFine = "UPDATE phieuphat SET soNgayQuaHan = ?, " +
                                    "tienPhat = ?, lyDo = ?, maNV = ? " +
                                    "WHERE maPhat = ?";

                            try (PreparedStatement update = conn.prepareStatement(sqlUpdateFine)) {
                                update.setLong(1, overdueDays);
                                update.setDouble(2, tienPhat);
                                update.setString(3,
                                        "Trả trễ " + overdueDays + " ngày (" +
                                                actualReturn + " cuốn)");

                                if (maNV > 0) {
                                    update.setInt(4, maNV);
                                } else {
                                    update.setNull(4, Types.INTEGER);
                                }

                                update.setInt(5, maPhat);
                                update.executeUpdate();
                            }

                            daCoPhieuPhat = true;
                        }
                    }
                }

                // Nếu chưa có phiếu phạt thì mới tạo

                if (!daCoPhieuPhat) {
                    String sqlFine = "INSERT INTO phieuphat " +
                            "(maPhieuPhat, maPhieuMuon, maSach, maDocGia, " +
                            "soNgayQuaHan, tienPhat, lyDo, trangThai, maNV) " +
                            "VALUES (?, ?, ?, ?, ?, ?, ?, 'CHUA_NOP', ?)";

                    try (PreparedStatement ps = conn.prepareStatement(sqlFine)) {
                        ps.setString(1, generateFineCode(conn));
                        ps.setString(2, maPhieu);
                        ps.setString(3, maSach);
                        ps.setString(4, maDocGia);
                        ps.setLong(5, overdueDays);
                        ps.setDouble(6, tienPhat);
                        ps.setString(7, "Trả trễ " + overdueDays + " ngày (" +
                                actualReturn + " cuốn)");

                        if (maNV > 0) {
                            ps.setInt(8, maNV);
                        } else {
                            ps.setNull(8, Types.INTEGER);
                        }

                        ps.executeUpdate();
                    }
                }

            }

            conn.commit();
            return String.format(java.util.Locale.US, "{\"success\":true,\"overdueDays\":%d,\"fineAmount\":%.0f}",
                    Math.max(0, overdueDays), tienPhat);
        } catch (SQLException e) {
            try {
                if (conn != null)
                    conn.rollback();
            } catch (SQLException ex) {
            }
            return "{\"success\":false,\"message\":\"" + esc(e.getMessage()) + "\"}";
        } finally {
            try {
                if (conn != null)
                    conn.close();
            } catch (SQLException e) {
            }
        }
    }

    // Lấy danh sách phiếu phạt quá hạn

    // TỰ ĐỘNG KIỂM TRA VÀ LẬP PHIẾU PHẠT QUÁ HẠN

    public static void syncOverdueFines() {
        String sqlSelect = "SELECT p.MaPhieu, p.MaDocGia, p.HanTra, " +
                "c.MaSach, c.SoLuong, " +
                "DATEDIFF(CURDATE(), p.HanTra) AS soNgay " +
                "FROM phieumuon p " +
                "JOIN chitietmuon c ON p.MaPhieu = c.MaPhieu " +
                "WHERE p.TrangThai = 'Đang mượn' " +
                "AND c.TrangThai = 'Đang mượn' " +
                "AND DATEDIFF(CURDATE(), p.HanTra) > 0";

        String sqlCheck = "SELECT maPhat FROM phieuphat " +
                "WHERE maPhieuMuon = ? AND maSach = ? " +
                "LIMIT 1";

        String sqlInsert = "INSERT INTO phieuphat " +
                "(maPhieuPhat, maPhieuMuon, maSach, maDocGia, " +
                "soNgayQuaHan, tienPhat, lyDo, trangThai) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, 'CHUA_NOP')";

        String sqlUpdate = "UPDATE phieuphat SET " +
                "soNgayQuaHan = ?, tienPhat = ?, lyDo = ? " +
                "WHERE maPhieuMuon = ? AND maSach = ? " +
                "AND trangThai = 'CHUA_NOP'";

        try (Connection conn = DatabaseConnection.getConnection();
                PreparedStatement select = conn.prepareStatement(sqlSelect);
                ResultSet rs = select.executeQuery()) {

            while (rs.next()) {
                String maPhieu = rs.getString("MaPhieu");
                String maSach = rs.getString("MaSach");
                String maDocGia = rs.getString("MaDocGia");

                int soLuong = rs.getInt("SoLuong");
                int soNgay = rs.getInt("soNgay");
                double tienPhat = (double) soNgay * 5000 * soLuong;

                String lyDo = "Sách quá hạn " + soNgay +
                        " ngày (" + soLuong + " cuốn chưa trả)";

                boolean daTonTai = false;

                try (PreparedStatement check = conn.prepareStatement(sqlCheck)) {
                    check.setString(1, maPhieu);
                    check.setString(2, maSach);

                    try (ResultSet checkRs = check.executeQuery()) {
                        daTonTai = checkRs.next();
                    }
                }

                if (daTonTai) {
                    try (PreparedStatement update = conn.prepareStatement(sqlUpdate)) {
                        update.setInt(1, soNgay);
                        update.setDouble(2, tienPhat);
                        update.setString(3, lyDo);
                        update.setString(4, maPhieu);
                        update.setString(5, maSach);
                        update.executeUpdate();
                    }
                } else {
                    String fineCode = generateFineCode(conn);

                    try (PreparedStatement insert = conn.prepareStatement(sqlInsert)) {
                        insert.setString(1, fineCode);
                        insert.setString(2, maPhieu);
                        insert.setString(3, maSach);
                        insert.setString(4, maDocGia);
                        insert.setInt(5, soNgay);
                        insert.setDouble(6, tienPhat);
                        insert.setString(7, lyDo);
                        insert.executeUpdate();
                    }
                }
            }

        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    public static String getFinesJson() {
        syncOverdueFines();

        List<String> list = new ArrayList<>();

        String sql = "SELECT pp.maPhat, pp.maPhieuPhat, pp.maPhieuMuon, " +
                "pp.maSach, s.TenSach, pp.maDocGia, d.HoTen, " +
                "pp.soNgayQuaHan, pp.tienPhat, pp.lyDo, " +
                "pp.ngayLap, pp.trangThai " +
                "FROM phieuphat pp " +
                "LEFT JOIN sach s ON pp.maSach = s.MaSach " +
                "LEFT JOIN docgia d ON pp.maDocGia = d.MaDocGia " +
                "ORDER BY pp.maPhat DESC";

        try (Connection conn = DatabaseConnection.getConnection();
                PreparedStatement ps = conn.prepareStatement(sql);
                ResultSet rs = ps.executeQuery()) {

            while (rs.next()) {
                String itemJson = String.format(
                        java.util.Locale.US,
                        "{\"id\":%d,\"fineCode\":\"%s\",\"loanId\":\"%s\"," +
                                "\"bookId\":\"%s\",\"bookName\":\"%s\"," +
                                "\"readerId\":\"%s\",\"readerName\":\"%s\"," +
                                "\"days\":%d,\"amount\":%.0f,\"reason\":\"%s\"," +
                                "\"date\":\"%s\",\"status\":\"%s\"}",

                        rs.getInt("maPhat"),
                        esc(rs.getString("maPhieuPhat")),
                        esc(rs.getString("maPhieuMuon")),
                        esc(rs.getString("maSach")),
                        esc(rs.getString("TenSach")),
                        esc(rs.getString("maDocGia")),
                        esc(rs.getString("HoTen")),
                        rs.getInt("soNgayQuaHan"),
                        rs.getDouble("tienPhat"),
                        esc(rs.getString("lyDo")),
                        esc(rs.getString("ngayLap")),
                        esc(rs.getString("trangThai")));

                list.add(itemJson);
            }

        } catch (SQLException e) {
            e.printStackTrace();
        }

        return "[" + String.join(",", list) + "]";
    }

    public static boolean updateFineStatus(int maPhat, String trangThai) {
        String sql = "UPDATE phieuphat SET trangThai = ? WHERE maPhat = ?";

        try (Connection conn = DatabaseConnection.getConnection();
                PreparedStatement ps = conn.prepareStatement(sql)) {

            ps.setString(1, trangThai);
            ps.setInt(2, maPhat);

            return ps.executeUpdate() > 0;

        } catch (SQLException e) {
            e.printStackTrace();
            return false;
        }
    }

    // Lấy toàn bộ nhật ký hoạt động mượn / gia hạn / trả từ lichsumuontra
    public static String getHistoryLogsJson() {
        List<String> list = new ArrayList<>();
        String sql = "SELECT ls.maLichSu, ls.maPhieuMuon, ls.maSach, s.TenSach, d.HoTen AS TenDocGia, " +
                "ls.loaiHoatDong, ls.ngayThucHien, ls.hanTraCu, ls.hanTraMoi, ls.ngayTraThucTe, ls.ghiChu, nv.hoTen AS TenNV "
                +
                "FROM lichsumuontra ls " +
                "LEFT JOIN phieumuon pm ON ls.maPhieuMuon = pm.MaPhieu " +
                "LEFT JOIN docgia d ON pm.MaDocGia = d.MaDocGia " +
                "LEFT JOIN sach s ON ls.maSach = s.MaSach " +
                "LEFT JOIN nhanvien nv ON ls.maNV = nv.maNV " +
                "ORDER BY ls.maLichSu DESC";
        try (Connection conn = DatabaseConnection.getConnection();
                Statement stmt = conn.createStatement();
                ResultSet rs = stmt.executeQuery(sql)) {
            while (rs.next()) {
                list.add(String.format(
                        "{\"id\":%d,\"loanId\":\"%s\",\"bookId\":\"%s\",\"bookName\":\"%s\",\"readerName\":\"%s\",\"action\":\"%s\",\"time\":\"%s\",\"oldDue\":\"%s\",\"newDue\":\"%s\",\"returnDate\":\"%s\",\"note\":\"%s\",\"staff\":\"%s\"}",
                        rs.getInt("maLichSu"),
                        esc(rs.getString("maPhieuMuon")),
                        esc(rs.getString("maSach")),
                        esc(rs.getString("TenSach")),
                        esc(rs.getString("TenDocGia")),
                        esc(rs.getString("loaiHoatDong")),
                        esc(rs.getString("ngayThucHien")),
                        esc(rs.getString("hanTraCu")),
                        esc(rs.getString("hanTraMoi")),
                        esc(rs.getString("ngayTraThucTe")),
                        esc(rs.getString("ghiChu")),
                        esc(rs.getString("TenNV"))));
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return "[" + String.join(",", list) + "]";
    }

    public static String delete(String maPhieu) {
        Connection conn = null;
        try {
            conn = DatabaseConnection.getConnection();
            conn.setAutoCommit(false);

            try (PreparedStatement check = conn.prepareStatement("SELECT TrangThai FROM phieumuon WHERE MaPhieu = ?")) {
                check.setString(1, maPhieu);
                ResultSet rs = check.executeQuery();
                if (!rs.next() || !"Đã trả".equals(rs.getString("TrangThai"))) {
                    return "{\"success\":false,\"message\":\"Chỉ được xóa phiếu đã trả sách!\"}";
                }
            }

            try (PreparedStatement ps1 = conn.prepareStatement("DELETE FROM chitietmuon WHERE MaPhieu = ?")) {
                ps1.setString(1, maPhieu);
                ps1.executeUpdate();
            }
            try (PreparedStatement ps2 = conn.prepareStatement("DELETE FROM phieumuon WHERE MaPhieu = ?")) {
                ps2.setString(1, maPhieu);
                ps2.executeUpdate();
            }

            conn.commit();
            return "{\"success\":true}";
        } catch (SQLException e) {
            try {
                if (conn != null)
                    conn.rollback();
            } catch (SQLException ex) {
            }
            return "{\"success\":false,\"message\":\"" + esc(e.getMessage()) + "\"}";
        } finally {
            try {
                if (conn != null)
                    conn.close();
            } catch (SQLException e) {
            }
        }
    }

    private static String esc(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}