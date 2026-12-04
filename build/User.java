import java.sql.*;
import java.util.ArrayList;
import java.util.List;

public class User {

    // 1. Kiểm tra đăng nhập qua bảng nhanvien
    public static String login(String username, String password) {
        String sql = "SELECT maNV, username, hoTen, email, vaiTro, trangThai FROM nhanvien WHERE username = ? AND password = ?";
        try (Connection conn = DatabaseConnection.getConnection();
             PreparedStatement stmt = conn.prepareStatement(sql)) {
            stmt.setString(1, username);
            stmt.setString(2, password);
            ResultSet rs = stmt.executeQuery();

            if (rs.next()) {
                if (!"HOATDONG".equalsIgnoreCase(rs.getString("trangThai"))) {
                    return "{\"success\":false,\"error\":\"Tài khoản của bạn đã bị khóa!\"}";
                }
                return String.format(
                    "{\"success\":true,\"maNV\":%d,\"username\":\"%s\",\"fullName\":\"%s\",\"email\":\"%s\",\"role\":\"%s\"}",
                    rs.getInt("maNV"),
                    esc(rs.getString("username")),
                    esc(rs.getString("hoTen")),
                    esc(rs.getString("email")),
                    esc(rs.getString("vaiTro"))
                );
            } else {
                return "{\"success\":false,\"error\":\"Sai tên đăng nhập hoặc mật khẩu!\"}";
            }
        } catch (SQLException e) {
            e.printStackTrace();
            return "{\"success\":false,\"error\":\"Lỗi kết nối cơ sở dữ liệu!\"}";
        }
    }

    // 2. Đổi mật khẩu trong bảng nhanvien
    public static String changePassword(String username, String oldPassword, String newPassword) {
        String checkSql = "SELECT maNV FROM nhanvien WHERE username = ? AND password = ?";
        String updateSql = "UPDATE nhanvien SET password = ? WHERE username = ?";

        try (Connection conn = DatabaseConnection.getConnection()) {
            try (PreparedStatement checkStmt = conn.prepareStatement(checkSql)) {
                checkStmt.setString(1, username);
                checkStmt.setString(2, oldPassword);
                if (!checkStmt.executeQuery().next()) {
                    return "{\"success\":false,\"error\":\"Mật khẩu hiện tại không chính xác!\"}";
                }
            }
            try (PreparedStatement updateStmt = conn.prepareStatement(updateSql)) {
                updateStmt.setString(1, newPassword);
                updateStmt.setString(2, username);
                updateStmt.executeUpdate();
                return "{\"success\":true,\"message\":\"Đổi mật khẩu thành công!\"}";
            }
        } catch (SQLException e) {
            return "{\"success\":false,\"error\":\"Lỗi cập nhật mật khẩu!\"}";
        }
    }

    // 3. Lấy danh sách nhân viên / thủ thư
    public static String getAllJson() {
        List<String> list = new ArrayList<>();
        String sql = "SELECT maNV, hoTen, username, email, sdt, vaiTro, trangThai FROM nhanvien ORDER BY maNV";
        try (Connection conn = DatabaseConnection.getConnection();
             Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery(sql)) {
            while (rs.next()) {
                list.add(String.format(
                    "{\"id\":%d,\"name\":\"%s\",\"username\":\"%s\",\"email\":\"%s\",\"phone\":\"%s\",\"role\":\"%s\",\"status\":\"%s\"}",
                    rs.getInt("maNV"),
                    esc(rs.getString("hoTen")),
                    esc(rs.getString("username")),
                    esc(rs.getString("email")),
                    esc(rs.getString("sdt")),
                    esc(rs.getString("vaiTro")),
                    esc(rs.getString("trangThai"))
                ));
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return "[" + String.join(",", list) + "]";
    }

    // 4. Thêm nhân viên mới
    public static String add(String name, String username, String password, String email, String phone, String role) {
        String sql = "INSERT INTO nhanvien (hoTen, username, password, email, sdt, vaiTro, trangThai) VALUES (?, ?, ?, ?, ?, ?, 'HOATDONG')";
        try (Connection conn = DatabaseConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, name);
            ps.setString(2, username);
            ps.setString(3, password.isEmpty() ? "123456" : password);
            ps.setString(4, email);
            ps.setString(5, phone);
            ps.setString(6, role.isEmpty() ? "THUTHU" : role);
            ps.executeUpdate();
            return "{\"success\":true}";
        } catch (SQLException e) {
            return "{\"success\":false,\"message\":\"Tên đăng nhập đã tồn tại hoặc dữ liệu không hợp lệ!\"}";
        }
    }

    // 5. Cập nhật trạng thái / vai trò nhân viên
    public static String update(int id, String name, String email, String phone, String role, String status) {
        String sql = "UPDATE nhanvien SET hoTen=?, email=?, sdt=?, vaiTro=?, trangThai=? WHERE maNV=?";
        try (Connection conn = DatabaseConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, name);
            ps.setString(2, email);
            ps.setString(3, phone);
            ps.setString(4, role);
            ps.setString(5, status);
            ps.setInt(6, id);
            ps.executeUpdate();
            return "{\"success\":true}";
        } catch (SQLException e) {
            return "{\"success\":false,\"message\":\"" + esc(e.getMessage()) + "\"}";
        }
    }

    private static String esc(String val) {
        return val == null ? "" : val.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}