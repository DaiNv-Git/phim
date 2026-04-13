import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import '../services/api_service.dart';
import 'player_screen.dart';

class DetailScreen extends StatefulWidget {
  final String slug;
  final String domainImage;

  const DetailScreen({super.key, required this.slug, required this.domainImage});

  @override
  State<DetailScreen> createState() => _DetailScreenState();
}

class _DetailScreenState extends State<DetailScreen> {
  Map<String, dynamic>? _movieData;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _fetchDetail();
  }

  Future<void> _fetchDetail() async {
    try {
      final data = await ApiService().getMovieDetail(widget.slug);
      setState(() {
        _movieData = data;
        _isLoading = false;
      });
    } catch (e) {
      if(mounted) {
         Navigator.pop(context);
         ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator(color: Colors.redAccent)));
    }

    final movie = _movieData!;
    final imageFile = movie['poster_url'] != null && movie['poster_url'].toString().isNotEmpty 
          ? movie['poster_url'] 
          : movie['thumb_url'];
    final posterUrl = '${widget.domainImage}/uploads/movies/$imageFile';
    
    // Trích xuất m3u8 từ OPhim
    final episodes = movie['episodes'] as List?;
    String videoUrl = '';
    if (episodes != null && episodes.isNotEmpty) {
       final serverData = episodes[0]['server_data'] as List?;
       if (serverData != null && serverData.isNotEmpty) {
          videoUrl = serverData[0]['link_m3u8'] ?? '';
       }
    }

    return Scaffold(
      body: CustomScrollView(
        slivers: [
          SliverAppBar(
            expandedHeight: MediaQuery.of(context).size.height * 0.45,
            pinned: true,
            flexibleSpace: FlexibleSpaceBar(
              background: Stack(
                fit: StackFit.expand,
                children: [
                  CachedNetworkImage(
                    imageUrl: posterUrl,
                    fit: BoxFit.cover,
                  ),
                  Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.bottomCenter,
                        end: Alignment.topCenter,
                        colors: [
                          Theme.of(context).scaffoldBackgroundColor,
                          Colors.transparent,
                        ],
                      )
                    ),
                  )
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20.0, vertical: 10.0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                   Text(movie['name'] ?? '', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 26, color: Colors.white)),
                   const SizedBox(height: 8),
                   Text(movie['origin_name'] ?? '', style: TextStyle(color: Colors.white.withOpacity(0.6), fontSize: 16)),
                   const SizedBox(height: 16),
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(6)),
                        child: Text(movie['quality'] ?? 'HD', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                      ),
                      const SizedBox(width: 12),
                      const Icon(Icons.access_time_filled, size: 16, color: Colors.white54),
                      const SizedBox(width: 4),
                      Text(movie['time'] ?? 'N/A', style: const TextStyle(color: Colors.white70)),
                      const SizedBox(width: 12),
                      const Icon(Icons.calendar_month, size: 16, color: Colors.white54),
                      const SizedBox(width: 4),
                      Text("${movie['year'] ?? ''}", style: const TextStyle(color: Colors.white70)),
                    ],
                  ),
                  const SizedBox(height: 30),
                  ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.redAccent,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(30)),
                      minimumSize: const Size(double.infinity, 56),
                      elevation: 8,
                      shadowColor: Colors.redAccent.withOpacity(0.5),
                    ),
                    onPressed: () {
                      if (videoUrl.isNotEmpty) {
                        Navigator.push(context, MaterialPageRoute(builder: (_) => PlayerScreen(url: videoUrl, movieName: movie['name'])));
                      } else {
                        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Chưa có tập phim')));
                      }
                    },
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                         Icon(Icons.play_arrow_rounded, color: Colors.white, size: 30),
                         SizedBox(width: 8),
                         Text('XEM PHIM NGAY', style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900, letterSpacing: 1.2)),
                      ],
                    ),
                  ),
                  const SizedBox(height: 30),
                  const Text('Tổng quan', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 12),
                  Text(
                    (movie['content'] ?? '').replaceAll(RegExp(r'<[^>]*>|&[^;]+;'), ''), // Lọc HTML
                    style: const TextStyle(color: Colors.white70, height: 1.6, fontSize: 15),
                  ),
                  const SizedBox(height: 50),
                ],
              ),
            ),
          )
        ],
      ),
    );
  }
}
