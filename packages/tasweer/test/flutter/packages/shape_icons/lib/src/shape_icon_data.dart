import 'package:flutter/widgets.dart';

enum ShapeStyle { regular, duotone }

class ShapeIconData extends IconData {
  const ShapeIconData(int codePoint, String style) : super(codePoint, fontFamily: 'Shape$style', fontPackage: 'shape_icons');
}

class ShapeDuotoneIconData extends ShapeIconData {
  const ShapeDuotoneIconData(int codePoint, this.secondary) : super(codePoint, 'Duotone');
  final ShapeIconData secondary;
}
