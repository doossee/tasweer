// What tests need of `dart:ui`: a class that Flutter has one of by the same name, and one that it has nowhere else.
library dart.ui;

class TextStyle {
  TextStyle({double? fontSize});
}

enum TileMode { clamp, decal }

abstract class ImageFilter {
  factory ImageFilter.blur({double sigmaX = 0.0, double sigmaY = 0.0, TileMode? tileMode}) {
    return _GaussianBlurImageFilter(sigmaX: sigmaX, sigmaY: sigmaY, tileMode: tileMode);
  }
}

class _GaussianBlurImageFilter implements ImageFilter {
  _GaussianBlurImageFilter({required this.sigmaX, required this.sigmaY, required this.tileMode});
  final double sigmaX;
  final double sigmaY;
  final TileMode? tileMode;
}
