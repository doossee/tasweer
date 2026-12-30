import 'dart:developer' as developer;

import 'package:flutter/widgets.dart';

/// Where the code has made a widget: the address of the file, the line and the column.
(String, int, int)? placeOf(Widget widget) {
  final developer.CreationLocation? at = developer.CreationLocation.of(widget);
  return at == null ? null : (at.file, at.line, at.column);
}
