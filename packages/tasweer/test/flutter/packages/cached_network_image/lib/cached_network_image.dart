// A made-up package for tests: pictures of other sites that stay in the app.
import 'package:flutter/widgets.dart';

class CachedNetworkImage extends StatelessWidget {
  CachedNetworkImage({super.key, required this.imageUrl, this.width, this.height, this.fit, this.alignment = Alignment.center});
  final String imageUrl;
  final double? width;
  final double? height;
  final BoxFit? fit;
  final AlignmentGeometry alignment;
}

class CachedNetworkImageProvider extends ImageProvider {
  const CachedNetworkImageProvider(this.url);
  final String url;
}
