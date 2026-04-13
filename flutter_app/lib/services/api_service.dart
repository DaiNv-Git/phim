import 'package:dio/dio.dart';

class ApiService {
  // Thay đổi IP này thành Domain Linux VPS của bạn (VD: http://72.60.41.168:3456/v1/api)
  // Lưu ý: Nếu chạy máy ảo Android giả lập quét vào proxy localhost của máy vi tính, dùng 10.0.2.2 
  static const String baseUrl = 'http://72.60.41.168:3456/v1/api';
  
  final Dio _dio = Dio(BaseOptions(
    baseUrl: baseUrl, 
    connectTimeout: const Duration(seconds: 15),
    receiveTimeout: const Duration(seconds: 15),
  ));

  // Lấy dữ liệu trang chủ
  Future<Map<String, dynamic>> getHomeData() async {
    try {
      final response = await _dio.get('/home');
      return response.data['data'] as Map<String, dynamic>;
    } catch (e) {
      throw Exception('Lỗi nạp phim trang chủ: $e');
    }
  }

  // Lấy chi tiết phim bằng slug
  Future<Map<String, dynamic>> getMovieDetail(String slug) async {
    try {
      final response = await _dio.get('/phim/$slug');
      return response.data['data']['item'] as Map<String, dynamic>;
    } catch (e) {
      throw Exception('Lỗi nạp chi tiết phim: $e');
    }
  }
}
