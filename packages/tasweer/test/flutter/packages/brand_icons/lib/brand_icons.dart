// A made-up package for tests: its icons are of a class of their own, and only a widget that comes with them takes them.
import 'package:flutter/widgets.dart';

class BrandIconData {
  const BrandIconData(this.data);
  final IconData data;
}

class BrandIcon extends Icon {
  const BrandIcon(BrandIconData? icon, {super.key, super.size, super.color, super.semanticLabel}) : super(null);
}

abstract final class BrandIcons {
  static const BrandIconData telegram = BrandIconData(IconData(0xf2c6, fontFamily: 'Brands', fontPackage: 'brand_icons'));
  static const BrandIconData github = BrandIconData(IconData(0xf09b, fontFamily: 'Brands', fontPackage: 'brand_icons'));
}
