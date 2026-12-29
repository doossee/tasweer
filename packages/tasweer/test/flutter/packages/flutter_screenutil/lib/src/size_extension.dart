import 'package:flutter/widgets.dart';

import 'screen_util.dart';

extension SizeExtension on num {
  double get w => ScreenUtil().setWidth(this);
  double get h => ScreenUtil().setWidth(this);
  double get r => ScreenUtil().setWidth(this);
  double get sp => ScreenUtil().setWidth(this);
  double get sw => ScreenUtil().setWidth(this);
}

extension EdgeInsetsExtension on EdgeInsets {
  EdgeInsets get r => this;
}
