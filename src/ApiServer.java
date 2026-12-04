import java.awt.Desktop;
import java.net.URI;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;

public class ApiServer {

    public static void main(String[] args) throws IOException {
        // KIỂM TRA KẾT NỐI MYSQL
        try (Connection conn = DatabaseConnection.getConnection()) {
            if (conn.isValid(2)) {
                System.out.println("Ket noi MySQL thanh cong!");
            }
        } catch (SQLException e) {
            System.out.println("Khong the ket noi MySQL!");
            e.printStackTrace();
            return;
        }
        HttpServer server = HttpServer.create(new InetSocketAddress(8080), 0);

        // 1. API SÁCH (kèm giaSach & maTheLoai)
        server.createContext("/api/books", exchange -> {
            if (handleCors(exchange))
                return;
            String method = exchange.getRequestMethod();
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);

            if ("GET".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, Sach.getAllJson());
            } else if ("POST".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, Sach.add(
                        getVal(body, "id"), getVal(body, "name"), getVal(body, "author"),
                        getVal(body, "publisher"), getInt(body, "year"), getVal(body, "category"),
                        getInt(body, "quantity"), getDouble(body, "price")));
            } else if ("PUT".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, Sach.update(
                        getVal(body, "id"), getVal(body, "name"), getVal(body, "author"),
                        getVal(body, "publisher"), getInt(body, "year"), getVal(body, "category"),
                        getInt(body, "quantity"), getDouble(body, "price")));
            } else if ("DELETE".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, Sach.delete(getQueryParam(exchange, "id")));
            }
        });

        // 2. API THỂ LOẠI
        server.createContext("/api/categories", exchange -> {
            if (handleCors(exchange))
                return;
            if ("GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJson(exchange, 200, Sach.getCategoriesJson());
            }
        });

        // 3. API ĐỘC GIẢ
        server.createContext("/api/readers", exchange -> {
            if (handleCors(exchange))
                return;
            String method = exchange.getRequestMethod();
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);

            if ("GET".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, DocGia.getAllJson());
            } else if ("POST".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, DocGia.add(
                        getVal(body, "id"), getVal(body, "name"), getVal(body, "birthday"),
                        getVal(body, "gender"), getVal(body, "phone"), getVal(body, "type")));
            } else if ("PUT".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, DocGia.update(
                        getVal(body, "id"), getVal(body, "name"), getVal(body, "birthday"),
                        getVal(body, "gender"), getVal(body, "phone"), getVal(body, "type")));
            } else if ("DELETE".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, DocGia.delete(getQueryParam(exchange, "id")));
            }
        });

        // 4. API MƯỢN - TRẢ (hỗ trợ trả một phần & tự động tính phạt quá hạn)
        server.createContext("/api/loans", exchange -> {
            if (handleCors(exchange))
                return;
            String method = exchange.getRequestMethod();
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);

            if ("GET".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, PhieuMuon.getAllJson());
            } else if ("POST".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, PhieuMuon.add(
                        getVal(body, "id"), getVal(body, "readerId"), getVal(body, "bookId"),
                        getInt(body, "quantity"), getVal(body, "borrowDate"), getVal(body, "dueDate"),
                        getInt(body, "maNV")));
            } else if ("PUT".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, PhieuMuon.returnBook(
                        getVal(body, "id"), getVal(body, "returnDate"),
                        getInt(body, "returnQty"), getInt(body, "finePerDay"), getInt(body, "maNV")));
            } else if ("DELETE".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, PhieuMuon.delete(getQueryParam(exchange, "id")));
            }
        });

        // 5. API GIA HẠN MƯỢN
        server.createContext("/api/loans/extend", exchange -> {
            if (handleCors(exchange))
                return;
            if ("PUT".equalsIgnoreCase(exchange.getRequestMethod())
                    || "POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                sendJson(exchange, 200, PhieuMuon.extendLoan(
                        getVal(body, "id"), getVal(body, "newDueDate"), getInt(body, "maNV"), getVal(body, "note")));
            }
        });

        // 6. API XỬ PHẠT QUÁ HẠN
        server.createContext("/api/fines", exchange -> {
            if (handleCors(exchange))
                return;

            String method = exchange.getRequestMethod();

            if ("GET".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, PhieuMuon.getFinesJson());

            } else if ("PUT".equalsIgnoreCase(method)) {
                String body = new String(
                        exchange.getRequestBody().readAllBytes(),
                        StandardCharsets.UTF_8);

                boolean success = PhieuMuon.updateFineStatus(
                        getInt(body, "id"),
                        getVal(body, "status"));

                if (success) {
                    sendJson(exchange, 200,
                            "{\"success\":true,\"message\":\"Cập nhật phiếu phạt thành công\"}");
                } else {
                    sendJson(exchange, 400,
                            "{\"success\":false,\"message\":\"Cập nhật phiếu phạt thất bại\"}");
                }
            }
        });

        // 7. API NHẬT KÝ MƯỢN - GIA HẠN - TRẢ NHIỀU LẦN
        server.createContext("/api/history-logs", exchange -> {
            if (handleCors(exchange))
                return;
            if ("GET".equalsIgnoreCase(exchange.getRequestMethod())) {
                sendJson(exchange, 200, PhieuMuon.getHistoryLogsJson());
            }
        });

        // 8. API TÁC GIẢ & CHI TIẾT MƯỢN
        server.createContext("/api/authors", exchange -> {
            if (handleCors(exchange))
                return;
            if ("GET".equalsIgnoreCase(exchange.getRequestMethod()))
                sendJson(exchange, 200, Tacgia.getAllJson());
        });

        server.createContext("/api/loan-details", exchange -> {
            if (handleCors(exchange))
                return;
            if ("GET".equalsIgnoreCase(exchange.getRequestMethod()))
                sendJson(exchange, 200, Chitietmuon.getAllJson());
        });

        // 9. API ĐĂNG NHẬP, ĐỔI MẬT KHẨU & NHÂN VIÊN / THỦ THƯ
        server.createContext("/api/login", exchange -> {
            if (handleCors(exchange))
                return;
            if ("POST".equalsIgnoreCase(exchange.getRequestMethod())) {
                String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                String resJson = User.login(getVal(body, "username"), getVal(body, "password"));
                sendJson(exchange, resJson.contains("\"success\":true") ? 200 : 401, resJson);
            }
        });

        server.createContext("/api/change-password", exchange -> {
            if (handleCors(exchange))
                return;
            if ("PUT".equalsIgnoreCase(exchange.getRequestMethod())) {
                String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                String resJson = User.changePassword(getVal(body, "username"), getVal(body, "oldPassword"),
                        getVal(body, "newPassword"));
                sendJson(exchange, resJson.contains("\"success\":true") ? 200 : 400, resJson);
            }
        });

        server.createContext("/api/staff", exchange -> {
            if (handleCors(exchange))
                return;
            String role = exchange.getRequestHeaders().getFirst("X-Role");
            if (!"ADMIN".equalsIgnoreCase(role)) {
                sendJson(exchange, 403,
                        "{\"success\":false,\"message\":\"Chỉ Quản trị viên (ADMIN) mới có quyền quản lý thủ thư!\"}");
                return;
            }

            String method = exchange.getRequestMethod();
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            if ("GET".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, User.getAllJson());
            } else if ("POST".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, User.add(
                        getVal(body, "name"), getVal(body, "username"), getVal(body, "password"),
                        getVal(body, "email"), getVal(body, "phone"), getVal(body, "role")));
            } else if ("PUT".equalsIgnoreCase(method)) {
                sendJson(exchange, 200, User.update(
                        getInt(body, "id"), getVal(body, "name"), getVal(body, "email"),
                        getVal(body, "phone"), getVal(body, "role"), getVal(body, "status")));
            }
        });

        // 10. PHỤC VỤ GIAO DIỆN FRONTEND
        Path foundFrontendPath = null;

        Path[] possiblePaths = {
                Path.of("frontend"),
                Path.of("../frontend"),
                Path.of("../../frontend")
        };

        for (Path path : possiblePaths) {
            Path temp = path.toAbsolutePath().normalize();

            if (Files.exists(temp) && Files.isDirectory(temp)) {
                foundFrontendPath = temp;
                break;
            }
        }

        if (foundFrontendPath == null) {
            throw new IOException("Khong tim thay thu muc frontend!");
        }

        // Gán một lần để sử dụng trong lambda
        final Path frontendPath = foundFrontendPath;

        System.out.println("Frontend: " + frontendPath);

        server.createContext("/", exchange -> {
            String method = exchange.getRequestMethod();

            if (!method.equalsIgnoreCase("GET")) {
                exchange.sendResponseHeaders(405, -1);
                exchange.close();
                return;
            }

            String urlPath = exchange.getRequestURI().getPath();

            if (urlPath.equals("/")) {
                urlPath = "/login.html";
            }

            Path filePath = frontendPath.resolve(urlPath.substring(1)).normalize();

            // Chống truy cập ra ngoài thư mục frontend
            if (!filePath.startsWith(frontendPath)) {
                exchange.sendResponseHeaders(403, -1);
                exchange.close();
                return;
            }

            if (!Files.exists(filePath) || Files.isDirectory(filePath)) {
                exchange.sendResponseHeaders(404, -1);
                exchange.close();
                return;
            }

            String contentType = "application/octet-stream";
            String fileName = filePath.getFileName().toString();

            if (fileName.endsWith(".html")) {
                contentType = "text/html; charset=UTF-8";
            } else if (fileName.endsWith(".css")) {
                contentType = "text/css; charset=UTF-8";
            } else if (fileName.endsWith(".js")) {
                contentType = "application/javascript; charset=UTF-8";
            } else if (fileName.endsWith(".png")) {
                contentType = "image/png";
            } else if (fileName.endsWith(".jpg") || fileName.endsWith(".jpeg")) {
                contentType = "image/jpeg";
            } else if (fileName.endsWith(".svg")) {
                contentType = "image/svg+xml";
            } else if (fileName.endsWith(".ico")) {
                contentType = "image/x-icon";
            }

            byte[] fileData = Files.readAllBytes(filePath);

            exchange.getResponseHeaders().set("Content-Type", contentType);
            exchange.sendResponseHeaders(200, fileData.length);

            try (OutputStream os = exchange.getResponseBody()) {
                os.write(fileData);
            }
        });

        // KHỞI ĐỘNG SERVER
        server.setExecutor(null);
        server.start();

        String url = "http://localhost:8080";

        System.out.println("Library Server dang chay tai: " + url);

        try {
            if (Desktop.isDesktopSupported()) {
                Desktop.getDesktop().browse(URI.create(url));
            }
        } catch (Exception e) {
            System.out.println("Khong mo duoc trinh duyet!");
            e.printStackTrace();
        }
    }

    private static boolean handleCors(HttpExchange exchange) throws IOException {
        exchange.getResponseHeaders().add("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().add("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        exchange.getResponseHeaders().add("Access-Control-Allow-Headers", "Content-Type, X-Role");
        if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
            exchange.sendResponseHeaders(204, -1);
            return true;
        }
        return false;
    }

    private static void sendJson(HttpExchange exchange, int code, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(code, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static String getVal(String json, String key) {
        Pattern p = Pattern.compile("\"" + key + "\"\\s*:\\s*\"([^\"]*)\"");
        Matcher m = p.matcher(json);
        return m.find() ? m.group(1) : "";
    }

    private static int getInt(String json, String key) {
        Pattern p = Pattern.compile("\"" + key + "\"\\s*:\\s*(-?\\d+)");
        Matcher m = p.matcher(json);
        if (m.find())
            return Integer.parseInt(m.group(1));
        String strVal = getVal(json, key);
        return strVal.isEmpty() ? 0 : Integer.parseInt(strVal);
    }

    private static double getDouble(String json, String key) {
        Pattern p = Pattern.compile("\"" + key + "\"\\s*:\\s*([0-9.]+)");
        Matcher m = p.matcher(json);
        if (m.find())
            return Double.parseDouble(m.group(1));
        String strVal = getVal(json, key);
        return strVal.isEmpty() ? 0.0 : Double.parseDouble(strVal);
    }

    private static String getQueryParam(HttpExchange exchange, String key) {
        String query = exchange.getRequestURI().getQuery();
        if (query == null)
            return "";
        for (String param : query.split("&")) {
            String[] pair = param.split("=");
            if (pair.length == 2 && pair[0].equals(key))
                return pair[1];
        }
        return "";
    }
}