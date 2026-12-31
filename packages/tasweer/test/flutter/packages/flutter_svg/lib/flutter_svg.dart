// A made-up package for tests: drawings of lines.
import 'package:flutter/widgets.dart';

class SvgPicture extends StatelessWidget {
  SvgPicture.asset(String assetName, {super.key, String? package, this.width, this.height, this.fit = BoxFit.contain, this.alignment = Alignment.center, this.colorFilter});
  SvgPicture.network(String url, {super.key, this.width, this.height, this.fit = BoxFit.contain, this.alignment = Alignment.center, this.colorFilter});
  final double? width;
  final double? height;
  final BoxFit fit;
  final AlignmentGeometry alignment;
  final ColorFilter? colorFilter;
}
