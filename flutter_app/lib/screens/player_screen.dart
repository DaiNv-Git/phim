import 'package:flutter/material.dart';
import 'package:better_player/better_player.dart';

class PlayerScreen extends StatefulWidget {
  final String url;
  final String movieName;

  const PlayerScreen({super.key, required this.url, required this.movieName});

  @override
  State<PlayerScreen> createState() => _PlayerScreenState();
}

class _PlayerScreenState extends State<PlayerScreen> {
  late BetterPlayerController _betterPlayerController;

  @override
  void initState() {
    super.initState();
    BetterPlayerConfiguration betterPlayerConfiguration = const BetterPlayerConfiguration(
      aspectRatio: 16 / 9,
      fit: BoxFit.contain,
      autoPlay: true,
      looping: false,
      fullScreenByDefault: true,
      controlsConfiguration: BetterPlayerControlsConfiguration(
        enableSkips: true,
        enableFullscreen: true,
        enablePip: true,
        enablePlayPause: true,
        enableMute: true,
        enableQualities: true,
        enableSubtitles: true,
        progressBarPlayedColor: Colors.redAccent,
        progressBarHandleColor: Colors.redAccent,
        controlBarColor: Colors.black54,
      )
    );
    
    BetterPlayerDataSource dataSource = BetterPlayerDataSource(
      BetterPlayerDataSourceType.network,
      widget.url,
      // M3U8 video 
      videoFormat: BetterPlayerVideoFormat.hls, 
    );
    
    _betterPlayerController = BetterPlayerController(betterPlayerConfiguration);
    _betterPlayerController.setupDataSource(dataSource);
  }

  @override
  void dispose() {
    _betterPlayerController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        title: Text(widget.movieName, style: const TextStyle(fontSize: 16, color: Colors.white70)),
      ),
      body: Center(
        child: AspectRatio(
          aspectRatio: 16 / 9,
          child: BetterPlayer(controller: _betterPlayerController),
        ),
      ),
    );
  }
}
