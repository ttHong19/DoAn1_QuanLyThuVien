import java.sql.*;
import java.util.ArrayList;
import java.util.List;

public class Sach {

    public static String getAllJson() {
        List<String> list = new ArrayList<>();
        String sql = "SELECT s.MaSach, s.TenSach, s.MaTacGia, t.TenTacGia, s.NXB, s.NamXB, " +
                     "COALESCE(tl.tenTheLoai, s.TheLoai) AS TenTheLoai, s.maTheLoai, s.SoLuong, s.giaSach " +
                     "FROM sach s " +
                     "JOIN tacgia t ON s.MaTacGia = t.MaTacGia " +
                     "LEFT JOIN theloai tl ON s.maTheLoai = tl.maTheLoai " +
                     "ORDER BY s.MaSach";

        try (Connection conn = DatabaseConnection.getConnection();
             Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery(sql)) {

            while (rs.next()) {
                list.add(String.format(java.util.Locale.US,
                    "{\"id\":\"%s\",\"name\":\"%s\",\"authorId\":\"%s\",\"author\":\"%s\",\"publisher\":\"%s\",\"year\":%d,\"categoryId\":%d,\"category\":\"%s\",\"quantity\":%d,\"price\":%.0f}",
                    esc(rs.getString("MaSach")),
                    esc(rs.getString("TenSach")),
                    esc(rs.getString("MaTacGia")),
                    esc(rs.getString("TenTacGia")),
                    esc(rs.getString("NXB")),
                    rs.getInt("NamXB"),
                    rs.getInt("maTheLoai"),
                    esc(rs.getString("TenTheLoai")),
                    rs.getInt("SoLuong"),
                    rs.getDouble("giaSach")
                ));
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return "[" + String.join(",", list) + "]";
    }

    // Lấy danh sách thể loại từ bảng theloai
    public static String getCategoriesJson() {
        List<String> list = new ArrayList<>();
        String sql = "SELECT maTheLoai, tenTheLoai, moTa FROM theloai ORDER BY maTheLoai";
        try (Connection conn = DatabaseConnection.getConnection();
             Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery(sql)) {
            while (rs.next()) {
                list.add(String.format(
                    "{\"id\":%d,\"name\":\"%s\",\"desc\":\"%s\"}",
                    rs.getInt("maTheLoai"),
                    esc(rs.getString("tenTheLoai")),
                    esc(rs.getString("moTa"))
                ));
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return "[" + String.join(",", list) + "]";
    }

    private static int getOrCreateCategoryId(Connection conn, String categoryName) throws SQLException {
        String clean = categoryName.trim();
        String findSql = "SELECT maTheLoai FROM theloai WHERE LOWER(tenTheLoai) = LOWER(?) LIMIT 1";
        try (PreparedStatement ps = conn.prepareStatement(findSql)) {
            ps.setString(1, clean);
            ResultSet rs = ps.executeQuery();
            if (rs.next()) return rs.getInt("maTheLoai");
        }
        String insertSql = "INSERT INTO theloai (tenTheLoai, moTa) VALUES (?, ?)";
        try (PreparedStatement ps = conn.prepareStatement(insertSql, Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, clean);
            ps.setString(2, "Thể loại " + clean);
            ps.executeUpdate();
            ResultSet keys = ps.getGeneratedKeys();
            if (keys.next()) return keys.getInt(1);
        }
        return 7;
    }

    private static String getOrCreateAuthorId(Connection conn, String authorName) throws SQLException {
        String cleanName = authorName.trim();
        String findSql = "SELECT MaTacGia FROM tacgia WHERE LOWER(TenTacGia) = LOWER(?) LIMIT 1";
        try (PreparedStatement ps = conn.prepareStatement(findSql)) {
            ps.setString(1, cleanName);
            ResultSet rs = ps.executeQuery();
            if (rs.next()) return rs.getString("MaTacGia");
        }

        String datePart = java.time.LocalDate.now().toString().replace("-", "");
        String prefix = "TG-" + datePart + "-";
        int maxStt = 0;
        try (PreparedStatement ps = conn.prepareStatement("SELECT MaTacGia FROM tacgia WHERE MaTacGia LIKE ?")) {
            ps.setString(1, prefix + "%");
            ResultSet rs = ps.executeQuery();
            while (rs.next()) {
                try {
                    int stt = Integer.parseInt(rs.getString("MaTacGia").substring(prefix.length()));
                    if (stt > maxStt) maxStt = stt;
                } catch (NumberFormatException ignored) {}
            }
        }
        String newId = prefix + String.format("%03d", maxStt + 1);
        try (PreparedStatement ps = conn.prepareStatement("INSERT INTO tacgia (MaTacGia, TenTacGia) VALUES (?, ?)")) {
            ps.setString(1, newId);
            ps.setString(2, cleanName);
            ps.executeUpdate();
        }
        return newId;
    }

    public static String add(String id, String name, String author, String publisher, int year, String category, int quantity, double price) {
        try (Connection conn = DatabaseConnection.getConnection()) {
            String maTacGia = getOrCreateAuthorId(conn, author);
            int maTheLoai = getOrCreateCategoryId(conn, category);
            String sql = "INSERT INTO sach (MaSach, TenSach, MaTacGia, NXB, NamXB, TheLoai, maTheLoai, SoLuong, giaSach) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
            try (PreparedStatement ps = conn.prepareStatement(sql)) {
                ps.setString(1, id);
                ps.setString(2, name);
                ps.setString(3, maTacGia);
                ps.setString(4, publisher);
                ps.setInt(5, year);
                ps.setString(6, category);
                ps.setInt(7, maTheLoai);
                ps.setInt(8, quantity);
                ps.setDouble(9, price);
                ps.executeUpdate();
                return "{\"success\":true}";
            }
        } catch (SQLException e) {
            return "{\"success\":false,\"message\":\"" + esc(e.getMessage()) + "\"}";
        }
    }

    public static String update(String id, String name, String author, String publisher, int year, String category, int quantity, double price) {
        try (Connection conn = DatabaseConnection.getConnection()) {
            String maTacGia = getOrCreateAuthorId(conn, author);
            int maTheLoai = getOrCreateCategoryId(conn, category);
            String sql = "UPDATE sach SET TenSach=?, MaTacGia=?, NXB=?, NamXB=?, TheLoai=?, maTheLoai=?, SoLuong=?, giaSach=? WHERE MaSach=?";
            try (PreparedStatement ps = conn.prepareStatement(sql)) {
                ps.setString(1, name);
                ps.setString(2, maTacGia);
                ps.setString(3, publisher);
                ps.setInt(4, year);
                ps.setString(5, category);
                ps.setInt(6, maTheLoai);
                ps.setInt(7, quantity);
                ps.setDouble(8, price);
                ps.setString(9, id);
                ps.executeUpdate();
                return "{\"success\":true}";
            }
        } catch (SQLException e) {
            return "{\"success\":false,\"message\":\"" + esc(e.getMessage()) + "\"}";
        }
    }

    public static String delete(String id) {
        try (Connection conn = DatabaseConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement("DELETE FROM sach WHERE MaSach=?")) {
            ps.setString(1, id);
            ps.executeUpdate();
            return "{\"success\":true}";
        } catch (SQLException e) {
            return "{\"success\":false,\"message\":\"Không thể xóa sách này!\"}";
        }
    }

    private static String esc(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}