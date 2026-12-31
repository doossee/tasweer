import 'shape_icon_data.dart';
import 'shape_icons_duotone.dart';
import 'shape_icons_regular.dart';

abstract final class ShapeIcons {
  static ShapeIconData house([ShapeStyle style = ShapeStyle.regular]) {
    switch (style) {
      case ShapeStyle.regular:
        return ShapeIconsRegular.house;
      case ShapeStyle.duotone:
        return ShapeIconsDuotone.house;
    }
  }

  static ShapeIconData bell([ShapeStyle style = ShapeStyle.regular]) => switch (style) {
    ShapeStyle.regular => ShapeIconsRegular.bell,
    ShapeStyle.duotone => ShapeIconsDuotone.bell,
  };
}
